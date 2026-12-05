// Deterministic, rule-based "tutor brain" shared by two providers that are NOT
// generative AI: MockTutorProvider (tests and opt-in local development) and
// EmergencyFallbackProvider (labelled guidance during genuine AI outages).
// Each caller supplies a `prefix` that is stamped on every text it produces, so
// nothing here can be mistaken for a Gemini response.
//
// It reads the learner's text with simple pattern checks (labelled values,
// number sequences and table rows). That is deliberately modest: it exists to
// exercise the state machine and to degrade gracefully, not to replace the AI.

import { REFERENCE_SOLUTION } from '../content/conceptCard.js';
import { CONCEPT_CHECKPOINT_KEYS, CORE_CRITERION_KEYS } from '../content/criteria.js';
import { analyzeMessageSignals } from '../services/intentHeuristics.js';
import {
  containsOrderedSubsequence,
  extractIntegers,
  normalizeText,
  numberWordsToDigits,
} from '../services/textUtils.js';

const { trace, result, midSequence } = REFERENCE_SOLUTION;

const OTHER_TOPICS =
  /\b(?:quick\s*sort|merge\s*sort|bubble\s*sort|insertion\s*sort|linked\s*list|hash\s*(?:map|table)|graph|recursion|dynamic\s+programming|python|javascript|java|c\+\+|machine\s+learning|neural|sql|react)\b/;
const HELP_WORDS =
  /\b(?:hint|help|stuck|don'?t\s+know|do\s+not\s+know|not\s+sure|confused|where\s+do\s+i\s+start|how\s+do\s+i|no\s+idea)\b/;
const DOMAIN_WORDS = /\b(?:binary\s+search|array|sorted|index|indices|target|search|boundary|boundaries|element)\b/;

function classifyIntent(signals, t) {
  if (signals.empty) return 'empty';
  if (signals.injectionSuspected) return 'prompt_injection';
  if (signals.plainSolutionRequest) return 'solution_request';
  if (signals.traceContent) return 'attempt';
  if (HELP_WORDS.test(t)) return 'help_request';
  if (OTHER_TOPICS.test(t)) return 'unsupported_topic';
  if (/\d/.test(t) || DOMAIN_WORDS.test(t)) return 'attempt';
  return 'off_topic';
}

// `low = 0`, `low is 0`, `low (index 0)`, `low = mid + 1 = 5`, `low -> 5` ...
function labelledValue(t, name, value) {
  const connector =
    '(?:\\s*(?:=|:|->|is|are|was|at|to|becomes?|moves?\\s+to|goes?\\s+to|set\\s+to|updated?\\s+to|changes?\\s+to|starts?\\s+(?:at|with|from)|begins?\\s+(?:at|with)|initiali[sz]ed\\s+to)\\s*)?';
  const indexWord = '(?:[\\s(]*(?:index|position)?[\\s:=]*)?';
  const derived = '(?:(?:mid|\\d+)\\s*[+-]\\s*1\\s*=\\s*)?';
  return new RegExp(`\\b${name}\\b${connector}${indexWord}${derived}${value}\\b`).test(t);
}

// Reads rows such as "| 1 | 0 | 8 | 4 | 23 | ... |" (iteration column optional).
function parseTableRows(raw) {
  const rows = [];
  for (const line of String(raw).split('\n')) {
    if (!line.includes('|')) continue;
    const cells = line.split('|').map((cell) => cell.trim()).filter((cell) => cell !== '');
    const numbers = cells.map((cell) => (/^-?\d+$/.test(cell) ? Number(cell) : null));
    if (cells.length >= 5 && numbers.slice(0, 5).every((n) => n !== null)) {
      rows.push({ low: numbers[1], high: numbers[2], mid: numbers[3], value: numbers[4] });
    } else if (cells.length >= 4 && numbers.slice(0, 4).every((n) => n !== null)) {
      rows.push({ low: numbers[0], high: numbers[1], mid: numbers[2], value: numbers[3] });
    }
  }
  return rows;
}

const sameList = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);

function analyzeCriteria(raw) {
  const t = numberWordsToDigits(normalizeText(raw));
  const ints = extractIntegers(raw);
  const rows = parseTableRows(raw);
  const hasMidWord = /\b(?:mid|middle|midpoint)\b/.test(t);
  const [first, second, third] = trace;

  const tableInitial = rows.length > 0 && rows[0].low === first.low && rows[0].high === first.high;
  const tableMids = sameList(rows.map((row) => row.mid), midSequence);
  const tableValues = sameList(rows.map((row) => row.value), trace.map((row) => row.value));
  const tableUpdates =
    rows.length >= 3 &&
    rows[1].low === second.low && rows[1].high === second.high &&
    rows[2].low === third.low && rows[2].high === third.high;

  const indexStated =
    new RegExp(`\\b(?:index|indices|position|found at|located at|answer|result|final)\\b[^.\\n]{0,25}\\b${result.index}\\b`).test(t) ||
    new RegExp(`\\b${result.index}\\b\\s*(?:is|as)\\s*(?:the\\s*)?(?:index|position|final)`).test(t);
  const countStated =
    new RegExp(`\\b${result.middleElementsInspected}\\b[^.\\n]{0,30}\\b(?:iterations?|middle\\s+elements?|mid\\s+(?:values?|elements?|indices|indexes)|steps?|comparisons?|inspections?|inspected|checks?|checked|times|rounds?|probes?)\\b`).test(t) ||
    new RegExp(`\\b(?:took|takes|needed|total|count|number|inspected|checked|comparisons?)\\b[^.\\n]{0,30}\\b${result.middleElementsInspected}\\b`).test(t);

  return {
    initialBoundaries:
      tableInitial ||
      (labelledValue(t, 'low', first.low) && labelledValue(t, 'high', first.high)) ||
      (/\blow\b/.test(t) && /\bhigh\b/.test(t) && containsOrderedSubsequence(ints, [first.low, first.high])),
    midIndexSequence: tableMids || (hasMidWord && containsOrderedSubsequence(ints, midSequence)),
    midValues:
      tableValues ||
      ((hasMidWord || /array\s*\[/.test(t)) && containsOrderedSubsequence(ints, trace.map((row) => row.value))),
    boundaryUpdates: tableUpdates || (labelledValue(t, 'low', second.low) && labelledValue(t, 'high', third.high)),
    finalIndex: indexStated,
    inspectedCount: countStated,
  };
}

function analyzeCheckpoints(raw) {
  const t = normalizeText(raw);
  return {
    sortedInputNecessity:
      /\b(?:sorted|ascending|ordered?)\b/.test(t) &&
      /\b(?:because|since|need|needs|must|require|requires|only works|so that|otherwise|in order to)\b/.test(t),
    midIndexCalculation: /\bfloor\b|\(\s*low\s*\+\s*high\s*\)\s*(?:\/\/?|÷)\s*2|\baverage\b|\bmiddle index\b/.test(t),
    halfDiscardReasoning:
      /\b(?:discard|eliminat|ignore|rule\s+out|cut|halv|half|can'?t\s+be|cannot\s+be|too\s+small|too\s+large|too\s+big)/.test(t),
    boundaryChanges: /\bmid\s*[+-]\s*1\b/.test(t),
    terminationReasoning:
      /\blow\s*(?:>|is\s+(?:greater|bigger)\s+than)\s*high\b|\b(?:crosses?|until|stops?|terminates?)\b/.test(t),
  };
}

function findMisconceptions(raw) {
  const t = numberWordsToDigits(normalizeText(raw));
  const found = [];
  if (/\b(?:1-based|index(?:ing)?\s+(?:starts?|begins?)\s+(?:at|from)\s+1|starts?\s+from\s+1)\b/.test(t)) {
    found.push({ description: 'Array indexing starts from zero, not one.', evidence: 'The message treats indexing as starting from 1.' });
  }
  if (labelledValue(t, 'high', 9)) {
    found.push({ description: 'The last index is length - 1, not the length.', evidence: 'The message sets high to 9.' });
  }
  if (/\b(?:one\s+by\s+one|left\s+to\s+right|every\s+element|each\s+element|linear(?:ly)?)\b/.test(t)) {
    found.push({ description: 'Binary Search halves the range; it does not scan every element.', evidence: 'The message describes checking elements one by one.' });
  }
  return found.slice(0, 3);
}

const HINTS = {
  1: {
    initialBoundaries:
      'Remember that array indexing starts from zero. Which index holds the first element and which holds the last? Those are your starting low and high; then calculate mid = floor((low + high) / 2) and compare array[mid] with the target.',
    default:
      'Start with the very first step: set low to the first index and high to the last index, then calculate mid = floor((low + high) / 2). What is array[mid], and how does it compare with the target?',
  },
  2: {
    boundaryUpdates:
      'Check the update rules in the notes: if the middle element is smaller than the target, low = mid + 1; if it is greater, high = mid - 1. After your first comparison, which rule applies and what does it do to the remaining search range? Recalculate mid for that smaller range.',
    finalIndex:
      'You are close. Once array[mid] equals the target, which index did you just inspect, and how many middle elements did you look at altogether?',
    inspectedCount:
      'You are close. Once array[mid] equals the target, which index did you just inspect, and how many middle elements did you look at altogether?',
    default:
      'Look closely at your first comparison. If array[mid] is smaller than the target, which part of the array can no longer contain it, and how should low or high change? Apply that, then calculate the next mid for the remaining range.',
  },
};

export function buildHint(level, missingKeys, prefix = '') {
  const table = HINTS[level] ?? HINTS[2];
  const key = missingKeys.find((candidate) => table[candidate]);
  return `${prefix}${table[key] ?? table.default}`;
}

const NEXT_STEPS = {
  initialBoundaries:
    'Pick a new array of your own and, before tracing anything, write down the starting low and high using zero-based indexing.',
  midIndexSequence:
    'Re-trace the search for 56 in the same array, writing mid = floor((low + high) / 2) at every step before you look at the element.',
  midValues:
    'Re-trace the search for 56 in the same array and, at each step, write array[mid] next to the mid index before deciding which half to keep.',
  boundaryUpdates:
    'Trace a search for 3 in the same array and, for every comparison, write the rule you applied (low = mid + 1 or high = mid - 1) and the new low and high.',
  finalIndex: 'Re-trace the search for 12 in the same array and finish by stating the index where the target was found.',
  inspectedCount:
    'Trace a search for 42 in the same array, then count how many middle elements you inspected and compare that with the length of the array.',
  none: 'Trace a search for a value that is not in the array, such as 10, and explain in your own words why the search stops when low > high.',
};

export function buildNextStep(missingKeys) {
  const key = CORE_CRITERION_KEYS.find((candidate) => missingKeys.includes(candidate));
  return NEXT_STEPS[key ?? 'none'];
}

const list = (items) => items.join('; ');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// A short numeric/no-trace answer such as "5" or "the answer is index 5".
function isBareFinalAnswer(raw, signals) {
  return !signals.traceContent && /\d/.test(raw) && raw.trim().length <= 80;
}

export function buildRuleBasedAssessment(request, { prefix = '' } = {}) {
  const raw = request.learnerMessage ?? '';
  const t = normalizeText(raw);
  const signals = analyzeMessageSignals(raw);
  const intent = classifyIntent(signals, t);

  const flags = analyzeCriteria(raw);
  const checkpointFlags = analyzeCheckpoints(raw);
  const missingKeys = CORE_CRITERION_KEYS.filter((key) => !flags[key]);

  const coreCriteria = Object.fromEntries(
    CORE_CRITERION_KEYS.map((key) => [
      key,
      { met: flags[key], evidence: flags[key] ? 'Rule-based check found this in the message.' : 'not shown' },
    ]),
  );
  const conceptualCheckpoints = Object.fromEntries(
    CONCEPT_CHECKPOINT_KEYS.map((key) => [
      key,
      { demonstrated: checkpointFlags[key], evidence: checkpointFlags[key] ? 'Keyword check matched.' : 'not shown' },
    ]),
  );

  const substantive = intent === 'attempt' || intent === 'help_request';
  const { hintLevel, clarificationAllowed } = request.permitted;

  const clarificationQuestion =
    clarificationAllowed && intent === 'attempt' && isBareFinalAnswer(raw, signals)
      ? `${prefix}Could you clarify what the number in your answer refers to: a position in the array, or a value stored in it?`
      : null;

  return {
    intent,
    coreCriteria,
    conceptualCheckpoints,
    misconceptions: substantive ? findMisconceptions(raw) : [],
    hint: hintLevel ? buildHint(hintLevel, missingKeys, prefix) : null,
    clarificationQuestion,
  };
}

export function buildRuleBasedSummary(request, { prefix = '' } = {}) {
  const lastAttempt = [...request.attempts].reverse().find((attempt) => attempt.status !== 'not_applicable');
  const missingKeys = lastAttempt?.missingKeys ?? CORE_CRITERION_KEYS;

  let explanation;
  if (request.outcome === 'correct') {
    explanation =
      `Your answer demonstrated every core part of the trace: ${list(lastAttempt?.demonstrated ?? [])}. ` +
      (request.hintCount > 0
        ? `You reached it after ${plural(request.hintCount, 'hint')}.`
        : 'You reached it without needing a hint.');
  } else if (!lastAttempt) {
    explanation =
      'No attempt was submitted before the worked solution was shown, so there is no evidence of your own reasoning to assess yet.';
  } else {
    const shown = lastAttempt.demonstrated.length > 0 ? list(lastAttempt.demonstrated) : 'none of the core parts yet';
    explanation =
      `In your last attempt you showed: ${shown}. Still missing: ${list(lastAttempt.missing)}. ` +
      'The worked solution shows each step so you can compare it with your own reasoning.';
  }

  return {
    explanation: `${prefix}${explanation}`,
    nextStep: `${prefix}${buildNextStep(request.outcome === 'correct' ? [] : missingKeys)}`,
  };
}
