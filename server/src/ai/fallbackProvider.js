// EmergencyFallbackProvider: optional rule-based guidance used ONLY when the real
// AI hits a genuine temporary problem (service error, network failure, quota).
// It is separate from MockTutorProvider, always labelled as fallback guidance,
// and the engine never uses it for configuration errors such as a missing or
// rejected API key. Off unless ENABLE_EMERGENCY_FALLBACK=true.

import { buildRuleBasedAssessment, buildRuleBasedSummary } from './ruleBasedTutor.js';

export const FALLBACK_LABEL = 'FALLBACK GUIDANCE — rule-based, not generative AI';
export const FALLBACK_PREFIX = '[FALLBACK GUIDANCE — AI temporarily unavailable, rule-based] ';

export class EmergencyFallbackProvider {
  constructor() {
    this.mode = 'fallback';
    this.label = FALLBACK_LABEL;
    this.model = null;
    this.generative = false;
  }

  isConfigured() {
    return true;
  }

  async generateAssessment(request) {
    return buildRuleBasedAssessment(request, { prefix: FALLBACK_PREFIX });
  }

  async generateSummary(request) {
    return buildRuleBasedSummary(request, { prefix: FALLBACK_PREFIX });
  }
}
