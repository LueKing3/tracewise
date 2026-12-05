// Small text helpers shared by the deterministic guards and the rule-based tutor.

const UNITS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50 };

// Lower-case, unify look-alike symbols and collapse spaces (newlines are kept).
export function normalizeText(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2212\u2013\u2014]/g, '-')
    .replace(/[\u2192\u21d2\u27f6]/g, '->')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/[ \t\r\f\v]+/g, ' ')
    .trim();
}

// "thirty-one" -> "31", "five" -> "5". Only zero..ten and a few tens are handled,
// which is all the practice problem needs.
export function numberWordsToDigits(text) {
  return text
    .replace(/\b(twenty|thirty|forty|fifty)[\s-](one|two|three|four|five|six|seven|eight|nine)\b/g, (_, tens, unit) =>
      String(TENS[tens] + UNITS[unit]),
    )
    .replace(/\b(twenty|thirty|forty|fifty)\b/g, (_, tens) => String(TENS[tens]))
    .replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, (_, word) => String(UNITS[word]));
}

export function extractIntegers(text) {
  return (numberWordsToDigits(normalizeText(text)).match(/\d+/g) ?? []).map(Number);
}

// True when `wanted` appears inside `list` in order (not necessarily adjacent).
export function containsOrderedSubsequence(list, wanted) {
  let position = 0;
  for (const item of list) {
    if (item === wanted[position]) position += 1;
    if (position === wanted.length) return true;
  }
  return wanted.length === 0;
}

// True when every wanted value is present, honouring repeats (e.g. [5, 5] needs two 5s).
export function containsAllWithMultiplicity(list, wanted) {
  const remaining = [...list];
  for (const value of wanted) {
    const index = remaining.indexOf(value);
    if (index === -1) return false;
    remaining.splice(index, 1);
  }
  return true;
}

// Learner text is stored and displayed as plain text only: strip control characters.
export function sanitizeLearnerText(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}
