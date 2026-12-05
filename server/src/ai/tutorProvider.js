// The provider contract. The tutoring engine only talks to this shape, so it can
// be tested with any provider and never knows about a concrete model SDK.
//
// A TutorProvider is an object with:
//   mode        'gemini' | 'mock' | 'fallback'   (never mislabelled)
//   label       human-readable label shown in the UI
//   model       model name or null
//   generative  true only for a real generative model
//   isConfigured()                       -> boolean
//   generateAssessment(assessmentRequest) -> Promise<unknown>  raw assessment object
//   generateSummary(summaryRequest)       -> Promise<unknown>  raw { explanation, nextStep }
//
// Providers return RAW objects. The engine validates them with Zod, so nothing a
// model says is trusted until it passes validation.

export const PROVIDER_MODES = Object.freeze({
  GEMINI: 'gemini',
  MOCK: 'mock',
  FALLBACK: 'fallback',
});

// Used for text written by fixed application rules (redirects, closing notes).
export const SYSTEM_SOURCE = Object.freeze({
  mode: 'system',
  label: 'TraceWise fixed rules (not AI)',
  model: null,
  generative: false,
});

export function assertTutorProvider(provider) {
  const problems = [];
  if (!provider || typeof provider !== 'object') problems.push('provider must be an object');
  else {
    if (!Object.values(PROVIDER_MODES).includes(provider.mode)) problems.push('provider.mode must be gemini, mock or fallback');
    if (typeof provider.label !== 'string' || provider.label === '') problems.push('provider.label must be a non-empty string');
    if (typeof provider.isConfigured !== 'function') problems.push('provider.isConfigured() is required');
    if (typeof provider.generateAssessment !== 'function') problems.push('provider.generateAssessment() is required');
    if (typeof provider.generateSummary !== 'function') problems.push('provider.generateSummary() is required');
  }
  if (problems.length > 0) throw new TypeError(`Invalid tutor provider: ${problems.join('; ')}`);
  return provider;
}

// Safe, public description of the active provider (health check + run payloads).
export function describeProvider(provider) {
  return {
    mode: provider.mode,
    label: provider.label,
    model: provider.model ?? null,
    generative: Boolean(provider.generative),
    configured: provider.isConfigured(),
  };
}

// Attached to each tutor message so the UI can say exactly who wrote it.
export function describeSource(provider) {
  return {
    mode: provider.mode,
    label: provider.label,
    model: provider.model ?? null,
    generative: Boolean(provider.generative),
  };
}
