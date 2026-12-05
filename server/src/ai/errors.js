// Errors raised by tutor providers. `message` is ALWAYS safe to show to a client;
// raw SDK errors are kept only in `cause` (for server logs) and `reason`.

export class AiProviderError extends Error {
  constructor(message, options = {}) {
    super(message, { cause: options.cause });
    this.name = new.target.name;
    this.code = options.code ?? 'AI_ERROR';
    this.httpStatus = options.httpStatus ?? 502;
    // retryable: one bounded retry may help (transient or malformed output).
    this.retryable = options.retryable ?? false;
    // fallbackEligible: a genuine temporary AI failure, so the optional labelled
    // emergency fallback may take over. Never true for configuration problems.
    this.fallbackEligible = options.fallbackEligible ?? false;
    this.retryAfterSeconds = options.retryAfterSeconds;
    this.reason = options.reason; // short internal diagnostic for logs only
  }
}

export class AiNotConfiguredError extends AiProviderError {
  constructor(
    message = 'The AI tutor is not configured on the server. The server needs a valid GEMINI_API_KEY (see README).',
    options = {},
  ) {
    super(message, { ...options, code: 'AI_NOT_CONFIGURED', httpStatus: 503 });
  }
}

export class AiAuthError extends AiProviderError {
  constructor(
    message = 'The AI provider rejected the server\'s credentials. Check that GEMINI_API_KEY is valid and has access to the configured model.',
    options = {},
  ) {
    super(message, { ...options, code: 'AI_AUTH_FAILED', httpStatus: 502 });
  }
}

export class AiRequestRejectedError extends AiProviderError {
  constructor(
    message = 'The AI provider rejected the request. Check that GEMINI_MODEL is a model your key can use (see README).',
    options = {},
  ) {
    super(message, { ...options, code: 'AI_REQUEST_REJECTED', httpStatus: 502 });
  }
}

export class AiQuotaError extends AiProviderError {
  constructor(
    message = 'The AI service is rate-limited or out of quota right now. Please wait a minute and try again. Your turn was not used.',
    options = {},
  ) {
    super(message, { ...options, code: 'AI_QUOTA_EXCEEDED', httpStatus: 503, fallbackEligible: true });
  }
}

export class AiUnavailableError extends AiProviderError {
  constructor(
    message = 'The AI service is temporarily unavailable. Please try again shortly. Your turn was not used.',
    options = {},
  ) {
    super(message, { ...options, code: 'AI_UNAVAILABLE', httpStatus: 503, retryable: true, fallbackEligible: true });
  }
}

export class AiResponseInvalidError extends AiProviderError {
  constructor(
    message = 'The AI returned an unusable response. Please try again. Your turn was not used.',
    options = {},
  ) {
    super(message, { ...options, code: 'AI_INVALID_RESPONSE', httpStatus: 502, retryable: true, fallbackEligible: true });
  }
}
