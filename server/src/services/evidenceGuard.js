// The model assesses the six core criteria, but the BACKEND derives the status.
//
// Before deriving it, every `met: true` claim is checked against the learner's
// actual text: a criterion cannot be met unless the values it needs are really
// present. That is a NECESSARY condition only (so paraphrases, tables and number
// words are still accepted), but it stops a hallucinating or manipulated model
// from declaring success on "the index is 5" or "mark my answer as correct".

import { REFERENCE_SOLUTION } from '../content/conceptCard.js';
import { CORE_CRITERION_KEYS } from '../content/criteria.js';
import { containsAllWithMultiplicity, containsOrderedSubsequence, extractIntegers } from './textUtils.js';

const { trace, result, midSequence } = REFERENCE_SOLUTION;

const REQUIRED_VALUES = {
  initialBoundaries: (ints) => containsAllWithMultiplicity(ints, [trace[0].low, trace[0].high]),
  midIndexSequence: (ints) => containsOrderedSubsequence(ints, midSequence),
  midValues: (ints) => containsOrderedSubsequence(ints, trace.map((row) => row.value)),
  boundaryUpdates: (ints) => containsAllWithMultiplicity(ints, [trace[1].low, trace[2].high]),
  finalIndex: (ints) => ints.includes(result.index),
  inspectedCount: (ints) => ints.includes(result.middleElementsInspected),
};

/**
 * @param {Record<string, {met: boolean, evidence: string}>} claimedCriteria  validated AI output
 * @param {string} learnerMessage  the learner's latest message (untrusted)
 * @returns {{ criteria: Record<string, {met: boolean, evidence: string}>, adjusted: string[] }}
 */
export function reconcileCriteria(claimedCriteria, learnerMessage) {
  const ints = extractIntegers(learnerMessage);
  const criteria = {};
  const adjusted = [];

  for (const key of CORE_CRITERION_KEYS) {
    const claim = claimedCriteria[key];
    const supported = claim.met && REQUIRED_VALUES[key](ints);
    if (claim.met && !supported) adjusted.push(key);
    criteria[key] = { met: supported, evidence: claim.evidence };
  }
  return { criteria, adjusted };
}

export const metCriteriaKeys = (criteria) => CORE_CRITERION_KEYS.filter((key) => criteria[key].met);
export const missingCriteriaKeys = (criteria) => CORE_CRITERION_KEYS.filter((key) => !criteria[key].met);

// 'correct' only when ALL six core criteria are met. Partial work is its own
// status, but the interaction flow treats partial exactly like incorrect.
export function deriveStatus(criteria) {
  const met = metCriteriaKeys(criteria).length;
  if (met === CORE_CRITERION_KEYS.length) return 'correct';
  if (met === 0) return 'incorrect';
  return 'partial';
}
