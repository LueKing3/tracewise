// The authoritative learning material for TraceWise. Everything the tutor says
// must be grounded in this file. Text is taken verbatim from the hackathon brief.

export const PRACTICE_PROBLEM = Object.freeze({
  array: Object.freeze([3, 8, 12, 17, 23, 31, 38, 42, 56]),
  target: 31,
  mustDemonstrate: Object.freeze([
    'Initial low and high values.',
    'Mid index and corresponding array element in every iteration.',
    'Correct low/high updates.',
    'Final index.',
    'Number of middle elements inspected.',
  ]),
});

export const CONCEPT_CARD = Object.freeze({
  title: 'Binary Search on a Sorted Array',
  learningObjective:
    'The learner should be able to explain how Binary Search works on a sorted array, trace changes to its search boundaries and identify the position of a target element.',
  learningNotes: Object.freeze({
    summary: Object.freeze([
      'Binary Search is an efficient searching algorithm for finding an element in a sorted collection.',
      'It repeatedly divides the remaining search range into two halves.',
    ]),
    stepsIntro: 'For ascending-order arrays:',
    steps: Object.freeze([
      'Initialise low to the first index and high to the last index.',
      'Calculate mid = floor((low + high) / 2).',
      'Compare array[mid] with the target.',
      'If equal, the target is found.',
      'If the middle element is smaller than the target, update low = mid + 1.',
      'If the middle element is greater than the target, update high = mid - 1.',
      'Repeat while low <= high.',
      'If low > high, the target is absent.',
    ]),
    importantConcepts: Object.freeze([
      'Input must be sorted in ascending order.',
      'Array indexing starts from zero.',
      'Each iteration eliminates approximately half the remaining search range.',
      'Time complexity: O(log n).',
      'Auxiliary space of iterative Binary Search: O(1).',
      'This exercise assumes distinct elements.',
    ]),
  }),
  practiceProblem: PRACTICE_PROBLEM,
});

// PRIVATE: only sent to a client after the solution has been revealed.
export const REFERENCE_SOLUTION = Object.freeze({
  trace: Object.freeze([
    Object.freeze({ iteration: 1, low: 0, high: 8, mid: 4, value: 23, decision: '31 is greater. Set low = 5' }),
    Object.freeze({ iteration: 2, low: 5, high: 8, mid: 6, value: 38, decision: '31 is smaller. Set high = 5' }),
    Object.freeze({ iteration: 3, low: 5, high: 5, mid: 5, value: 31, decision: 'Target found' }),
  ]),
  result: Object.freeze({
    target: 31,
    index: 5,
    middleElementsInspected: 3,
    searchSuccessful: true,
  }),
  midSequence: Object.freeze([4, 6, 5]),
  reasoning: Object.freeze([
    'Start with low = 0 and high = 8, the first and last indices of the 9-element array.',
    'Iteration 1: mid = floor((0 + 8) / 2) = 4 and array[4] = 23. Since 23 is smaller than 31, everything at or before index 4 is too small, so low = mid + 1 = 5.',
    'Iteration 2: mid = floor((5 + 8) / 2) = 6 and array[6] = 38. Since 38 is greater than 31, everything at or after index 6 is too large, so high = mid - 1 = 5.',
    'Iteration 3: mid = floor((5 + 5) / 2) = 5 and array[5] = 31, which equals the target, so the search stops.',
    'The target 31 is at index 5 and 3 middle elements were inspected (indices 4, 6 and 5).',
  ]),
});

// What the browser may see before the run ends: no reference solution.
export function getPublicConceptCard() {
  return CONCEPT_CARD;
}

export function getPublicSolution() {
  return REFERENCE_SOLUTION;
}
