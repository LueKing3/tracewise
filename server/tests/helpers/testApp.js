// Starts the real Express app on an ephemeral port with injected dependencies, so
// tests exercise the actual routes and state machine without any real AI call.

import { once } from 'node:events';
import { EmergencyFallbackProvider } from '../../src/ai/fallbackProvider.js';
import { MockTutorProvider } from '../../src/ai/mockProvider.js';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/index.js';

export function createFakeClock(start = Date.UTC(2026, 11, 5, 10, 0, 0)) {
  let current = start;
  return {
    now: () => current,
    advance(ms) {
      current += ms;
    },
  };
}

// Rate limits are set high so only the rate-limit test ever hits them.
export function testEnv(overrides = {}) {
  return {
    NODE_ENV: 'test',
    AI_PROVIDER: 'mock',
    ALLOW_MOCK_AI: 'true',
    CLIENT_ORIGIN: 'http://localhost:5173',
    RATE_LIMIT_MAX_REQUESTS: '100000',
    RATE_LIMIT_MAX_TURNS: '100000',
    RATE_LIMIT_MAX_RUN_CREATIONS: '100000',
    ...overrides,
  };
}

/**
 * Runs `fn(ctx)` against a fresh app and always shuts the server down afterwards.
 * @param {object} options
 * @param {object} [options.env]       overrides merged into the test environment
 * @param {object} [options.provider]  defaults to MockTutorProvider
 * @param {boolean} [options.fallback] attach the labelled emergency fallback provider
 * @param {object} [options.logger]
 */
export async function withApp(options, fn) {
  const { env = {}, provider = new MockTutorProvider(), fallback = false, logger } = options ?? {};
  const clock = createFakeClock();
  const config = loadConfig(testEnv(env));
  const app = createApp({
    config,
    provider,
    fallbackProvider: fallback ? new EmergencyFallbackProvider() : null,
    logger,
    sleep: async () => {}, // retries must not slow the tests down
    now: clock.now,
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, body, headers = {}) {
    const hasBody = body !== undefined;
    const response = await fetch(baseUrl + path, {
      method,
      headers: { ...(hasBody ? { 'content-type': 'application/json' } : {}), ...headers },
      body: hasBody ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, headers: response.headers, json, text };
  }

  const api = {
    raw: call,
    health: () => call('GET', '/api/health'),
    createRun: () => call('POST', '/api/runs'),
    getRun: (id) => call('GET', `/api/runs/${id}`),
    turn: (id, message) => call('POST', `/api/runs/${id}/turn`, { message }),
    showSolution: (id) => call('POST', `/api/runs/${id}/turn`, { action: 'show_solution' }),
    reset: (id) => call('POST', `/api/runs/${id}/reset`),
  };

  const ctx = { api, baseUrl, config, clock, provider, store: app.locals.sessionStore };
  try {
    return await fn(ctx);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
}

// Creates a run and returns its id (failing loudly if creation did not work).
export async function newRunId(ctx) {
  const response = await ctx.api.createRun();
  if (response.status !== 201) throw new Error(`Run creation failed: ${response.status} ${response.text}`);
  return response.json.run.runId;
}
