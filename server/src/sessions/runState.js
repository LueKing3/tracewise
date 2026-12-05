// The complete server-side state of one tutoring run. A fresh run and a reset run
// are built by the SAME function, so "Start New Run" provably resets every field.

export function createRunState({ id, now }) {
  return {
    id,
    status: 'in_progress', // in_progress | completed
    turnCount: 0,
    hintCount: 0,
    clarificationUsed: false,
    messages: [], // conversation history, already in public shape
    attempts: [], // per-turn assessment evidence (internal)
    misconceptions: [], // identified misconceptions, de-duplicated
    understandingLabel: null,
    solutionRevealed: false,
    completion: null, // explanation, next step, evidence, ...
    nextMessageSeq: 1,
    processing: false, // true while a turn is being evaluated (blocks overlapping requests)
    createdAt: now,
    lastAccessAt: now,
  };
}
