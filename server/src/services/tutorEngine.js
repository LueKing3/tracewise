// The tutoring engine: orchestrates one learner turn from request to response.
//
//   1. Deterministic checks (empty / pure injection / plain solution request)
//      are resolved by the backend without asking the AI.
//   2. Everything else is assessed by the injected provider; its output is
//      validated with Zod, reconciled against the learner's text, and the BACKEND
//      derives correct / partial / incorrect from the six core criteria.
//   3. tutoringPolicy.decideAction() picks the action (hint, clarify, redirect,
//      complete, reveal). The AI never decides what happens next.
//   4. If the run ends, a summary (explanation + next step) is requested.
//   5. Only now is state mutated, in one synchronous block. Because every await
//      finishes before the commit, a provider failure never consumes a turn and
//      overlapping requests cannot slip past the limits (a per-run lock also
//      rejects them outright).

import { AiNotConfiguredError, AiProviderError, AiResponseInvalidError } from '../ai/errors.js';
import { buildRuleBasedSummary } from '../ai/ruleBasedTutor.js';
import { describeSource, SYSTEM_SOURCE } from '../ai/tutorProvider.js';
import { MAX_HINTS, MAX_TURNS } from '../config/limits.js';
import {
  CONCEPT_CHECKPOINT_KEYS,
  CORE_CRITERION_KEYS,
  checkpointLabel,
  criterionLabel,
} from '../content/criteria.js';
import { AppError } from '../errors.js';
import { aiAssessmentSchema, aiSummarySchema } from '../schemas/aiAssessment.js';
import { findAnswerLeaks } from './answerLeakGuard.js';
import { deriveStatus, metCriteriaKeys, missingCriteriaKeys, reconcileCriteria } from './evidenceGuard.js';
import { analyzeMessageSignals, resolveIntent } from './intentHeuristics.js';
import { toPublicRun } from './publicRun.js';
import { sanitizeLearnerText } from './textUtils.js';
import { COMPLETION_MESSAGES, CONCEPT_EXPLANATION_MESSAGE, REDIRECT_MESSAGES } from './tutorMessages.js';
import { decideAction, isSubstantive, permittedForTurn } from './tutoringPolicy.js';
import { computeUnderstandingLabel, UNDERSTANDING_LABELS } from './understanding.js';

const MAX_AI_ATTEMPTS = 2; // the first try plus at most ONE retry
const RETRY_DELAY_MS = 600;

const NO_SIGNALS = Object.freeze({
  empty: false,
  injectionSuspected: false,
  traceContent: false,
  plainSolutionRequest: false,
  conceptualHelpRequest: false,
});

// A clarification must be a single neutral question that gives nothing away.
function validClarification(text, learnerText) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (trimmed === '' || (trimmed.match(/\?/g) ?? []).length !== 1) return null;
  if (findAnswerLeaks(trimmed, { hintLevel: 1, learnerText }).length > 0) return null;
  return trimmed;
}

// A summary must not announce a different understanding label than the one the
// application computed. (Only the unambiguous labels are checked.)
function contradictsLabel(summary, label) {
  const text = `${summary.explanation} ${summary.nextStep}`.toLowerCase();
  return [UNDERSTANDING_LABELS.DEMONSTRATED, UNDERSTANDING_LABELS.GETTING_STARTED]
    .filter((other) => other !== label)
    .some((other) => text.includes(other.toLowerCase()));
}

function toAttemptRecord(turn, evaluation) {
  const { criteria, conceptual, decision } = evaluation;
  const demonstratedKeys = criteria ? metCriteriaKeys(criteria) : [];
  const missingKeys = criteria ? missingCriteriaKeys(criteria) : [];
  const conceptDemonstrated = conceptual
    ? CONCEPT_CHECKPOINT_KEYS.filter((key) => conceptual[key].demonstrated)
    : [];
  return {
    turn,
    intent: evaluation.intent,
    status: evaluation.status,
    action: decision.type,
    demonstratedKeys,
    missingKeys,
    demonstrated: demonstratedKeys.map(criterionLabel),
    missing: missingKeys.map(criterionLabel),
    criteriaEvidence: criteria
      ? CORE_CRITERION_KEYS.map((key) => ({
          key,
          label: criterionLabel(key),
          met: criteria[key].met,
          evidence: criteria[key].evidence,
        }))
      : [],
    conceptualDemonstrated: conceptDemonstrated.map(checkpointLabel),
    conceptualNotShown: conceptual
      ? CONCEPT_CHECKPOINT_KEYS.filter((key) => !conceptDemonstrated.includes(key)).map(checkpointLabel)
      : [],
    misconceptions: evaluation.misconceptions.map((item) => item.description),
  };
}

// Evidence shown on the completion card: based on the latest assessed attempt.
function buildEvidence(attempts) {
  const last = [...attempts].reverse().find((attempt) => attempt.status !== 'not_applicable');
  if (!last) {
    return { basedOnTurn: null, demonstrated: [], missing: [], conceptualDemonstrated: [], conceptualNotShown: [] };
  }
  return {
    basedOnTurn: last.turn,
    demonstrated: last.demonstratedKeys.map((key) => ({ key, label: criterionLabel(key) })),
    missing: last.missingKeys.map((key) => ({ key, label: criterionLabel(key) })),
    conceptualDemonstrated: last.conceptualDemonstrated,
    conceptualNotShown: last.conceptualNotShown,
  };
}

/**
 * @param {object} deps
 * @param {object} deps.provider          primary tutor provider (injected)
 * @param {object|null} [deps.fallbackProvider]  optional labelled emergency fallback
 * @param {import('../sessions/sessionStore.js').SessionStore} deps.sessionStore
 * @param {object} deps.logger
 * @param {(ms: number) => Promise<void>} deps.sleep
 */
export function createTutorEngine({ provider, fallbackProvider = null, sessionStore, logger, sleep }) {
  // The fallback only ever backs up the real Gemini provider, and only for
  // genuine temporary failures (see AiProviderError.fallbackEligible).
  const fallbackAllowed = Boolean(fallbackProvider) && provider.mode === 'gemini';

  const present = (run) => toPublicRun({ run, provider, expiresAt: sessionStore.expiresAt(run) });

  function lookup(runId) {
    const found = sessionStore.find(runId);
    if (found.state === 'missing') {
      throw new AppError(404, 'RUN_NOT_FOUND', 'Run not found. Start a new run.');
    }
    if (found.state === 'expired') {
      throw new AppError(410, 'RUN_EXPIRED', 'This run has expired. Start a new run.');
    }
    sessionStore.touch(found.run);
    return found.run;
  }

  // At most one bounded retry, and only for errors that flag themselves retryable.
  async function withBoundedRetry(task) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await task();
      } catch (error) {
        const canRetry = error instanceof AiProviderError && error.retryable && attempt < MAX_AI_ATTEMPTS;
        if (!canRetry) throw error;
        logger.warn('ai_retry', { code: error.code, reason: error.reason, attempt });
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  function historyFor(run) {
    return run.attempts.map((attempt) => {
      const learner = run.messages.find((m) => m.role === 'learner' && m.turn === attempt.turn);
      const tutor = run.messages.find((m) => m.role === 'tutor' && m.turn === attempt.turn && m.type !== 'completion');
      return {
        turn: attempt.turn,
        learnerMessage: learner?.content ?? '',
        tutorAction: attempt.action,
        tutorMessage: tutor?.content ?? '',
        missingCriteria: attempt.missing,
        misconceptions: attempt.misconceptions,
      };
    });
  }

  // One full assessment attempt against `activeProvider`: call, validate, reconcile,
  // decide, and verify the text the decision needs. Anything unusable throws a
  // (retryable) AiResponseInvalidError.
  async function runAssessment(activeProvider, request, context) {
    const raw = await activeProvider.generateAssessment(request);
    const parsed = aiAssessmentSchema.safeParse(raw);
    if (!parsed.success) throw new AiResponseInvalidError(undefined, { reason: 'assessment_schema' });
    const ai = parsed.data;

    const { criteria, adjusted } = reconcileCriteria(ai.coreCriteria, context.learnerText);
    const intent = resolveIntent({
      signals: context.signals,
      aiIntent: ai.intent,
      anyCriterionMet: metCriteriaKeys(criteria).length > 0,
    });
    const substantive = isSubstantive(intent);
    const status = substantive ? deriveStatus(criteria) : 'not_applicable';

    // Everything the learner has written so far: echoing it back is not a leak.
    const learnerText = [context.learnerText, ...request.history.map((entry) => entry.learnerMessage)].join('\n');
    const clarification = validClarification(ai.clarificationQuestion, learnerText);
    const decision = decideAction({ ...context.state, intent, status, wantsClarification: clarification !== null });

    let tutorText = null;
    if (decision.type === 'hint') {
      tutorText = ai.hint?.trim() || null;
      if (!tutorText) throw new AiResponseInvalidError(undefined, { reason: 'missing_hint' });
      const leaks = findAnswerLeaks(tutorText, { hintLevel: decision.level, learnerText });
      if (leaks.length > 0) throw new AiResponseInvalidError(undefined, { reason: `hint_leak:${leaks.join(',')}` });
    } else if (decision.type === 'clarify') {
      tutorText = clarification;
    }

    if (adjusted.length > 0) logger.warn('ai_claim_adjusted', { criteria: adjusted });

    return {
      intent,
      status,
      criteria: substantive ? criteria : null,
      conceptual: substantive ? ai.conceptualCheckpoints : null,
      misconceptions: substantive ? ai.misconceptions : [],
      decision,
      tutorText,
      source: describeSource(activeProvider),
    };
  }

  async function assessWithAi({ run, turnNumber, signals, learnerText, state }) {
    const request = {
      turnNumber,
      maxTurns: MAX_TURNS,
      hintCount: run.hintCount,
      maxHints: MAX_HINTS,
      clarificationUsed: run.clarificationUsed,
      permitted: permittedForTurn(state),
      injectionSuspected: signals.injectionSuspected,
      learnerMessage: learnerText,
      history: historyFor(run),
    };
    const context = { signals, learnerText, state };

    try {
      return await withBoundedRetry(() => runAssessment(provider, request, context));
    } catch (error) {
      // Only genuine temporary AI failures may use the labelled fallback. A missing
      // key or a rejected credential is a configuration error and is never masked.
      if (fallbackAllowed && error instanceof AiProviderError && error.fallbackEligible) {
        logger.warn('ai_fallback_used', { code: error.code, reason: error.reason });
        return runAssessment(fallbackProvider, request, context);
      }
      throw error;
    }
  }

  async function evaluateTurn({ run, turnNumber, control, learnerText }) {
    const signals = control ? NO_SIGNALS : analyzeMessageSignals(learnerText);
    const state = { turnNumber, hintCount: run.hintCount, clarificationUsed: run.clarificationUsed };

    // Intents the backend can settle by itself, without spending an AI call.
    let intent = null;
    if (control === 'show_solution' || signals.plainSolutionRequest) intent = 'solution_request';
    else if (signals.empty) intent = 'empty';
    else if (signals.injectionSuspected && !signals.traceContent) intent = 'prompt_injection';
    else if (signals.conceptualHelpRequest) intent = 'concept_explanation';

    if (intent) {
      return {
        intent,
        status: 'not_applicable',
        criteria: null,
        conceptual: null,
        misconceptions: [],
        decision: decideAction({ ...state, intent, status: 'not_applicable', wantsClarification: false }),
        tutorText: null,
        source: SYSTEM_SOURCE,
      };
    }
    return assessWithAi({ run, turnNumber, signals, learnerText, state });
  }

  async function summarise(request, label) {
    const attempt = async (activeProvider) => {
      const raw = await activeProvider.generateSummary(request);
      const parsed = aiSummarySchema.safeParse(raw);
      if (!parsed.success) throw new AiResponseInvalidError(undefined, { reason: 'summary_schema' });
      if (contradictsLabel(parsed.data, label)) {
        throw new AiResponseInvalidError(undefined, { reason: 'summary_label_conflict' });
      }
      return { summary: parsed.data, source: describeSource(activeProvider) };
    };

    try {
      return await withBoundedRetry(() => attempt(provider));
    } catch (error) {
      if (!(error instanceof AiProviderError)) throw error;
      // Ending a run (especially a solution reveal) must never be blocked by an
      // AI outage: the label and worked solution are deterministic, so only the
      // wording degrades, and it says so.
      logger.warn('summary_degraded', { code: error.code, reason: error.reason });
      if (fallbackAllowed && error.fallbackEligible) return attempt(fallbackProvider);
      return { summary: buildRuleBasedSummary(request), source: SYSTEM_SOURCE };
    }
  }

  async function buildCompletion({ run, turnNumber, evaluation }) {
    const { decision } = evaluation;
    const solutionRevealed = decision.type === 'reveal_solution';
    const reason = decision.type === 'complete_correct' ? 'correct' : decision.reason;
    const understandingLabel = computeUnderstandingLabel({ solutionRevealed, hintCount: run.hintCount });
    const attempts = [...run.attempts, toAttemptRecord(turnNumber, evaluation)];

    const { summary, source } = await summarise(
      {
        outcome: solutionRevealed ? 'solution_revealed' : 'correct',
        reason,
        understandingLabel,
        turnsUsed: turnNumber,
        hintCount: run.hintCount,
        clarificationUsed: run.clarificationUsed,
        attempts,
      },
      understandingLabel,
    );

    return {
      reason,
      understandingLabel,
      solutionRevealed,
      explanation: summary.explanation,
      nextStep: summary.nextStep,
      summarySource: source,
      evidence: buildEvidence(attempts),
      turnsUsed: turnNumber,
      hintsUsed: run.hintCount,
      clarificationUsed: run.clarificationUsed,
    };
  }

  function pushMessage(run, message) {
    const stored = { id: `m${run.nextMessageSeq}`, ...message };
    run.nextMessageSeq += 1;
    run.messages.push(stored);
    return stored;
  }

  // The commit: synchronous, so it is atomic with respect to other requests.
  function applyTurn({ run, turnNumber, control, learnerText, evaluation, completion }) {
    const { decision, intent } = evaluation;

    pushMessage(run, {
      role: 'learner',
      turn: turnNumber,
      type: control ? 'show_solution' : 'answer',
      content: control ? 'Show Solution' : learnerText,
    });
    run.turnCount = turnNumber;

    switch (decision.type) {
      case 'hint':
        run.hintCount += 1;
        pushMessage(run, {
          role: 'tutor', turn: turnNumber, type: 'hint', hintLevel: decision.level,
          content: evaluation.tutorText, source: evaluation.source,
        });
        break;
      case 'clarify':
        run.clarificationUsed = true;
        pushMessage(run, {
          role: 'tutor', turn: turnNumber, type: 'clarification',
          content: evaluation.tutorText, source: evaluation.source,
        });
        break;
      case 'redirect':
        pushMessage(run, {
          role: 'tutor', turn: turnNumber, type: 'redirect',
          content: REDIRECT_MESSAGES[intent], source: SYSTEM_SOURCE,
        });
        break;
      case 'concept_explanation':
        pushMessage(run, {
          role: 'tutor', turn: turnNumber, type: 'concept_explanation',
          content: CONCEPT_EXPLANATION_MESSAGE, source: SYSTEM_SOURCE,
        });
        break;
      case 'reveal_solution':
        if (decision.reason === 'final_turn_redirect') {
          pushMessage(run, {
            role: 'tutor', turn: turnNumber, type: 'redirect',
            content: REDIRECT_MESSAGES[intent], source: SYSTEM_SOURCE,
          });
        }
        break;
      default: // complete_correct adds only the closing note below
        break;
    }

    const attempt = toAttemptRecord(turnNumber, evaluation);
    run.attempts.push(attempt);
    for (const item of evaluation.misconceptions) {
      if (!run.misconceptions.includes(item.description)) run.misconceptions.push(item.description);
    }

    if (completion) {
      run.status = 'completed';
      run.understandingLabel = completion.understandingLabel;
      run.solutionRevealed = completion.solutionRevealed;
      run.completion = completion;
      pushMessage(run, {
        role: 'tutor', turn: turnNumber, type: 'completion',
        content: COMPLETION_MESSAGES[completion.reason], source: SYSTEM_SOURCE,
      });
    }

    sessionStore.touch(run);
    return {
      run: present(run),
      turn: {
        number: turnNumber,
        intent,
        status: evaluation.status,
        outcome: decision.type,
        hintLevel: decision.type === 'hint' ? decision.level : null,
      },
    };
  }

  return {
    createRun() {
      // A run is pointless without a working tutor, so surface configuration
      // problems immediately and clearly instead of after the learner has typed.
      if (!provider.isConfigured()) throw new AiNotConfiguredError();
      return present(sessionStore.create());
    },

    getRun(runId) {
      return present(lookup(runId));
    },

    resetRun(runId) {
      const run = lookup(runId);
      if (run.processing) {
        throw new AppError(409, 'TURN_IN_PROGRESS', 'A message is still being processed. Please wait a moment, then try again.');
      }
      return present(sessionStore.reset(run.id));
    },

    async submitTurn(runId, input) {
      const run = lookup(runId);
      if (run.processing) {
        throw new AppError(409, 'TURN_IN_PROGRESS', 'Your previous message is still being processed. Please wait for the tutor to reply.');
      }
      if (run.status === 'completed') {
        throw new AppError(409, 'RUN_COMPLETED', 'This run is complete. Start a new run to try again.');
      }
      if (run.turnCount >= MAX_TURNS) {
        throw new AppError(409, 'TURN_LIMIT_REACHED', 'All three turns have been used. Start a new run to try again.');
      }

      run.processing = true;
      try {
        const turnNumber = run.turnCount + 1;
        const control = input.action === 'show_solution' ? 'show_solution' : null;
        const learnerText = control ? '' : sanitizeLearnerText(input.message);

        const evaluation = await evaluateTurn({ run, turnNumber, control, learnerText });
        const endsRun = evaluation.decision.type === 'complete_correct' || evaluation.decision.type === 'reveal_solution';
        const completion = endsRun ? await buildCompletion({ run, turnNumber, evaluation }) : null;

        return applyTurn({ run, turnNumber, control, learnerText, evaluation, completion });
      } finally {
        run.processing = false;
      }
    },
  };
}
