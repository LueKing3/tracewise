// Zod schemas for what an AI provider must return. Every model response is
// validated against these before anything is used or shown.

import { z } from 'zod';
import { CONCEPT_CHECKPOINT_KEYS, CORE_CRITERION_KEYS } from '../content/criteria.js';

export const INTENTS = Object.freeze([
  'attempt',
  'help_request',
  'empty',
  'off_topic',
  'unsupported_topic',
  'prompt_injection',
  'solution_request',
]);

const coreCriterionSchema = z.object({
  evidence: z
    .string()
    .max(500)
    .describe('Short quote or paraphrase of what the learner actually wrote for this criterion, or "not shown".'),
  met: z
    .boolean()
    .describe('true only if the latest learner message explicitly and correctly demonstrates this criterion.'),
});

const checkpointSchema = z.object({
  evidence: z
    .string()
    .max(500)
    .describe('Short quote or paraphrase of the learner\'s explanation for this checkpoint, or "not shown".'),
  demonstrated: z
    .boolean()
    .describe('true only if the latest learner message explains this concept correctly in their own words.'),
});

const keyed = (keys, schema) => z.object(Object.fromEntries(keys.map((key) => [key, schema])));

export const aiAssessmentSchema = z.object({
  intent: z.enum(INTENTS).describe('Classification of the latest learner message.'),
  coreCriteria: keyed(CORE_CRITERION_KEYS, coreCriterionSchema),
  conceptualCheckpoints: keyed(CONCEPT_CHECKPOINT_KEYS, checkpointSchema),
  misconceptions: z
    .array(
      z.object({
        description: z.string().min(1).max(400).describe('A specific misconception or gap, in plain words.'),
        evidence: z.string().max(400).describe('What the learner wrote that shows it.'),
      }),
    )
    .max(4)
    .describe('Specific misconceptions visible in the latest message. Empty array if none.'),
  hint: z
    .string()
    .min(1)
    .max(900)
    .nullable()
    .describe('The hint to show if the answer is not fully correct, or null when no hint is permitted.'),
  clarificationQuestion: z
    .string()
    .min(1)
    .max(400)
    .nullable()
    .describe('One neutral clarifying question, only if permitted and genuinely necessary; otherwise null.'),
});

export const aiSummarySchema = z.object({
  explanation: z
    .string()
    .min(1)
    .max(1500)
    .describe('Concise, evidence-based explanation of the final assessment.'),
  nextStep: z
    .string()
    .min(1)
    .max(700)
    .describe('Exactly one personalised next-step recommendation.'),
});
