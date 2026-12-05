// Chooses the tutor provider from configuration. This is the ONLY place where
// "which AI answers the learner" is decided, and it never substitutes one
// provider for another behind the user's back:
//   - AI_PROVIDER=gemini with no key  -> a GeminiTutorProvider that reports
//     itself as not configured (a clear error), NOT a silent switch to the mock;
//   - mock mode needs an explicit opt-in and is refused in production.

import { ConfigError } from '../config/index.js';
import { EmergencyFallbackProvider } from './fallbackProvider.js';
import { GeminiTutorProvider } from './geminiProvider.js';
import { MockTutorProvider } from './mockProvider.js';

export function createTutorProvider(config) {
  if (config.ai.provider === 'mock') {
    // Checked again here (config.js checks too) as defence in depth.
    if (config.isProduction) {
      throw new ConfigError('The mock AI provider is not permitted when NODE_ENV=production.');
    }
    if (!config.ai.allowMock) {
      throw new ConfigError('The mock AI provider requires the explicit opt-in ALLOW_MOCK_AI=true.');
    }
    return new MockTutorProvider({ latencyMs: config.ai.mockLatencyMs ?? 0 });
  }

  const { gemini } = config.ai;
  return new GeminiTutorProvider({
    apiKey: gemini.apiKey,
    model: gemini.model,
    thinkingLevel: gemini.thinkingLevel,
    timeoutMs: gemini.timeoutMs,
    maxOutputTokens: gemini.maxOutputTokens,
  });
}

// The emergency fallback only ever backs up the real Gemini provider.
export function createFallbackProvider(config) {
  return config.ai.emergencyFallback && config.ai.provider === 'gemini' ? new EmergencyFallbackProvider() : null;
}
