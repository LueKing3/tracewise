// The assessment rubric. `label` is shown to learners; `rubric` is PRIVATE (it
// contains answer values) and is only used inside AI prompts and server logic.

import { REFERENCE_SOLUTION } from './conceptCard.js';

const [first, second, third] = REFERENCE_SOLUTION.trace;

export const CORE_CRITERIA = Object.freeze([
  {
    key: 'initialBoundaries',
    label: 'Initial low and high values',
    rubric: `Initial boundaries: low = ${first.low} (first index) and high = ${first.high} (last index).`,
  },
  {
    key: 'midIndexSequence',
    label: 'Middle index in every iteration',
    rubric: `Middle index in every iteration, in order: ${REFERENCE_SOLUTION.midSequence.join(', ')}.`,
  },
  {
    key: 'midValues',
    label: 'Array element at each middle index',
    rubric: `Array element at each middle index, in order: ${REFERENCE_SOLUTION.trace.map((row) => row.value).join(', ')}.`,
  },
  {
    key: 'boundaryUpdates',
    label: 'Correct low/high updates',
    rubric:
      `Boundary updates: after ${first.value} < target set low = ${second.low} (high stays ${first.high}); ` +
      `after ${second.value} > target set high = ${third.high} (low stays ${second.low}); ` +
      `then low = high = ${third.low}.`,
  },
  {
    key: 'finalIndex',
    label: 'Final index of the target',
    rubric: `Final index of the target ${REFERENCE_SOLUTION.result.target}: ${REFERENCE_SOLUTION.result.index}.`,
  },
  {
    key: 'inspectedCount',
    label: 'Number of middle elements inspected',
    rubric: `Number of middle elements inspected: ${REFERENCE_SOLUTION.result.middleElementsInspected}.`,
  },
]);

export const CONCEPT_CHECKPOINTS = Object.freeze([
  { key: 'sortedInputNecessity', label: 'Why sorted input is necessary' },
  { key: 'midIndexCalculation', label: 'How the middle index is calculated' },
  { key: 'halfDiscardReasoning', label: 'Why one half can be discarded' },
  { key: 'boundaryChanges', label: 'How the search boundaries change' },
  { key: 'terminationReasoning', label: 'Why the algorithm terminates' },
]);

export const CORE_CRITERION_KEYS = Object.freeze(CORE_CRITERIA.map((criterion) => criterion.key));
export const CONCEPT_CHECKPOINT_KEYS = Object.freeze(CONCEPT_CHECKPOINTS.map((checkpoint) => checkpoint.key));

const CRITERION_LABELS = Object.fromEntries(CORE_CRITERIA.map((criterion) => [criterion.key, criterion.label]));
const CHECKPOINT_LABELS = Object.fromEntries(CONCEPT_CHECKPOINTS.map((checkpoint) => [checkpoint.key, checkpoint.label]));

export const criterionLabel = (key) => CRITERION_LABELS[key] ?? key;
export const checkpointLabel = (key) => CHECKPOINT_LABELS[key] ?? key;
