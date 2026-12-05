// Pure localStorage persistence and mistake/performance accounting for TraceWise.
// Reads only public `run` and `turn` payloads already returned to the browser.

export const HISTORY_STORAGE_KEY = 'tracewise.learningHistory.v1';

export function createEmptyStore() {
  return { version: 1, activeKey: null, sessions: [] };
}

export function loadHistoryStore(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return createEmptyStore();
  try {
    const raw = storage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return createEmptyStore();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sessions)) {
      return createEmptyStore();
    }
    return {
      version: 1,
      activeKey: typeof parsed.activeKey === 'string' ? parsed.activeKey : null,
      sessions: parsed.sessions.filter((item) => item && typeof item.sessionKey === 'string'),
    };
  } catch {
    return createEmptyStore();
  }
}

export function saveHistoryStore(store, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return;
  try {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Storage unavailable or full: keep in-memory state working without crashing.
  }
}

export function clearHistoryStore(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (storage) {
    try {
      storage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
  return createEmptyStore();
}

function makeSessionKey(runId) {
  return `${runId}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
}

function latestTutorContent(run, turnNumber) {
  for (let i = run.messages.length - 1; i >= 0; i -= 1) {
    const msg = run.messages[i];
    if (msg.role === 'tutor' && msg.turn === turnNumber && msg.type !== 'completion') {
      return msg.content;
    }
  }
  return null;
}

function latestLearnerContent(run, turnNumber) {
  for (let i = run.messages.length - 1; i >= 0; i -= 1) {
    const msg = run.messages[i];
    if (msg.role === 'learner' && msg.turn === turnNumber) {
      return msg.content;
    }
  }
  return '';
}

// Evaluates whether a single backend turn counts as a correct answer, an
// incorrect answer/mistake, or a non-mistake interaction (hint request,
// concept explanation, neutral clarification, redirect, or solution reveal).
export function classifyTurn(turn) {
  if (!turn) return { kind: 'other', isMistake: false, isCorrect: false, isIncorrect: false };

  if (turn.intent === 'attempt' && turn.outcome !== 'clarify') {
    if (turn.status === 'correct' || turn.outcome === 'complete_correct') {
      return { kind: 'correct_attempt', isMistake: false, isCorrect: true, isIncorrect: false };
    }
    if (turn.status === 'partial' || turn.status === 'incorrect') {
      return { kind: 'incorrect_attempt', isMistake: true, isCorrect: false, isIncorrect: true };
    }
  }

  return { kind: turn.intent ?? 'other', isMistake: false, isCorrect: false, isIncorrect: false };
}

function buildSessionEntry(sessionKey, run, existing = null) {
  const problem = run.conceptCard?.practiceProblem;
  const challenge = problem
    ? `${run.conceptCard.title} (Target ${problem.target})`
    : run.conceptCard?.title ?? 'Binary Search Challenge';
  const now = new Date().toISOString();

  return {
    sessionKey,
    runId: run.runId,
    challenge,
    startedAt: existing?.startedAt ?? now,
    updatedAt: now,
    completed: run.status === 'completed',
    turnsUsed: run.progress?.turnCount ?? 0,
    hintsUsed: run.progress?.hintCount ?? 0,
    maxHints: run.limits?.maxHints ?? 2,
    clarificationUsed: Boolean(run.progress?.clarificationUsed),
    conceptExplanationsCount: existing?.conceptExplanationsCount ?? 0,
    hintRequestsCount: existing?.hintRequestsCount ?? 0,
    correctAnswers: existing?.correctAnswers ?? 0,
    incorrectAnswers: existing?.incorrectAnswers ?? 0,
    mistakes: existing?.mistakes ?? 0,
    recordedTurns: existing?.recordedTurns ?? [],
    mistakeDetails: existing?.mistakeDetails ?? [],
    missingAreas:
      run.completion?.evidence?.missing?.map((item) => item.label) ?? existing?.missingAreas ?? [],
    demonstratedAreas:
      run.completion?.evidence?.demonstrated?.map((item) => item.label) ?? existing?.demonstratedAreas ?? [],
    understandingLabel: run.completion?.understandingLabel ?? run.understandingLabel ?? null,
    completionReason: run.completion?.reason ?? null,
    solutionRevealed: Boolean(run.completion?.solutionRevealed ?? run.solutionRevealed),
  };
}

// Records a completed turn response `{ run, turn }` into the store without
// duplicating turns or losing prior runs when `resetRun` reuses `runId`.
export function recordTurnInStore(store, run, turn) {
  if (!run || !turn) return store;

  let sessionIndex = store.sessions.findIndex(
    (s) => s.sessionKey === store.activeKey && s.runId === run.runId,
  );

  // If the current active record already holds a completed run or a higher turn
  // count than `turn.number` (meaning resetRun reused the runId), start a fresh entry.
  if (sessionIndex !== -1) {
    const current = store.sessions[sessionIndex];
    const alreadyRecordedSameTurn = current.recordedTurns.includes(turn.number);
    if (alreadyRecordedSameTurn || turn.number <= current.turnsUsed && current.completed) {
      sessionIndex = -1;
    }
  }

  // Also check if a non-active in-progress session matches this runId (e.g. page reload).
  if (sessionIndex === -1 && turn.number > 1) {
    const resumedIndex = store.sessions.findIndex(
      (s) => s.runId === run.runId && !s.completed && !s.recordedTurns.includes(turn.number),
    );
    if (resumedIndex !== -1) sessionIndex = resumedIndex;
  }

  const existing = sessionIndex !== -1 ? store.sessions[sessionIndex] : null;
  const sessionKey = existing?.sessionKey ?? makeSessionKey(run.runId);
  const nextEntry = buildSessionEntry(sessionKey, run, existing);

  if (!nextEntry.recordedTurns.includes(turn.number)) {
    nextEntry.recordedTurns = [...nextEntry.recordedTurns, turn.number];
    const classification = classifyTurn(turn);

    if (classification.isCorrect) {
      nextEntry.correctAnswers += 1;
    } else if (classification.isIncorrect) {
      nextEntry.incorrectAnswers += 1;
      nextEntry.mistakes += 1;
      const snippet = latestLearnerContent(run, turn.number).trim();
      const feedback = latestTutorContent(run, turn.number);
      nextEntry.mistakeDetails = [
        ...nextEntry.mistakeDetails,
        {
          turn: turn.number,
          status: turn.status,
          attemptExcerpt: snippet.length > 90 ? `${snippet.slice(0, 87)}...` : snippet,
          tutorNote: feedback ?? 'Incomplete or incorrect binary search trace.',
        },
      ];
    } else if (turn.intent === 'help_request') {
      nextEntry.hintRequestsCount += 1;
    } else if (turn.intent === 'concept_explanation') {
      nextEntry.conceptExplanationsCount += 1;
    }
  }

  const sessions =
    sessionIndex !== -1
      ? store.sessions.map((item, idx) => (idx === sessionIndex ? nextEntry : item))
      : [nextEntry, ...store.sessions];

  return {
    version: 1,
    activeKey: sessionKey,
    sessions,
  };
}

// Reconciles a restored run (e.g. on page load via sessionStorage) if its
// completion state changed while not yet reflected, without creating fake sessions.
export function syncRunInStore(store, run) {
  if (!run || (run.progress?.turnCount ?? 0) === 0) return store;

  const idx = store.sessions.findIndex(
    (s) =>
      (s.sessionKey === store.activeKey && s.runId === run.runId) ||
      (s.runId === run.runId && !s.completed),
  );
  if (idx === -1) return store;

  const existing = store.sessions[idx];
  const updated = buildSessionEntry(existing.sessionKey, run, existing);
  const unchanged =
    updated.completed === existing.completed &&
    updated.turnsUsed === existing.turnsUsed &&
    updated.hintsUsed === existing.hintsUsed &&
    updated.understandingLabel === existing.understandingLabel;
  if (unchanged) return store;

  const sessions = store.sessions.map((item, i) => (i === idx ? updated : item));
  return { ...store, activeKey: existing.sessionKey, sessions };
}

export function startFreshSessionInStore(store) {
  if (!store.activeKey) return store;
  return { ...store, activeKey: null };
}

export function computePerformanceSummary(sessions) {
  let questionsAttempted = 0;
  let correctAnswers = 0;
  let incorrectAnswers = 0;
  let totalMistakes = 0;
  let completedSessions = 0;

  for (const session of sessions) {
    const evaluatedCount = (session.correctAnswers ?? 0) + (session.incorrectAnswers ?? 0);
    if (evaluatedCount > 0 || session.completed) {
      questionsAttempted += 1;
    }
    correctAnswers += session.correctAnswers ?? 0;
    incorrectAnswers += session.incorrectAnswers ?? 0;
    totalMistakes += session.mistakes ?? 0;
    if (session.completed) {
      completedSessions += 1;
    }
  }

  const totalEvaluated = correctAnswers + incorrectAnswers;
  const accuracyPercent = totalEvaluated > 0 ? Math.round((correctAnswers / totalEvaluated) * 100) : null;

  return {
    questionsAttempted,
    correctAnswers,
    incorrectAnswers,
    totalMistakes,
    accuracyPercent,
    completedSessions,
  };
}

export function deriveSessionOutcomeLabel(session) {
  if (session.correctAnswers > 0 && session.completionReason === 'correct') {
    return { text: 'Answered correctly', tone: 'correct' };
  }
  if (session.incorrectAnswers > 0 && session.completed) {
    return { text: 'Answered incorrectly', tone: 'incorrect' };
  }
  if (session.incorrectAnswers > 0) {
    return { text: 'Incorrect attempt(s)', tone: 'incorrect' };
  }
  if (session.solutionRevealed) {
    return { text: 'Solution viewed', tone: 'neutral' };
  }
  if (session.conceptExplanationsCount > 0 || session.hintRequestsCount > 0) {
    return { text: 'Concept / help only', tone: 'neutral' };
  }
  return { text: 'In progress', tone: 'neutral' };
}
