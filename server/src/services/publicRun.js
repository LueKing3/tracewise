// Turns internal run state into the JSON the browser receives. Two rules matter:
//   1. The reference solution is included ONLY once it has been revealed.
//   2. Internal bookkeeping (attempt evidence, locks, timestamps) never leaves.

import { MAX_CLARIFICATIONS, MAX_HINTS, MAX_MESSAGE_LENGTH, MAX_TURNS } from '../config/limits.js';
import { getPublicConceptCard, getPublicSolution } from '../content/conceptCard.js';
import { describeProvider } from '../ai/tutorProvider.js';

function toPublicCompletion(completion) {
  return {
    reason: completion.reason,
    understandingLabel: completion.understandingLabel,
    solutionRevealed: completion.solutionRevealed,
    explanation: completion.explanation,
    nextStep: completion.nextStep,
    summarySource: completion.summarySource,
    evidence: completion.evidence,
    turnsUsed: completion.turnsUsed,
    hintsUsed: completion.hintsUsed,
    clarificationUsed: completion.clarificationUsed,
    solution: completion.solutionRevealed ? getPublicSolution() : null,
  };
}

export function toPublicRun({ run, provider, expiresAt }) {
  return {
    runId: run.id,
    status: run.status,
    limits: {
      maxTurns: MAX_TURNS,
      maxHints: MAX_HINTS,
      maxClarifications: MAX_CLARIFICATIONS,
      maxMessageLength: MAX_MESSAGE_LENGTH,
    },
    progress: {
      turnCount: run.turnCount,
      hintCount: run.hintCount,
      clarificationUsed: run.clarificationUsed,
      turnsRemaining: MAX_TURNS - run.turnCount,
      hintsRemaining: MAX_HINTS - run.hintCount,
    },
    conceptCard: getPublicConceptCard(),
    messages: run.messages.map((message) => ({ ...message })),
    understandingLabel: run.understandingLabel,
    solutionRevealed: run.solutionRevealed,
    completion: run.completion ? toPublicCompletion(run.completion) : null,
    provider: describeProvider(provider),
    expiresAt: new Date(expiresAt).toISOString(),
  };
}
