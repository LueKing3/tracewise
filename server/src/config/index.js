// Centralised, validated configuration. loadConfig() is a pure function of the
// environment object it receives, so tests never depend on a developer's .env.

import { z } from 'zod';

export class ConfigError extends Error {
  constructor(message, issues = []) {
    super(message);
    this.name = 'ConfigError';
    this.issues = issues;
  }
}

// Model names change; this is only the default. Override with GEMINI_MODEL.
// Chosen by measurement against the live API (same grading request, free tier):
// gemini-3.5-flash-lite ~4.4 s vs gemini-4-hydrogen ~28.7 s, both graded correctly.
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const booleanFromEnv = z.preprocess((value) => {
  if (typeof value !== 'string') return value;
  const normalised = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalised)) return true;
  if (['false', '0', 'no', 'off'].includes(normalised)) return false;
  return value;
}, z.boolean('must be true or false'));

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // 5001, not 5000: macOS reserves 5000 for AirPlay Receiver. Render injects its own PORT.
  PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  TRUST_PROXY: z.string().optional(),

  AI_PROVIDER: z.enum(['gemini', 'mock']).default('gemini'),
  ALLOW_MOCK_AI: booleanFromEnv.default(false),
  ENABLE_EMERGENCY_FALLBACK: booleanFromEnv.default(false),
  // Dev convenience for UI work: makes the MOCK provider respond slowly. Ignored by Gemini.
  MOCK_AI_LATENCY_MS: z.coerce.number().int().min(0).max(10000).default(0),

  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._\-/]*$/, 'contains unexpected characters')
    .default(DEFAULT_GEMINI_MODEL),
  GEMINI_THINKING_LEVEL: z.enum(['default', 'minimal', 'low', 'medium', 'high']).default('low'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  GEMINI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(512).max(65536).default(4096),

  SESSION_TTL_MINUTES: z.coerce.number().positive().max(1440).default(60),
  MAX_ACTIVE_RUNS: z.coerce.number().int().min(1).max(100000).default(5000),

  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(1).max(3600).default(60),
  RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(100000).default(120),
  RATE_LIMIT_MAX_TURNS: z.coerce.number().int().min(1).max(100000).default(30),
  RATE_LIMIT_MAX_RUN_CREATIONS: z.coerce.number().int().min(1).max(100000).default(30),
});

// Only known keys are read, and blank values (e.g. "GEMINI_MODEL=") count as unset.
function pickEnv(env) {
  const picked = {};
  for (const key of Object.keys(envSchema.shape)) {
    const value = env[key];
    if (typeof value === 'string' && value.trim() !== '') picked[key] = value.trim();
  }
  return picked;
}

function parseClientOrigins(raw) {
  const origins = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      let url;
      try {
        url = new URL(entry);
      } catch {
        throw new ConfigError(`CLIENT_ORIGIN contains an invalid origin: "${entry}"`);
      }
      if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new ConfigError(`CLIENT_ORIGIN must use http or https: "${entry}"`);
      }
      return url.origin;
    });
  if (origins.length === 0) throw new ConfigError('CLIENT_ORIGIN must list at least one origin.');
  return [...new Set(origins)];
}

function parseTrustProxy(raw, isProduction) {
  if (raw === undefined) return isProduction ? 1 : false;
  const value = raw.toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  throw new ConfigError('TRUST_PROXY must be true, false or a number of proxy hops.');
}

/**
 * @param {Record<string, string | undefined>} env
 */
export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse(pickEnv(env));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`);
    throw new ConfigError(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`, issues);
  }
  const values = parsed.data;
  const isProduction = values.NODE_ENV === 'production';

  // Mock mode is opt-in and never allowed in production.
  if (values.AI_PROVIDER === 'mock') {
    if (isProduction) {
      throw new ConfigError('AI_PROVIDER=mock is not permitted when NODE_ENV=production. Use AI_PROVIDER=gemini.');
    }
    if (!values.ALLOW_MOCK_AI) {
      throw new ConfigError('AI_PROVIDER=mock requires the explicit opt-in ALLOW_MOCK_AI=true.');
    }
  }

  // The key is held in a NON-enumerable property so that JSON.stringify(config),
  // console.log(config) and spreads can never leak it by accident.
  const gemini = { model: values.GEMINI_MODEL };
  Object.defineProperty(gemini, 'apiKey', { value: values.GEMINI_API_KEY, enumerable: false });
  gemini.thinkingLevel = values.GEMINI_THINKING_LEVEL;
  gemini.timeoutMs = values.GEMINI_TIMEOUT_MS;
  gemini.maxOutputTokens = values.GEMINI_MAX_OUTPUT_TOKENS;

  return Object.freeze({
    nodeEnv: values.NODE_ENV,
    isProduction,
    port: values.PORT,
    clientOrigins: Object.freeze(parseClientOrigins(values.CLIENT_ORIGIN)),
    trustProxy: parseTrustProxy(values.TRUST_PROXY, isProduction),
    ai: Object.freeze({
      provider: values.AI_PROVIDER,
      allowMock: values.ALLOW_MOCK_AI,
      emergencyFallback: values.ENABLE_EMERGENCY_FALLBACK,
      mockLatencyMs: values.MOCK_AI_LATENCY_MS,
      gemini: Object.freeze(gemini),
    }),
    sessions: Object.freeze({
      ttlMs: Math.round(values.SESSION_TTL_MINUTES * 60 * 1000),
      maxActive: values.MAX_ACTIVE_RUNS,
      sweepIntervalMs: 60 * 1000,
    }),
    rateLimit: Object.freeze({
      windowMs: values.RATE_LIMIT_WINDOW_SECONDS * 1000,
      maxRequests: values.RATE_LIMIT_MAX_REQUESTS,
      maxTurns: values.RATE_LIMIT_MAX_TURNS,
      maxRunCreations: values.RATE_LIMIT_MAX_RUN_CREATIONS,
    }),
  });
}

// Safe-to-log summary. Never includes the key itself.
export function describeConfig(config) {
  return {
    nodeEnv: config.nodeEnv,
    port: config.port,
    clientOrigins: config.clientOrigins,
    aiProvider: config.ai.provider,
    geminiModel: config.ai.gemini.model,
    geminiApiKey: config.ai.gemini.apiKey ? 'configured' : 'MISSING',
    emergencyFallback: config.ai.emergencyFallback,
    sessionTtlMinutes: config.sessions.ttlMs / 60000,
  };
}
