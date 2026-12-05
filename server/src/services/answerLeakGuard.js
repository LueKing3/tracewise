// Guards against a hint or clarification question giving the answer away. The
// reference solution is the yardstick: anything that states the final index, the
// later trace values, the full mid sequence, a boundary result or the inspected
// count is rejected, no matter how the model phrased it.
//
// Hint 1 is stricter: it must also not state the first middle element, because
// computing it is exactly what Hint 1 asks the learner to do.
//
// Echoing the learner is allowed, with one deliberate exception. A good tutor
// says "you found array[4] = 23, good" when the learner wrote exactly that, and
// that reveals nothing new. So an intermediate-trace fact is NOT a leak if the
// learner already wrote the same fact. The final index and the inspected count are
// never exempt: confirming a guessed answer would turn the tutor into an oracle.

import { REFERENCE_SOLUTION } from '../content/conceptCard.js';
import { normalizeText, numberWordsToDigits } from './textUtils.js';

const { trace, result } = REFERENCE_SOLUTION;
const finalIndex = String(result.index);
const lowAfterFirst = String(trace[1].low);
const highAfterSecond = String(trace[2].high);
const secondMid = String(trace[1].mid);
const secondValue = String(trace[1].value);
const firstValue = String(trace[0].value);
const count = String(result.middleElementsInspected);
const [m1, m2, m3] = REFERENCE_SOLUTION.midSequence.map(String);

const gap = '[^.?!\\n]';
const sep = '\\W+(?:(?:then|and|next)\\W+)*';
const assignment = '(?:=|:|->|becomes?|to|is|should\\s+be|moves?\\s+to|set\\s+to)';
const boundaryIs = (name, value) => new RegExp(`\\b${name}\\b\\W{0,8}${assignment}\\W{0,8}${value}\\b`);

const RULES = [
  {
    id: 'final_index',
    echoable: false,
    test: (t) =>
      new RegExp(`\\b(?:index|indices|position|located|found at|answer is|result is)\\b${gap}{0,25}\\b${finalIndex}\\b`).test(t) ||
      new RegExp(`\\b${finalIndex}\\b${gap}{0,20}\\b(?:is|as)\\b${gap}{0,15}\\b(?:the\\s+)?(?:index|position|answer|result)\\b`).test(t),
  },
  {
    id: 'inspected_count',
    echoable: false,
    test: (t) =>
      new RegExp(`\\b${count}\\b\\W{0,3}(?:iterations?|middle\\s+elements?|mid\\s+elements?|comparisons?|steps?|inspections?|checks?|times)\\b`).test(t),
  },
  { id: 'later_iteration_value', echoable: true, test: (t) => new RegExp(`\\b${secondValue}\\b`).test(t) },
  { id: 'mid_sequence', echoable: true, test: (t) => new RegExp(`\\b${m1}\\b${sep}${m2}${sep}${m3}\\b`).test(t) },
  {
    id: 'low_update',
    echoable: true,
    test: (t) => boundaryIs('low', lowAfterFirst).test(t) || new RegExp(`\\bmid\\s*\\+\\s*1\\s*=\\s*${lowAfterFirst}\\b`).test(t),
  },
  {
    id: 'high_update',
    echoable: true,
    test: (t) => boundaryIs('high', highAfterSecond).test(t) || new RegExp(`\\bmid\\s*-\\s*1\\s*=\\s*${highAfterSecond}\\b`).test(t),
  },
  {
    id: 'second_mid',
    echoable: true,
    test: (t) => new RegExp(`\\bmid\\b\\W{0,6}(?:=|:|is|->)\\W{0,6}${secondMid}\\b`).test(t),
  },
];

const HINT_ONE_ONLY = [{ id: 'first_iteration_value', echoable: true, test: (t) => new RegExp(`\\b${firstValue}\\b`).test(t) }];

const prepare = (value) => numberWordsToDigits(normalizeText(value));

/**
 * @param {string} text  the hint or clarification question to screen
 * @param {object} [options]
 * @param {number} [options.hintLevel]   1 is the strictest
 * @param {string} [options.learnerText] everything the learner has written in this run
 * @returns {string[]} ids of the leak rules the text breaks (empty = safe)
 */
export function findAnswerLeaks(text, { hintLevel = 1, learnerText = '' } = {}) {
  const t = prepare(text);
  const learner = prepare(learnerText);
  const rules = hintLevel <= 1 ? [...RULES, ...HINT_ONE_ONLY] : RULES;

  return rules
    .filter((rule) => rule.test(t))
    .filter((rule) => !(rule.echoable && learner !== '' && rule.test(learner)))
    .map((rule) => rule.id);
}
