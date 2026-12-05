// Maps real application state to the tutor guide's visual state. These are
// interaction cues, not emotions, and they never trigger a request: everything
// is derived from the run the backend already returned and from request status.
//
//   thinking        a tutor request is genuinely in flight
//   alert           the last request failed
//   encouragement   the run ended with a correct trace
//   solution        the run ended with the worked solution revealed
//   listening       the learner is writing in the composer
//   hint            the latest tutor message is a hint
//   clarification   the latest tutor message is a clarifying question
//   redirect        the latest tutor message steered back to the problem
//   idle            nothing else applies

export function resolveGuideState({ run, busy, error, composing }) {
  if (busy === 'submitting' || busy === 'revealing') return 'thinking';
  if (error) return 'alert';
  if (!run) return 'idle';
  if (run.completion) return run.completion.solutionRevealed ? 'solution' : 'encouragement';
  if (composing) return 'listening';

  const lastTutor = lastTutorMessage(run);
  if (lastTutor?.type === 'hint') return 'hint';
  if (lastTutor?.type === 'concept_explanation') return 'hint';
  if (lastTutor?.type === 'clarification') return 'clarification';
  if (lastTutor?.type === 'redirect') return 'redirect';
  return 'idle';
}

export function lastTutorMessage(run) {
  for (let i = run.messages.length - 1; i >= 0; i -= 1) {
    if (run.messages[i].role === 'tutor') return run.messages[i];
  }
  return null;
}

// A short status line shown next to the guide.
export function guideStatusText(state, { run, busy }) {
  switch (state) {
    case 'thinking':
      return busy === 'revealing' ? 'Preparing the worked solution…' : 'Thinking through your response…';
    case 'alert':
      return 'That request did not go through';
    case 'encouragement':
      return 'Run complete · correct trace';
    case 'solution':
      return 'Run complete · worked solution shown';
    case 'listening':
      return 'Listening';
    case 'hint': {
      const lastTutor = lastTutorMessage(run);
      if (lastTutor?.type === 'concept_explanation') return 'Explaining Binary Search';
      const level = lastTutor?.hintLevel;
      return level ? `Hint ${level} of ${run.limits.maxHints} given` : 'Hint given';
    }
    case 'clarification':
      return 'Asked a clarifying question';
    case 'redirect':
      return 'Steering back to the problem';
    default:
      return 'Ready when you are';
  }
}
