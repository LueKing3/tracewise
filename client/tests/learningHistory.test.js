import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clearHistoryStore,
  computePerformanceSummary,
  deriveSessionOutcomeLabel,
  loadHistoryStore,
  recordTurnInStore,
  saveHistoryStore,
  startFreshSessionInStore,
} from '../src/lib/learningHistory.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function makeRun({
  runId = 'run-1',
  status = 'in_progress',
  turnCount = 1,
  hintCount = 0,
  messages = [],
  completion = null,
  understandingLabel = null,
  solutionRevealed = false,
} = {}) {
  return {
    runId,
    status,
    limits: { maxTurns: 3, maxHints: 2, maxClarifications: 1, maxMessageLength: 2000 },
    progress: { turnCount, hintCount, clarificationUsed: false, turnsRemaining: 3 - turnCount, hintsRemaining: 2 - hintCount },
    conceptCard: { title: 'Binary Search on a Sorted Array', practiceProblem: { target: 31, array: [3, 7, 12, 18, 23, 31, 38, 42, 56] } },
    messages,
    understandingLabel,
    solutionRevealed,
    completion,
  };
}

describe('learningHistory tracking & persistence', () => {
  it('handles empty localStorage gracefully', () => {
    const storage = createMemoryStorage();
    const store = loadHistoryStore(storage);
    assert.deepEqual(store.sessions, []);
    const summary = computePerformanceSummary(store.sessions);
    assert.deepEqual(summary, {
      questionsAttempted: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      totalMistakes: 0,
      accuracyPercent: null,
      completedSessions: 0,
    });
  });

  it('never counts concept explanations, hint requests, or clarifications as mistakes', () => {
    const storage = createMemoryStorage();
    let store = loadHistoryStore(storage);

    store = recordTurnInStore(
      store,
      makeRun({ turnCount: 1, hintCount: 0, messages: [{ role: 'learner', turn: 1, content: "I don't understand." }, { role: 'tutor', turn: 1, type: 'concept_explanation', content: 'Binary search...' }] }),
      { number: 1, intent: 'concept_explanation', status: 'not_applicable', outcome: 'concept_explanation', hintLevel: null },
    );
    store = recordTurnInStore(
      store,
      makeRun({ turnCount: 2, hintCount: 1, messages: [{ role: 'learner', turn: 2, content: 'Can I have a hint?' }, { role: 'tutor', turn: 2, type: 'hint', content: 'Start with low and high.' }] }),
      { number: 2, intent: 'help_request', status: 'incorrect', outcome: 'hint', hintLevel: 1 },
    );

    const summary = computePerformanceSummary(store.sessions);
    assert.equal(summary.incorrectAnswers, 0);
    assert.equal(summary.totalMistakes, 0);
    assert.equal(summary.accuracyPercent, null);
    assert.equal(deriveSessionOutcomeLabel(store.sessions[0]).text, 'Concept / help only');
  });

  it('counts incorrect attempts, correct attempts, accuracy, and persists across reload', () => {
    const storage = createMemoryStorage();
    let store = loadHistoryStore(storage);

    store = recordTurnInStore(
      store,
      makeRun({
        turnCount: 1,
        hintCount: 1,
        messages: [
          { role: 'learner', turn: 1, content: 'low=1, high=9' },
          { role: 'tutor', turn: 1, type: 'hint', content: 'Indexing starts at zero.' },
        ],
      }),
      { number: 1, intent: 'attempt', status: 'incorrect', outcome: 'hint', hintLevel: 1 },
    );

    store = recordTurnInStore(
      store,
      makeRun({
        status: 'completed',
        turnCount: 2,
        hintCount: 1,
        understandingLabel: 'Developing',
        completion: {
          reason: 'correct',
          understandingLabel: 'Developing',
          solutionRevealed: false,
          evidence: { demonstrated: [{ key: 'initialBoundaries', label: 'Initial low and high' }], missing: [] },
        },
        messages: [
          { role: 'learner', turn: 1, content: 'low=1, high=9' },
          { role: 'tutor', turn: 1, type: 'hint', content: 'Indexing starts at zero.' },
          { role: 'learner', turn: 2, content: 'full trace...' },
        ],
      }),
      { number: 2, intent: 'attempt', status: 'correct', outcome: 'complete_correct', hintLevel: null },
    );

    saveHistoryStore(store, storage);
    const reloaded = loadHistoryStore(storage);
    assert.equal(reloaded.sessions.length, 1);
    assert.equal(reloaded.sessions[0].mistakes, 1);
    assert.equal(reloaded.sessions[0].hintsUsed, 1);
    assert.equal(reloaded.sessions[0].understandingLabel, 'Developing');
    assert.equal(deriveSessionOutcomeLabel(reloaded.sessions[0]).text, 'Answered correctly');

    const summary = computePerformanceSummary(reloaded.sessions);
    assert.deepEqual(summary, {
      questionsAttempted: 1,
      correctAnswers: 1,
      incorrectAnswers: 1,
      totalMistakes: 1,
      accuracyPercent: 50,
      completedSessions: 1,
    });
  });

  it('preserves previous session when resetRun reuses the same runId and clears on reset', () => {
    const storage = createMemoryStorage();
    let store = loadHistoryStore(storage);

    store = recordTurnInStore(
      store,
      makeRun({
        runId: 'same-id',
        status: 'completed',
        turnCount: 1,
        understandingLabel: 'Demonstrated Understanding',
        completion: { reason: 'correct', understandingLabel: 'Demonstrated Understanding', solutionRevealed: false },
      }),
      { number: 1, intent: 'attempt', status: 'correct', outcome: 'complete_correct', hintLevel: null },
    );

    store = startFreshSessionInStore(store);

    store = recordTurnInStore(
      store,
      makeRun({
        runId: 'same-id',
        status: 'completed',
        turnCount: 1,
        hintCount: 0,
        solutionRevealed: true,
        understandingLabel: 'Getting Started',
        completion: { reason: 'solution_requested', understandingLabel: 'Getting Started', solutionRevealed: true },
      }),
      { number: 1, intent: 'solution_request', status: 'not_applicable', outcome: 'reveal_solution', hintLevel: null },
    );

    assert.equal(store.sessions.length, 2);
    const cleared = clearHistoryStore(storage);
    assert.deepEqual(cleared.sessions, []);
    assert.deepEqual(loadHistoryStore(storage).sessions, []);
  });
});
