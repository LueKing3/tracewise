// The tutoring state machine's decision rules, as pure functions with no I/O.
// The backend enforces these itself: the AI never decides what happens next.

import { MAX_HINTS, MAX_TURNS } from '../config/limits.js';

export const SUBSTANTIVE_INTENTS = Object.freeze(['attempt', 'help_request']);
export const isSubstantive = (intent) => SUBSTANTIVE_INTENTS.includes(intent);

/**
 * What the tutor is allowed to do on this turn, given the current run state.
 * This is also what the AI is told, so it writes the right kind of hint.
 */
export function permittedForTurn({ turnNumber, hintCount, clarificationUsed }) {
  const isFinalTurn = turnNumber >= MAX_TURNS;
  return {
    isFinalTurn,
    // Hint level the learner would receive if the answer is not fully correct.
    hintLevel: !isFinalTurn && hintCount < MAX_HINTS ? hintCount + 1 : null,
    // A neutral clarification is only possible on Turn 1, and only once per run.
    clarificationAllowed: turnNumber === 1 && !clarificationUsed,
  };
}

/**
 * @param {object} input
 * @param {number} input.turnNumber        1-based number of the turn being processed
 * @param {number} input.hintCount         hints already given
 * @param {boolean} input.clarificationUsed
 * @param {string} input.intent            resolved intent (see intentHeuristics)
 * @param {string} input.status            correct | partial | incorrect | not_applicable
 * @param {boolean} input.wantsClarification  a valid clarification question is available
 * @returns {{type: 'complete_correct'} | {type: 'reveal_solution', reason: string} | {type: 'redirect'} | {type: 'clarify'} | {type: 'hint', level: number}}
 */
export function decideAction({ turnNumber, hintCount, clarificationUsed, intent, status, wantsClarification }) {
  // A valid solution request reveals immediately, on any turn.
  if (intent === 'solution_request') return { type: 'reveal_solution', reason: 'solution_requested' };

  const substantive = isSubstantive(intent);
  if (substantive && status === 'correct') return { type: 'complete_correct' };

  // From here the learner has NOT produced a fully correct answer. Partial answers
  // are treated exactly like incorrect ones.
  if (turnNumber >= MAX_TURNS) {
    // Final turn: never another hint. Even a non-substantive final message closes
    // the exhausted run with the worked solution (documented end-of-run policy).
    return { type: 'reveal_solution', reason: substantive ? 'turns_exhausted' : 'final_turn_redirect' };
  }

  if (intent === 'concept_explanation') return { type: 'concept_explanation' };

  if (!substantive) return { type: 'redirect' };

  if (wantsClarification && intent === 'attempt' && turnNumber === 1 && !clarificationUsed) {
    return { type: 'clarify' };
  }

  if (hintCount < MAX_HINTS) return { type: 'hint', level: hintCount + 1 };

  // Unreachable with a three-turn run, but never allow a third hint.
  return { type: 'reveal_solution', reason: 'turns_exhausted' };
}
