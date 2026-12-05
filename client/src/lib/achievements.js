// Achievement qualification and next-badge progress logic.
// Uses only verified Learning History summary metrics—never fabricates progress.

export const DISPLAY_NAME_STORAGE_KEY = 'tracewise.achievementDisplayName.v1';

export const ACHIEVEMENT_TIERS = Object.freeze([
  {
    id: 'bronze',
    rank: 1,
    tierLabel: 'Bronze',
    title: 'Getting Started',
    minSessions: 3,
    minQuestions: 3,
    minAccuracy: null,
    requirementText: 'Complete at least 3 learning sessions and attempt at least 3 questions.',
    congratsMessage:
      'You built a consistent Binary Search practice habit and completed your foundational trace sessions.',
  },
  {
    id: 'silver',
    rank: 2,
    tierLabel: 'Silver',
    title: 'Improving',
    minSessions: 10,
    minQuestions: null,
    minAccuracy: 70,
    requirementText: 'Complete at least 10 learning sessions while maintaining at least 70% accuracy.',
    congratsMessage:
      'Your range updates and midpoint reasoning are steadily sharpening across sustained practice.',
  },
  {
    id: 'gold',
    rank: 3,
    tierLabel: 'Gold',
    title: 'Mastery',
    minSessions: 20,
    minQuestions: null,
    minAccuracy: 85,
    requirementText: 'Complete at least 20 learning sessions while maintaining at least 85% accuracy.',
    congratsMessage:
      'You have demonstrated disciplined, high-accuracy Binary Search mastery across extended sessions.',
  },
]);

export function checkTierUnlocked(tier, summary) {
  const sessions = summary?.completedSessions ?? 0;
  const questions = summary?.questionsAttempted ?? 0;
  const accuracy = summary?.accuracyPercent ?? null;

  if (sessions < tier.minSessions) return false;
  if (tier.minQuestions !== null && questions < tier.minQuestions) return false;
  if (tier.minAccuracy !== null && (accuracy === null || accuracy < tier.minAccuracy)) return false;
  return true;
}

export function computeTierProgress(tier, summary) {
  const sessions = summary?.completedSessions ?? 0;
  const questions = summary?.questionsAttempted ?? 0;
  const accuracy = summary?.accuracyPercent ?? null;

  const sessionRatio = Math.min(1, sessions / tier.minSessions);
  const parts = [sessionRatio];
  const requirements = [
    {
      label: 'Completed sessions',
      current: Math.min(sessions, tier.minSessions),
      target: tier.minSessions,
      met: sessions >= tier.minSessions,
      text: `${sessions} / ${tier.minSessions} sessions`,
    },
  ];

  if (tier.minQuestions !== null) {
    parts.push(Math.min(1, questions / tier.minQuestions));
    requirements.push({
      label: 'Questions attempted',
      current: Math.min(questions, tier.minQuestions),
      target: tier.minQuestions,
      met: questions >= tier.minQuestions,
      text: `${questions} / ${tier.minQuestions} attempted`,
    });
  }

  if (tier.minAccuracy !== null) {
    const accValue = accuracy ?? 0;
    parts.push(Math.min(1, accValue / tier.minAccuracy));
    requirements.push({
      label: 'Accuracy',
      current: accuracy,
      target: tier.minAccuracy,
      met: accuracy !== null && accuracy >= tier.minAccuracy,
      text: `${accuracy === null ? '—' : `${accuracy}%`} / ${tier.minAccuracy}% accuracy`,
    });
  }

  const percent = Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
  return { percent, requirements };
}

export function evaluateAchievements(summary) {
  const tiers = ACHIEVEMENT_TIERS.map((tier) => ({
    ...tier,
    unlocked: checkTierUnlocked(tier, summary),
    progress: computeTierProgress(tier, summary),
  }));

  const unlockedTiers = tiers.filter((t) => t.unlocked);
  const currentBadge = unlockedTiers.length > 0 ? unlockedTiers[unlockedTiers.length - 1] : null;
  const nextBadge = tiers.find((t) => !t.unlocked) ?? null;

  return {
    tiers,
    unlockedCount: unlockedTiers.length,
    currentBadge,
    nextBadge,
  };
}

export function loadDisplayName(storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return '';
  try {
    return storage.getItem(DISPLAY_NAME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveDisplayName(name, storage = typeof window !== 'undefined' ? window.localStorage : null) {
  if (!storage) return;
  try {
    const trimmed = String(name ?? '').slice(0, 48);
    if (trimmed.trim() === '') storage.removeItem(DISPLAY_NAME_STORAGE_KEY);
    else storage.setItem(DISPLAY_NAME_STORAGE_KEY, trimmed);
  } catch {
    // ignore storage failures
  }
}
