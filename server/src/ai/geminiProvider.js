// GeminiTutorProvider: the real generative provider, using the official
// @google/genai SDK through its current interface, ai.interactions.create().
//
// Design notes (verified against @google/genai 3.7.0):
//   - Structured output: response_format { type: 'text', mime_type: 'application/json', schema }.
//   - store: false, so learner content is not retained server-side by the API.
//   - SDK retries are DISABLED ({ strategy: 'none' }). By default the SDK retries
//     up to 4 times, including on 429, which would hammer a free-tier quota and
//     stack on top of our own bounded retry. The engine is the only retry layer.
//   - The API key is read from server config only and is never logged or returned.

import { GoogleGenAI } from '@google/genai';
import { ASSESSMENT_SYSTEM_INSTRUCTION, SUMMARY_SYSTEM_INSTRUCTION } from '../prompts/systemPrompts.js';
import { buildAssessmentInput, buildSummaryInput } from '../prompts/turnPrompts.js';
import { assessmentJsonSchema, summaryJsonSchema } from '../schemas/geminiJsonSchema.js';
import {
  AiAuthError,
  AiNotConfiguredError,
  AiProviderError,
  AiQuotaError,
  AiRequestRejectedError,
  AiResponseInvalidError,
  AiUnavailableError,
} from './errors.js';

const NETWORK_ERROR_NAMES = /timeout|connection|abort|network|fetch/i;
const NETWORK_ERROR_CODES = new Set([
  'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'EAI_AGAIN', 'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_SOCKET', 'ABORT_ERR',
]);
const BAD_KEY_PATTERN = /api[_ ]key (?:not valid|expired|invalid)|API_KEY_INVALID|permission[_ ]denied|unauthenticated/i;

// Turns whatever the SDK threw into one of our safe, classified errors. The SDK
// error is kept only as `cause` (server logs); its text is never sent to clients.
export function mapGeminiError(error) {
  if (error instanceof AiProviderError) return error;

  const status = Number(error?.status ?? error?.statusCode) || undefined;
  const label = `${error?.name ?? ''} ${error?.constructor?.name ?? ''}`;
  const detail = `${error?.message ?? ''} ${typeof error?.body === 'string' ? error.body : ''}`;
  const retryAfter = Number(error?.headers?.get?.('retry-after'));
  const options = {
    cause: error,
    reason: status ? `http_${status}` : label.trim() || 'unknown_error',
    ...(Number.isFinite(retryAfter) && retryAfter > 0 ? { retryAfterSeconds: retryAfter } : {}),
  };

  if (status === 401 || status === 403 || (status === 400 && BAD_KEY_PATTERN.test(detail))) {
    return new AiAuthError(undefined, options);
  }
  if (status === 429) return new AiQuotaError(undefined, options);
  if (status === 400 || status === 404 || status === 422) return new AiRequestRejectedError(undefined, options);
  if (status === 408 || status === 409 || (status && status >= 500)) return new AiUnavailableError(undefined, options);

  const causeCode = error?.cause?.code ?? error?.code;
  if (NETWORK_ERROR_NAMES.test(label) || NETWORK_ERROR_CODES.has(causeCode) || /fetch failed/i.test(detail)) {
    return new AiUnavailableError(undefined, options);
  }
  // Unknown failure inside the AI layer: report it as unavailable, but keep the
  // cause and a distinct reason so it is visible in server logs.
  return new AiUnavailableError(undefined, { ...options, reason: `unclassified:${label.trim() || 'error'}` });
}

// Models occasionally wrap JSON in a code fence even in JSON mode.
function parseJsonText(text) {
  const trimmed = text.trim();
  const unfenced = trimmed.startsWith('```')
    ? trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    : trimmed;
  try {
    return JSON.parse(unfenced);
  } catch (cause) {
    throw new AiResponseInvalidError(undefined, { cause, reason: 'json_parse' });
  }
}

export class GeminiTutorProvider {
  #client;
  #settings;

  /**
   * @param {object} options
   * @param {string} [options.apiKey]       missing key => isConfigured() is false and calls throw AiNotConfiguredError
   * @param {string} options.model
   * @param {string} [options.thinkingLevel] 'default' omits the parameter
   * @param {number} [options.timeoutMs]
   * @param {number} [options.maxOutputTokens]
   * @param {object} [options.client]       injected SDK-shaped client (tests use a fake; no network)
   */
  constructor({ apiKey, model, thinkingLevel = 'low', timeoutMs = 30000, maxOutputTokens = 4096, client } = {}) {
    this.mode = 'gemini';
    this.model = model;
    this.label = `Gemini (${model})`;
    this.generative = true;
    this.#settings = { thinkingLevel, timeoutMs, maxOutputTokens };
    // Never fall back to an implicit environment key: no explicit key, no client.
    this.#client = client ?? (apiKey ? new GoogleGenAI({ apiKey }) : null);
  }

  isConfigured() {
    return this.#client !== null;
  }

  generateAssessment(request) {
    return this.#generateJson({
      systemInstruction: ASSESSMENT_SYSTEM_INSTRUCTION,
      input: buildAssessmentInput(request),
      jsonSchema: assessmentJsonSchema,
    });
  }

  generateSummary(request) {
    return this.#generateJson({
      systemInstruction: SUMMARY_SYSTEM_INSTRUCTION,
      input: buildSummaryInput(request),
      jsonSchema: summaryJsonSchema,
    });
  }

  async #generateJson({ systemInstruction, input, jsonSchema }) {
    if (!this.#client) throw new AiNotConfiguredError();

    const { thinkingLevel, timeoutMs, maxOutputTokens } = this.#settings;
    const generationConfig = { max_output_tokens: maxOutputTokens };
    if (thinkingLevel !== 'default') generationConfig.thinking_level = thinkingLevel;

    let interaction;
    try {
      interaction = await this.#client.interactions.create(
        {
          model: this.model,
          system_instruction: systemInstruction,
          input,
          store: false,
          response_format: { type: 'text', mime_type: 'application/json', schema: jsonSchema },
          generation_config: generationConfig,
        },
        { timeout_ms: timeoutMs, retries: { strategy: 'none' } },
      );
    } catch (error) {
      throw mapGeminiError(error);
    }

    if (interaction?.status && interaction.status !== 'completed') {
      throw new AiResponseInvalidError(undefined, { reason: `status_${interaction.status}` });
    }
    const text = interaction?.output_text;
    if (typeof text !== 'string' || text.trim() === '') {
      throw new AiResponseInvalidError(undefined, { reason: 'empty_output' });
    }
    return parseJsonText(text);
  }
}
