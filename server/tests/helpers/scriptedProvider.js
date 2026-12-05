// A test double for failure scenarios. Each queued step is either a raw object
// to return, an Error to throw, or a function (request) => object. When the
// queue is empty it falls back to the deterministic rule-based answers, so a test
// only scripts the turns it cares about.

import { buildRuleBasedAssessment, buildRuleBasedSummary } from '../../src/ai/ruleBasedTutor.js';
import { CONCEPT_CHECKPOINT_KEYS, CORE_CRITERION_KEYS } from '../../src/content/criteria.js';

export class ScriptedProvider {
  constructor({ mode = 'gemini', assessments = [], summaries = [] } = {}) {
    this.mode = mode;
    this.label = 'Gemini (scripted test double)';
    this.model = 'scripted-test-model';
    this.generative = mode === 'gemini';
    this.assessmentQueue = [...assessments];
    this.summaryQueue = [...summaries];
    this.assessmentCalls = [];
    this.summaryCalls = [];
  }

  isConfigured() {
    return true;
  }

  async generateAssessment(request) {
    this.assessmentCalls.push(request);
    return this.#next(this.assessmentQueue, request, () => buildRuleBasedAssessment(request, { prefix: '' }));
  }

  async generateSummary(request) {
    this.summaryCalls.push(request);
    return this.#next(this.summaryQueue, request, () => buildRuleBasedSummary(request, { prefix: '' }));
  }

  #next(queue, request, fallback) {
    if (queue.length === 0) return fallback();
    const step = queue.shift();
    if (step instanceof Error) throw step;
    return typeof step === 'function' ? step(request) : step;
  }
}

// A schema-valid raw assessment. `met` lists the core criteria to mark as met.
export function rawAssessment({
  intent = 'attempt',
  met = [],
  hint = 'Try calculating the first middle index and comparing array[mid] with the target. What do you notice?',
  clarificationQuestion = null,
  misconceptions = [],
} = {}) {
  return {
    intent,
    coreCriteria: Object.fromEntries(
      CORE_CRITERION_KEYS.map((key) => [key, { met: met.includes(key), evidence: met.includes(key) ? 'shown by learner' : 'not shown' }]),
    ),
    conceptualCheckpoints: Object.fromEntries(
      CONCEPT_CHECKPOINT_KEYS.map((key) => [key, { demonstrated: false, evidence: 'not shown' }]),
    ),
    misconceptions,
    hint,
    clarificationQuestion,
  };
}

export const rawSummary = (overrides = {}) => ({
  explanation: 'You showed some of the trace and the remaining parts were missing.',
  nextStep: 'Re-trace the search for 56 in the same array, writing mid at every step.',
  ...overrides,
});

// Mimics the shape of an SDK error without importing SDK internals.
export function sdkError(status, { name = 'APIError', message = 'sdk failure', headers } = {}) {
  return Object.assign(new Error(message), { status, name, headers });
}

// A fake @google/genai client. `behaviour(callIndex, params)` returns an
// interaction-shaped object or throws. All calls are recorded.
export function fakeGeminiClient(behaviour) {
  const calls = [];
  return {
    calls,
    interactions: {
      async create(params, options) {
        calls.push({ params, options });
        return behaviour(calls.length - 1, params, options);
      },
    },
  };
}

export const interactionWith = (value) => ({
  status: 'completed',
  output_text: typeof value === 'string' ? value : JSON.stringify(value),
});
