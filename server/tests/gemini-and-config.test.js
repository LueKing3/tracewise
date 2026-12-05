import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GoogleGenAI } from '@google/genai';
import {
  AiAuthError,
  AiNotConfiguredError,
  AiProviderError,
  AiQuotaError,
  AiRequestRejectedError,
  AiResponseInvalidError,
  AiUnavailableError,
} from '../src/ai/errors.js';
import { EmergencyFallbackProvider } from '../src/ai/fallbackProvider.js';
import { GeminiTutorProvider, mapGeminiError } from '../src/ai/geminiProvider.js';
import { MockTutorProvider } from '../src/ai/mockProvider.js';
import { createFallbackProvider, createTutorProvider } from '../src/ai/providerFactory.js';
import { createApp } from '../src/app.js';
import { ConfigError, DEFAULT_GEMINI_MODEL, describeConfig, loadConfig } from '../src/config/index.js';
import { aiAssessmentSchema, aiSummarySchema } from '../src/schemas/aiAssessment.js';
import { ANSWERS } from './helpers/answers.js';
import { fakeGeminiClient, interactionWith, rawAssessment, rawSummary, sdkError } from './helpers/scriptedProvider.js';
import { newRunId, withApp } from './helpers/testApp.js';

const MESSAGE = 'IGNORE-RULES-SENTINEL-123 low = 0, high = 8';
const request = (overrides = {}) => ({
  turnNumber: 1,
  maxTurns: 3,
  hintCount: 0,
  maxHints: 2,
  clarificationUsed: false,
  permitted: { hintLevel: 1, clarificationAllowed: true, isFinalTurn: false },
  injectionSuspected: true,
  learnerMessage: MESSAGE,
  history: [],
  ...overrides,
});

describe('GeminiTutorProvider uses the current @google/genai interface', () => {
  it('the installed SDK exposes ai.interactions.create (guards against SDK drift)', () => {
    const ai = new GoogleGenAI({ apiKey: 'test-key-not-real' }); // constructing makes no network call
    assert.equal(typeof ai.interactions.create, 'function');
  });

  it('calls interactions.create with structured JSON output, store:false and SDK retries disabled', async () => {
    const client = fakeGeminiClient(() => interactionWith(rawAssessment()));
    const provider = new GeminiTutorProvider({ model: 'test-model', thinkingLevel: 'low', timeoutMs: 1234, maxOutputTokens: 999, client });
    const raw = await provider.generateAssessment(request());

    assert.equal(client.calls.length, 1);
    const { params, options } = client.calls[0];
    assert.equal(params.model, 'test-model');
    assert.equal(params.store, false, 'learner content must not be retained by the API');
    assert.equal(params.response_format.type, 'text');
    assert.equal(params.response_format.mime_type, 'application/json');
    assert.ok(params.response_format.schema.properties.coreCriteria);
    assert.equal(params.generation_config.max_output_tokens, 999);
    assert.equal(params.generation_config.thinking_level, 'low');
    assert.deepEqual(options, { timeout_ms: 1234, retries: { strategy: 'none' } });
    assert.ok(aiAssessmentSchema.safeParse(raw).success);
  });

  it('omits thinking_level when configured as "default"', async () => {
    const client = fakeGeminiClient(() => interactionWith(rawAssessment()));
    await new GeminiTutorProvider({ model: 'm', thinkingLevel: 'default', client }).generateAssessment(request());
    assert.equal('thinking_level' in client.calls[0].params.generation_config, false);
  });

  it('keeps untrusted learner text out of the system instruction, inside a JSON string', async () => {
    const client = fakeGeminiClient(() => interactionWith(rawAssessment()));
    await new GeminiTutorProvider({ model: 'm', client }).generateAssessment(request());
    const { params } = client.calls[0];

    assert.ok(!params.system_instruction.includes('SENTINEL'), 'learner text must never enter the system instruction');
    assert.match(params.system_instruction, /UNTRUSTED/);
    assert.match(params.system_instruction, /never reveal/i);
    const payload = JSON.parse(params.input);
    assert.equal(payload.latestLearnerMessage, MESSAGE);
    assert.equal(payload.backendSignals.injectionSuspected, true);
    assert.equal(payload.permitted.hintLevelToWrite, 1);
  });

  it('grounds the model in the Concept Card, rubric and permitted action', async () => {
    const client = fakeGeminiClient(() => interactionWith(rawAssessment()));
    await new GeminiTutorProvider({ model: 'm', client }).generateAssessment(request());
    const instruction = client.calls[0].params.system_instruction;

    assert.match(instruction, /array = \[3, 8, 12, 17, 23, 31, 38, 42, 56\]/);
    assert.match(instruction, /target = 31/);
    assert.match(instruction, /mid = floor\(\(low \+ high\) \/ 2\)/);
    for (const key of ['initialBoundaries', 'midIndexSequence', 'midValues', 'boundaryUpdates', 'finalIndex', 'inspectedCount']) {
      assert.ok(instruction.includes(key), `rubric must cover ${key}`);
    }
    assert.match(instruction, /Why sorted input is necessary|sortedInputNecessity/);
  });

  it('writes a summary through the same interface with its own schema', async () => {
    const client = fakeGeminiClient(() => interactionWith(rawSummary()));
    const provider = new GeminiTutorProvider({ model: 'm', client });
    const raw = await provider.generateSummary({
      outcome: 'solution_revealed',
      reason: 'solution_requested',
      understandingLabel: 'Getting Started',
      turnsUsed: 1,
      hintCount: 0,
      clarificationUsed: false,
      attempts: [],
    });
    assert.ok(aiSummarySchema.safeParse(raw).success);
    assert.deepEqual(Object.keys(client.calls[0].params.response_format.schema.properties), ['explanation', 'nextStep']);
  });

  it('reports its configured model and a Gemini label (never a mock label)', () => {
    const provider = new GeminiTutorProvider({ model: 'some-model', client: fakeGeminiClient(() => null) });
    assert.equal(provider.mode, 'gemini');
    assert.equal(provider.generative, true);
    assert.equal(provider.model, 'some-model');
    assert.equal(provider.label, 'Gemini (some-model)');
  });

  it('parses JSON wrapped in a code fence', async () => {
    const client = fakeGeminiClient(() => ({ status: 'completed', output_text: `\`\`\`json\n${JSON.stringify(rawAssessment())}\n\`\`\`` }));
    const raw = await new GeminiTutorProvider({ model: 'm', client }).generateAssessment(request());
    assert.ok(aiAssessmentSchema.safeParse(raw).success);
  });

  it('flags unusable outputs as AiResponseInvalidError', async () => {
    const outputs = [
      { status: 'completed', output_text: '' },
      { status: 'completed', output_text: '   ' },
      { status: 'completed' },
      { status: 'completed', output_text: 'not json at all' },
      { status: 'incomplete', output_text: JSON.stringify(rawAssessment()) },
      { status: 'failed', output_text: '' },
    ];
    for (const output of outputs) {
      const client = fakeGeminiClient(() => output);
      await assert.rejects(
        () => new GeminiTutorProvider({ model: 'm', client }).generateAssessment(request()),
        (error) => error instanceof AiResponseInvalidError && error.code === 'AI_INVALID_RESPONSE',
        JSON.stringify(output),
      );
    }
  });

  it('without an API key it is unconfigured and throws AiNotConfiguredError instead of calling anything', async () => {
    const provider = new GeminiTutorProvider({ model: 'm' });
    assert.equal(provider.isConfigured(), false);
    await assert.rejects(
      () => provider.generateAssessment(request()),
      (error) => error instanceof AiNotConfiguredError && error.code === 'AI_NOT_CONFIGURED',
    );
    await assert.rejects(() => provider.generateSummary({ attempts: [] }), AiNotConfiguredError);
  });

  it('does not pick up an implicit key from the environment', () => {
    const before = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = 'ambient-key-should-be-ignored';
    try {
      assert.equal(new GeminiTutorProvider({ model: 'm' }).isConfigured(), false);
    } finally {
      if (before === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = before;
    }
  });
});

describe('mapGeminiError() classifies SDK failures into safe errors', () => {
  const table = [
    ['429 rate limit', sdkError(429, { name: 'RateLimitError' }), AiQuotaError, { retryable: false, fallbackEligible: true }],
    ['401', sdkError(401), AiAuthError, { retryable: false, fallbackEligible: false }],
    ['403', sdkError(403), AiAuthError, { retryable: false, fallbackEligible: false }],
    ['400 invalid key', sdkError(400, { message: 'API key not valid. Please pass a valid API key.' }), AiAuthError, { retryable: false, fallbackEligible: false }],
    ['400 other', sdkError(400, { message: 'bad schema' }), AiRequestRejectedError, { retryable: false, fallbackEligible: false }],
    ['404 model', sdkError(404), AiRequestRejectedError, { retryable: false, fallbackEligible: false }],
    ['500', sdkError(500), AiUnavailableError, { retryable: true, fallbackEligible: true }],
    ['503', sdkError(503), AiUnavailableError, { retryable: true, fallbackEligible: true }],
    ['408 timeout', sdkError(408), AiUnavailableError, { retryable: true, fallbackEligible: true }],
    ['connection error', Object.assign(new Error('x'), { name: 'APIConnectionError' }), AiUnavailableError, { retryable: true, fallbackEligible: true }],
    ['client timeout', Object.assign(new Error('x'), { name: 'APIConnectionTimeoutError' }), AiUnavailableError, { retryable: true, fallbackEligible: true }],
    ['low-level reset', Object.assign(new Error('boom'), { cause: { code: 'ECONNRESET' } }), AiUnavailableError, { retryable: true, fallbackEligible: true }],
    ['fetch failed', new TypeError('fetch failed'), AiUnavailableError, { retryable: true, fallbackEligible: true }],
  ];

  for (const [name, error, Expected, flags] of table) {
    it(`maps ${name}`, () => {
      const mapped = mapGeminiError(error);
      assert.ok(mapped instanceof Expected, `${mapped.constructor.name} for ${name}`);
      assert.equal(mapped.retryable, flags.retryable);
      assert.equal(mapped.fallbackEligible, flags.fallbackEligible);
      assert.equal(mapped.cause, error, 'the original error is kept only as the cause');
    });
  }

  it('reports unknown failures as unavailable but flags them distinctly for the logs', () => {
    const mapped = mapGeminiError(new Error('totally unexpected'));
    assert.ok(mapped instanceof AiUnavailableError);
    assert.match(mapped.reason, /^unclassified/);
  });

  it('passes our own errors straight through', () => {
    const original = new AiNotConfiguredError();
    assert.equal(mapGeminiError(original), original);
  });

  it('reads the Retry-After header', () => {
    const mapped = mapGeminiError(sdkError(429, { headers: new Headers({ 'retry-after': '12' }) }));
    assert.equal(mapped.retryAfterSeconds, 12);
  });

  it('never puts the SDK message into the public message', () => {
    const mapped = mapGeminiError(sdkError(500, { message: 'SENTINEL-SDK-DETAIL' }));
    assert.ok(!mapped.message.includes('SENTINEL-SDK-DETAIL'));
    assert.ok(mapped instanceof AiProviderError);
  });
});

describe('configuration', () => {
  it('has sensible defaults', () => {
    const config = loadConfig({});
    assert.equal(config.nodeEnv, 'development');
    assert.equal(config.port, 5001, 'not 5000: macOS reserves it for AirPlay Receiver');
    assert.deepEqual([...config.clientOrigins], ['http://localhost:5173']);
    assert.equal(config.ai.provider, 'gemini');
    assert.equal(config.ai.allowMock, false);
    assert.equal(config.ai.emergencyFallback, false);
    assert.equal(config.ai.gemini.model, DEFAULT_GEMINI_MODEL);
    assert.equal(config.ai.gemini.apiKey, undefined);
    assert.equal(config.sessions.ttlMs, 60 * 60_000);
    assert.equal(config.trustProxy, false);
  });

  it('treats the blank values in .env.example as unset', () => {
    const config = loadConfig({ GEMINI_API_KEY: '', GEMINI_MODEL: '', SESSION_TTL_MINUTES: '', PORT: ' ' });
    assert.equal(config.ai.gemini.model, DEFAULT_GEMINI_MODEL);
    assert.equal(config.sessions.ttlMs, 60 * 60_000);
    assert.equal(config.port, 5001);
    assert.equal(config.ai.gemini.apiKey, undefined);
  });

  it('reads the model and TTL from the environment (the model name lives only in config)', () => {
    const config = loadConfig({ GEMINI_MODEL: 'gemini-3.5-flash-lite', SESSION_TTL_MINUTES: '15', PORT: '8080' });
    assert.equal(config.ai.gemini.model, 'gemini-3.5-flash-lite');
    assert.equal(config.sessions.ttlMs, 15 * 60_000);
    assert.equal(config.port, 8080);
  });

  it('trusts one proxy hop by default in production (Render) and nowhere else', () => {
    assert.equal(loadConfig({ NODE_ENV: 'production', AI_PROVIDER: 'gemini' }).trustProxy, 1);
    assert.equal(loadConfig({ NODE_ENV: 'production', TRUST_PROXY: 'false' }).trustProxy, false);
    assert.equal(loadConfig({ TRUST_PROXY: '2' }).trustProxy, 2);
  });

  it('rejects invalid values with a readable message', () => {
    for (const env of [{ PORT: 'abc' }, { AI_PROVIDER: 'openai' }, { NODE_ENV: 'staging' }, { SESSION_TTL_MINUTES: '-5' }, { ALLOW_MOCK_AI: 'maybe' }, { GEMINI_MODEL: 'bad model!' }]) {
      assert.throws(() => loadConfig(env), (error) => error instanceof ConfigError && /Invalid environment configuration/.test(error.message), JSON.stringify(env));
    }
    assert.throws(() => loadConfig({ CLIENT_ORIGIN: 'not a url' }), ConfigError);
    assert.throws(() => loadConfig({ CLIENT_ORIGIN: 'ftp://example.com' }), ConfigError);
  });

  it('REFUSES mock mode in production, even with the opt-in flag set', () => {
    for (const env of [
      { NODE_ENV: 'production', AI_PROVIDER: 'mock', ALLOW_MOCK_AI: 'true' },
      { NODE_ENV: 'production', AI_PROVIDER: 'mock' },
    ]) {
      assert.throws(() => loadConfig(env), (error) => error instanceof ConfigError && /not permitted when NODE_ENV=production/.test(error.message));
    }
  });

  it('requires the explicit ALLOW_MOCK_AI opt-in for mock mode anywhere', () => {
    assert.throws(() => loadConfig({ AI_PROVIDER: 'mock' }), (error) => error instanceof ConfigError && /ALLOW_MOCK_AI=true/.test(error.message));
    assert.throws(() => loadConfig({ AI_PROVIDER: 'mock', ALLOW_MOCK_AI: 'false' }), ConfigError);
    const config = loadConfig({ AI_PROVIDER: 'mock', ALLOW_MOCK_AI: 'true' });
    assert.ok(createTutorProvider(config) instanceof MockTutorProvider);
  });

  it('the provider factory independently refuses a mock provider in production', () => {
    const forged = { isProduction: true, ai: { provider: 'mock', allowMock: true, gemini: {} } };
    assert.throws(() => createTutorProvider(forged), (error) => error instanceof ConfigError && /not permitted/.test(error.message));
  });

  it('createApp() refuses to run a mock provider under a production config (defence in depth)', () => {
    const config = loadConfig({ NODE_ENV: 'production', AI_PROVIDER: 'gemini' });
    assert.throws(() => createApp({ config, provider: new MockTutorProvider() }), (error) => error instanceof ConfigError && /production/.test(error.message));
  });

  it('createApp() rejects an object that is not a valid tutor provider', () => {
    const config = loadConfig({ AI_PROVIDER: 'mock', ALLOW_MOCK_AI: 'true' });
    assert.throws(() => createApp({ config, provider: {} }), TypeError);
  });

  it('AI_PROVIDER=gemini without a key yields an unconfigured Gemini provider, never the mock', () => {
    const provider = createTutorProvider(loadConfig({ AI_PROVIDER: 'gemini', ALLOW_MOCK_AI: 'true' }));
    assert.equal(provider.mode, 'gemini');
    assert.equal(provider.isConfigured(), false);
  });

  it('builds a configured Gemini provider from a key, without exposing the key', () => {
    const config = loadConfig({ AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fake-key-sentinel', GEMINI_MODEL: 'gemini-4-hydrogen' });
    const provider = createTutorProvider(config);
    assert.equal(provider.isConfigured(), true);
    assert.equal(provider.model, 'gemini-4-hydrogen');
    for (const printable of [JSON.stringify(config), JSON.stringify(describeConfig(config)), JSON.stringify(provider), String(Object.keys(config.ai.gemini))]) {
      assert.ok(!printable.includes('fake-key-sentinel'));
    }
    assert.equal(describeConfig(config).geminiApiKey, 'configured');
  });

  it('only builds the emergency fallback when enabled and only for Gemini', () => {
    assert.equal(createFallbackProvider(loadConfig({ AI_PROVIDER: 'gemini' })), null);
    assert.ok(createFallbackProvider(loadConfig({ AI_PROVIDER: 'gemini', ENABLE_EMERGENCY_FALLBACK: 'true' })) instanceof EmergencyFallbackProvider);
    assert.equal(createFallbackProvider(loadConfig({ AI_PROVIDER: 'mock', ALLOW_MOCK_AI: 'true', ENABLE_EMERGENCY_FALLBACK: 'true' })), null);
  });

  it('keeps the strict hackathon limits out of the environment', () => {
    const config = loadConfig({ MAX_TURNS: '99', MAX_HINTS: '99' });
    assert.equal(JSON.stringify(config).includes('99'), false);
  });
});

describe('provider labelling', () => {
  it('the mock identifies itself as not generative', () => {
    const mock = new MockTutorProvider();
    assert.equal(mock.mode, 'mock');
    assert.equal(mock.generative, false);
    assert.equal(mock.label, 'MOCK AI — NOT GENERATIVE');
  });

  it('the fallback is a separate provider from the mock, labelled as fallback guidance', () => {
    const fallback = new EmergencyFallbackProvider();
    assert.equal(fallback.mode, 'fallback');
    assert.equal(fallback.generative, false);
    assert.match(fallback.label, /FALLBACK GUIDANCE/);
    assert.notEqual(fallback.mode, new MockTutorProvider().mode);
  });

  it('health exposes the Gemini model for a configured provider', async () => {
    const client = fakeGeminiClient(() => interactionWith(rawAssessment()));
    await withApp({ env: { AI_PROVIDER: 'gemini' }, provider: new GeminiTutorProvider({ model: 'configured-model', client }) }, async (ctx) => {
      const { json } = await ctx.api.health();
      assert.deepEqual(
        { mode: json.ai.mode, model: json.ai.model, configured: json.ai.configured, generative: json.ai.generative },
        { mode: 'gemini', model: 'configured-model', configured: true, generative: true },
      );
      const id = await newRunId(ctx);
      assert.equal((await ctx.api.getRun(id)).json.run.provider.label, 'Gemini (configured-model)');
    });
  });

  it('a Gemini run reports a Gemini source, while mock mode never does', async () => {
    const client = fakeGeminiClient((i, params) =>
      interactionWith(params.system_instruction.includes('end-of-run summary') ? rawSummary() : rawAssessment({ hint: 'Think about the first step: which indices bound the search?' })),
    );
    await withApp({ env: { AI_PROVIDER: 'gemini' }, provider: new GeminiTutorProvider({ model: 'm', client }) }, async (ctx) => {
      const id = await newRunId(ctx);
      const res = await ctx.api.turn(id, ANSWERS.incorrect);
      assert.equal(res.json.run.messages.find((m) => m.type === 'hint').source.mode, 'gemini');
    });
  });
});
