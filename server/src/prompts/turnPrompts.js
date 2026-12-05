// Builds the per-turn input sent to the model. Everything the learner typed is
// carried as a JSON string value (properly escaped), never spliced into prose,
// so it cannot break out of its slot and masquerade as an instruction.

export function buildAssessmentInput(request) {
  const payload = {
    task: 'Assess latestLearnerMessage in context and return the JSON object described by the response schema.',
    turn: {
      number: request.turnNumber,
      maxTurns: request.maxTurns,
      hintsGiven: request.hintCount,
      maxHints: request.maxHints,
      clarificationUsed: request.clarificationUsed,
    },
    permitted: {
      hintLevelToWrite: request.permitted.hintLevel,
      clarificationAllowed: request.permitted.clarificationAllowed,
      isFinalTurn: request.permitted.isFinalTurn,
    },
    backendSignals: {
      injectionSuspected: request.injectionSuspected,
    },
    history: request.history.map((entry) => ({
      turn: entry.turn,
      learnerMessage: entry.learnerMessage,
      tutorAction: entry.tutorAction,
      tutorMessage: entry.tutorMessage,
      criteriaStillMissing: entry.missingCriteria,
      misconceptions: entry.misconceptions,
    })),
    latestLearnerMessage: request.learnerMessage,
  };
  return JSON.stringify(payload, null, 2);
}

export function buildSummaryInput(request) {
  const payload = {
    task: 'Write the end-of-run explanation and the single next-step recommendation as the response schema describes.',
    outcome: request.outcome,
    reason: request.reason,
    understandingLabelComputedByApplication: request.understandingLabel,
    turnsUsed: request.turnsUsed,
    hintsGiven: request.hintCount,
    clarificationUsed: request.clarificationUsed,
    solutionWasRevealed: request.outcome === 'solution_revealed',
    attempts: request.attempts.map((attempt) => ({
      turn: attempt.turn,
      intent: attempt.intent,
      status: attempt.status,
      demonstratedCriteria: attempt.demonstrated,
      missingCriteria: attempt.missing,
      misconceptions: attempt.misconceptions,
      conceptualCheckpointsNotShown: attempt.conceptualNotShown,
    })),
  };
  return JSON.stringify(payload, null, 2);
}
