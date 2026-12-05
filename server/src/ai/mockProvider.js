// MockTutorProvider: an offline, deterministic test double. It is NOT generative
// AI and must never pass for Gemini:
//   - mode is 'mock' and generative is false;
//   - every text it writes starts with the MOCK prefix;
//   - the factory only builds it when AI_PROVIDER=mock AND ALLOW_MOCK_AI=true,
//     and refuses it in production.

import { buildRuleBasedAssessment, buildRuleBasedSummary } from './ruleBasedTutor.js';

export const MOCK_LABEL = 'MOCK AI — NOT GENERATIVE';
export const MOCK_PREFIX = '[MOCK AI — NOT GENERATIVE] ';

const pause = (ms) => (ms > 0 ? new Promise((resolve) => setTimeout(resolve, ms)) : Promise.resolve());

export class MockTutorProvider {
  /** @param {{ latencyMs?: number }} [options]  latencyMs simulates model latency (useful for UI work) */
  constructor({ latencyMs = 0 } = {}) {
    this.mode = 'mock';
    this.label = MOCK_LABEL;
    this.model = null;
    this.generative = false;
    this.latencyMs = latencyMs;
  }

  isConfigured() {
    return true;
  }

  async generateAssessment(request) {
    await pause(this.latencyMs);
    return buildRuleBasedAssessment(request, { prefix: MOCK_PREFIX });
  }

  async generateSummary(request) {
    await pause(this.latencyMs);
    return buildRuleBasedSummary(request, { prefix: MOCK_PREFIX });
  }
}
