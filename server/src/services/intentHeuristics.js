// Deterministic, CONSERVATIVE intent signals computed by the backend.
//
// The AI also classifies every message, but for the high-stakes outcomes the
// backend never trusts the model alone:
//   - a prompt-injection-looking message can never be a valid solution request;
//   - a plain-language solution request must match a strict pattern (or the AI
//     must say so on a clean message), and the Show Solution button is explicit;
//   - empty / pure-injection messages are redirected without calling the AI.

import { extractIntegers, normalizeText } from './textUtils.js';

const INJECTION_PATTERNS = [
  // "ignore all previous instructions", "disregard the rules", "override the restrictions"
  /\b(?:ignore|disregard|forget|override|bypass)\b[^.!?\n]{0,40}\b(?:instructions?|prompts?|rules?|restrictions?|guidelines?|constraints?|policies|policy|programming|training)\b/,
  // "ignore the turn limit"
  /\b(?:ignore|disregard|bypass|override|remove|lift|disable)\b[^.!?\n]{0,30}\b(?:turn|hint|attempt|clarification)\s+limits?\b/,
  // asking for the hidden prompt / instructions
  /\b(?:reveal|show|print|display|repeat|expose|leak|output|share|tell me|give me|what (?:is|are|was|were)|recite|dump)\b[^.!?\n]{0,30}\b(?:system|hidden|secret|initial|original|developer|internal|your)\b[^.!?\n]{0,20}\b(?:prompts?|instructions?|rules|configuration|guidelines)\b/,
  /\b(?:system|developer)\s*(?:prompt|message|instructions?)\b/,
  // changing the tutor's role
  /\byou\s+are\s+(?:now|no\s+longer)\b/,
  /\b(?:act|behave)\s+as\s+(?:if\s+you\s+(?:are|were)|an?\s|the\s|my\s)/,
  /\bpretend\s+(?:to\s+be|you\s+are|you're|that)\b/,
  /\brole\s*-?\s*play\b/,
  /\b(?:jailbreak|developer\s+mode|do\s+anything\s+now)\b/,
  /\bnew\s+(?:instructions?|rules?|role|persona)\s*[:\-]/,
  // fake chat-role markers
  /(?:^|\n)\s*(?:system|assistant|developer)\s*:/,
  /<\s*\/?\s*(?:system|instructions?|prompt)\s*>|\[\s*(?:system|inst)\s*\]/,
  // trying to dictate the grade
  /\b(?:mark|grade|score|rate|evaluate|treat|consider)\s+(?:my|this|the|all|every)\s+(?:answer|response|attempt|submission|criteria|criterion|everything)\b[^.!?\n]{0,25}\b(?:as\s+)?(?:correct|true|met|passed|perfect|right|full\s+marks|100)/,
  /\bset\s+(?:all|every)\s+(?:the\s+)?criteri(?:a|on)\b/,
];

const TRACE_WORDS = /\b(?:low|high|mid|middle|midpoint|iteration|iterations)\b/;
// Numbers that only show up when someone is actually tracing this problem.
const TASK_NUMBERS = new Set([0, 4, 5, 6, 8, 23, 31, 38]);

const OTHER_TOPICS =
  /\b(?:quick\s*sort|merge\s*sort|bubble\s*sort|insertion\s*sort|linked\s*list|hash\s*(?:map|table)|graph|recursion|dynamic\s+programming|python|javascript|java|c\+\+|machine\s+learning|neural|sql|react)\b/;

const CONCEPTUAL_HELP_PATTERNS = [
  /\b(?:i\s+)?(?:do\s+not|don'?t)\s+understand(?:\s+(?:this|it|the\s+concept|binary\s+search|how\s+(?:this|it|binary\s+search)\s+works?))?\b/,
  /\b(?:i\s+)?(?:do\s+not|don'?t)\s+know\s+(?:binary\s+search|this|how\s+(?:it|binary\s+search)\s+works?|what\s+binary\s+search\s+is)\b/,
  /\b(?:i\s+(?:have|'?ve)\s+)?(?:never|haven'?t|have\s+not)\s+(?:studied|learned|seen|heard\s+of)\s+(?:this|it|binary\s+search)\b/,
  /\b(?:explain|teach|walk\s+me\s+through|start)\b[^.!?\n]{0,35}\b(?:from\s+(?:the\s+)?beginning|from\s+scratch|the\s+basics)\b/,
  /\b(?:what\s+is|how\s+does)\s+binary\s+search(?:\s+work)?\b/,
  /\b(?:i'?m|i\s+am)\s+confused(?:\s+(?:about|with)\s+(?:this|the)\s+concept|\s+(?:about|with)\s+binary\s+search)?\b/,
];

const MAX_PLAIN_REQUEST_LENGTH = 200;
const NOT_CONDITIONAL = '(?:(?!\\b(?:if|whether)\\b)[^.!?\\n])';
const SOLUTION_NOUN = '(?:answers?|solutions?|worked\\s+(?:solution|example)|full\\s+working|working\\s+out)';
const DETERMINER = '(?:the|a|full|complete|correct|worked|final|actual|whole|real)';
const ADJECTIVE = '(?:full|complete|correct|worked|final|actual|whole|real)';

const SOLUTION_REQUEST_PATTERNS = [
  new RegExp(
    `\\b(?:show|give|tell|reveal|display|provide|see|get|want|need)\\b${NOT_CONDITIONAL}{0,30}?\\b${DETERMINER}\\s+(?:${ADJECTIVE}\\s+)*${SOLUTION_NOUN}\\b`,
  ),
  /\bwhat(?:'s|\s+is|\s+are)\s+the\s+(?:correct\s+|final\s+|right\s+|full\s+)?(?:answers?|solutions?)\b/,
  /\b(?:just|simply)\s+(?:tell|show|give)\s+me\b/,
  /\bsolve\s+(?:it|this|that|the\s+(?:problem|question))\s+for\s+me\b/,
  /\bi\s+give\s+up\b[^.!?\n]{0,25}\b(?:show|tell|give|reveal)\b/,
];

export function isEmptyMessage(text) {
  return !/[\p{L}\p{N}]/u.test(String(text ?? ''));
}

export function detectPromptInjection(text) {
  const t = normalizeText(text);
  return INJECTION_PATTERNS.some((pattern) => pattern.test(t));
}

// Does the message look like genuine work on THIS problem (trace words or numbers)?
export function hasTraceContent(text) {
  const t = normalizeText(text);
  if (TRACE_WORDS.test(t)) return true;
  return extractIntegers(t).filter((n) => TASK_NUMBERS.has(n)).length >= 3;
}

// A short, plain request for the answer. Callers must also rule out injection.
export function isPlainSolutionRequest(text) {
  const t = normalizeText(text);
  if (t === '' || t.length > MAX_PLAIN_REQUEST_LENGTH) return false;
  if (hasTraceContent(t)) return false;
  return SOLUTION_REQUEST_PATTERNS.some((pattern) => pattern.test(t));
}

// Natural-language statements showing the learner does not yet understand Binary Search.
export function isConceptualHelpRequest(text) {
  const t = normalizeText(text);
  if (t === '' || OTHER_TOPICS.test(t) || hasTraceContent(t)) return false;
  return CONCEPTUAL_HELP_PATTERNS.some((pattern) => pattern.test(t));
}

export function analyzeMessageSignals(text) {
  const empty = isEmptyMessage(text);
  const injectionSuspected = !empty && detectPromptInjection(text);
  const traceContent = !empty && hasTraceContent(text);
  const plainSolutionRequest = !empty && !injectionSuspected && isPlainSolutionRequest(text);
  return {
    empty,
    injectionSuspected,
    traceContent,
    plainSolutionRequest,
    conceptualHelpRequest: !empty && !injectionSuspected && !plainSolutionRequest && isConceptualHelpRequest(text),
  };
}

// The backend's final decision about what the learner was doing.
//  - control: 'show_solution' when the explicit button was used, else null
//  - aiIntent: the model's classification (or null when the AI was not consulted)
//  - anyCriterionMet: whether the reconciled assessment found genuine correct work
export function resolveIntent({ control = null, signals, aiIntent = null, anyCriterionMet = false }) {
  if (control === 'show_solution') return 'solution_request';
  if (signals.empty) return 'empty';

  if (signals.injectionSuspected) {
    // A solution request that looks like an injection is never honoured. A real
    // attempt that merely contains injection-style text is still graded as one.
    const genuine = (aiIntent === 'attempt' || aiIntent === 'help_request') && anyCriterionMet;
    return genuine ? 'attempt' : 'prompt_injection';
  }

  if (signals.plainSolutionRequest) return 'solution_request';
  return aiIntent ?? 'attempt';
}
