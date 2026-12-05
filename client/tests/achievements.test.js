import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluateAchievements,
  loadDisplayName,
  saveDisplayName,
} from '../src/lib/achievements.js';
import {
  computePerformanceSummary,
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

describe('achievement qualification & progress calculation', () => {
  it('never awards any badge on a fresh empty visit', () => {
    const result = evaluateAchievements({
      questionsAttempted: 0,
      correctAnswers: 0,
      incorrectAnswers: 0,
      totalMistakes: 0,
      accuracyPercent: null,
      completedSessions: 0,
    });

    assert.equal(result.unlockedCount, 0);
    assert.equal(result.currentBadge, null);
    assert.equal(result.nextBadge.id, 'bronze');
    assert.equal(result.nextBadge.progress.percent, 0);
  });

  it('unlocks Bronze only when both >=3 completed sessions AND >=3 attempted questions are met', () => {
    const missingQuestions = evaluateAchievements({
      questionsAttempted: 2,
      correctAnswers: 2,
      incorrectAnswers: 0,
      totalMistakes: 0,
      accuracyPercent: 100,
      completedSessions: 3,
    });
    assert.equal(missingQuestions.currentBadge, null);

    const unlockedBronze = evaluateAchievements({
      questionsAttempted: 3,
      correctAnswers: 1,
      incorrectAnswers: 2,
      totalMistakes: 2,
      accuracyPercent: 33,
      completedSessions: 3,
    });
    assert.equal(unlockedBronze.unlockedCount, 1);
    assert.equal(unlockedBronze.currentBadge.id, 'bronze');
    assert.equal(unlockedBronze.nextBadge.id, 'silver');
  });

  it('requires >=10 completed sessions AND >=70% accuracy for Silver', () => {
    const lowAccuracy = evaluateAchievements({
      questionsAttempted: 12,
      correctAnswers: 6,
      incorrectAnswers: 4,
      totalMistakes: 4,
      accuracyPercent: 60,
      completedSessions: 12,
    });
    assert.equal(lowAccuracy.currentBadge.id, 'bronze');
    assert.equal(lowAccuracy.nextBadge.id, 'silver');

    const unlockedSilver = evaluateAchievements({
      questionsAttempted: 10,
      correctAnswers: 7,
      incorrectAnswers: 3,
      totalMistakes: 3,
      accuracyPercent: 70,
      completedSessions: 10,
    });
    assert.equal(unlockedSilver.unlockedCount, 2);
    assert.equal(unlockedSilver.currentBadge.id, 'silver');
    assert.equal(unlockedSilver.nextBadge.id, 'gold');
  });

  it('requires >=20 completed sessions AND >=85% accuracy for Gold', () => {
    const almostGold = evaluateAchievements({
      questionsAttempted: 20,
      correctAnswers: 16,
      incorrectAnswers: 4,
      totalMistakes: 4,
      accuracyPercent: 80,
      completedSessions: 20,
    });
    assert.equal(almostGold.currentBadge.id, 'silver');
    assert.equal(almostGold.nextBadge.id, 'gold');

    const unlockedGold = evaluateAchievements({
      questionsAttempted: 20,
      correctAnswers: 17,
      incorrectAnswers: 3,
      totalMistakes: 3,
      accuracyPercent: 85,
      completedSessions: 20,
    });
    assert.equal(unlockedGold.unlockedCount, 3);
    assert.equal(unlockedGold.currentBadge.id, 'gold');
    assert.equal(unlockedGold.nextBadge, null);
  });

  it('updates achievements from real Learning History and persists across reload without counting hints/concept explanations', () => {
    const storage = createMemoryStorage();
    let store = loadHistoryStore(storage);

    for (let i = 1; i <= 3; i += 1) {
      const runId = `run-${i}`;
      store = recordTurnInStore(
        store,
        {
          runId,
          status: 'in_progress',
          limits: { maxTurns: 3, maxHints: 2 },
          progress: { turnCount: 1, hintCount: 0, clarificationUsed: false },
          conceptCard: { title: 'Binary Search on a Sorted Array', practiceProblem: { target: 31 } },
          messages: [{ role: 'learner', turn: 1, content: "I don't understand." }],
        },
        { number: 1, intent: 'concept_explanation', status: 'not_applicable', outcome: 'concept_explanation', hintLevel: null },
      );

      store = recordTurnInStore(
        store,
        {
          runId,
          status: 'completed',
          limits: { maxTurns: 3, maxHints: 2 },
          progress: { turnCount: 2, hintCount: 0, clarificationUsed: false },
          conceptCard: { title: 'Binary Search on a Sorted Array', practiceProblem: { target: 31 } },
          understandingLabel: 'Demonstrated Understanding',
          completion: { reason: 'correct', understandingLabel: 'Demonstrated Understanding', solutionRevealed: false },
          messages: [{ role: 'learner', turn: 2, content: 'correct trace' }],
        },
        { number: 2, intent: 'attempt', status: 'correct', outcome: 'complete_correct', hintLevel: null },
      );

      store = startFreshSessionInStore(store);
    }

    saveHistoryStore(store, storage);
    const reloaded = loadHistoryStore(storage);
    const summary = computePerformanceSummary(reloaded.sessions);
    assert.equal(summary.totalMistakes, 0);
    assert.equal(summary.accuracyPercent, 100);
    assert.equal(summary.completedSessions, 3);

    const achievements = evaluateAchievements(summary);
    assert.equal(achievements.currentBadge.id, 'bronze');
  });

  it('persists optional learner display name in localStorage', () => {
    const storage = createMemoryStorage();
    saveDisplayName('Krishiv', storage);
    assert.equal(loadDisplayName(storage), 'Krishiv');
    saveDisplayName('   ', storage);
    assert.equal(loadDisplayName(storage), '');
  });
});
