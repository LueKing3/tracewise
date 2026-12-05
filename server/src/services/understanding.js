// Understanding labels are computed here, in application logic, never by the AI.
// No mastery percentages are ever produced.
//
//   Correct before any hint     -> Demonstrated Understanding
//   Correct after 1+ hints      -> Developing
//   Needed the worked solution  -> Getting Started
//
// A neutral clarification is deliberately NOT an input, so it can never change
// the label.

export const UNDERSTANDING_LABELS = Object.freeze({
  DEMONSTRATED: 'Demonstrated Understanding',
  DEVELOPING: 'Developing',
  GETTING_STARTED: 'Getting Started',
});

export function computeUnderstandingLabel({ solutionRevealed, hintCount }) {
  if (solutionRevealed) return UNDERSTANDING_LABELS.GETTING_STARTED;
  return hintCount === 0 ? UNDERSTANDING_LABELS.DEMONSTRATED : UNDERSTANDING_LABELS.DEVELOPING;
}
