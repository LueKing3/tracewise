// Converts a Zod schema into the JSON Schema subset Gemini structured output
// accepts. Zod stays the single source of truth; this only post-processes:
//   - drops `$schema` and length/uniqueness keywords the API ignores anyway
//   - rewrites `anyOf: [X, {type: "null"}]` as `type: [X, "null"]` (fewer states)

import { z } from 'zod';
import { aiAssessmentSchema, aiSummarySchema } from './aiAssessment.js';

const UNSUPPORTED_KEYWORDS = new Set([
  '$schema',
  'minLength',
  'maxLength',
  'pattern',
  'minProperties',
  'maxProperties',
  'uniqueItems',
  'contains',
  'minContains',
  'maxContains',
]);

function convert(node) {
  if (Array.isArray(node)) return node.map(convert);
  if (node === null || typeof node !== 'object') return node;

  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (UNSUPPORTED_KEYWORDS.has(key)) continue;
    if (key === 'properties') {
      // Keys here are property NAMES, not keywords, so they must not be filtered.
      out.properties = Object.fromEntries(Object.entries(value).map(([name, sub]) => [name, convert(sub)]));
      continue;
    }
    out[key] = convert(value);
  }

  if (Array.isArray(out.anyOf) && out.anyOf.length === 2) {
    const nullIndex = out.anyOf.findIndex((s) => s && s.type === 'null' && Object.keys(s).length === 1);
    const other = nullIndex === -1 ? null : out.anyOf[1 - nullIndex];
    if (other && typeof other.type === 'string') {
      const { anyOf, ...rest } = out; // eslint-disable-line no-unused-vars
      return { ...other, ...rest, type: [other.type, 'null'] };
    }
  }
  return out;
}

export function toGeminiJsonSchema(zodSchema) {
  return convert(z.toJSONSchema(zodSchema));
}

export const assessmentJsonSchema = toGeminiJsonSchema(aiAssessmentSchema);
export const summaryJsonSchema = toGeminiJsonSchema(aiSummarySchema);
