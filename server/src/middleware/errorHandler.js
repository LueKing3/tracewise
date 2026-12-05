// Central error handling. Clients only ever receive
//   { error: { code, message, details? } }
// with a safe message: never a stack trace, never an environment value, never a
// raw SDK/provider error string.

import { ZodError } from 'zod';
import { AiProviderError } from '../ai/errors.js';
import { AppError } from '../errors.js';

export function notFoundHandler(req, res, next) {
  next(new AppError(404, 'NOT_FOUND', 'That route does not exist.'));
}

// For configuration-type AI failures (bad model, bad thinking level, rejected key),
// Google's own message is the fastest way to fix the setup. It is written to the
// SERVER LOG only (never returned to clients), truncated, and anything that looks
// like a token or key is redacted.
function safeUpstreamMessage(cause) {
  return String(cause?.message ?? '')
    .replace(/[A-Za-z0-9_.\-]{30,}/g, '[redacted]')
    .slice(0, 300);
}

const CONFIG_LIKE_AI_ERRORS = new Set(['AI_REQUEST_REJECTED', 'AI_AUTH_FAILED']);

function describeIssues(error) {
  return error.issues.slice(0, 5).map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
}

// Maps any thrown value to { status, body, level, log }.
export function toErrorResponse(error) {
  if (error instanceof AppError) {
    return {
      status: error.status,
      level: error.status >= 500 ? 'error' : 'info',
      body: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
      log: { code: error.code },
    };
  }

  if (error instanceof AiProviderError) {
    return {
      status: error.httpStatus,
      level: 'warn',
      body: {
        code: error.code,
        message: error.message,
        details: {
          turnConsumed: false,
          retryable: error.retryable || error.code === 'AI_QUOTA_EXCEEDED',
          ...(error.retryAfterSeconds ? { retryAfterSeconds: error.retryAfterSeconds } : {}),
        },
      },
      log: {
        code: error.code,
        reason: error.reason,
        causeName: error.cause?.name,
        causeStatus: error.cause?.status ?? error.cause?.statusCode,
        ...(CONFIG_LIKE_AI_ERRORS.has(error.code) ? { upstreamMessage: safeUpstreamMessage(error.cause) } : {}),
      },
    };
  }

  if (error instanceof ZodError) {
    return {
      status: 400,
      level: 'info',
      body: { code: 'VALIDATION_ERROR', message: 'The request is invalid.', details: { issues: describeIssues(error) } },
      log: { code: 'VALIDATION_ERROR' },
    };
  }

  // Errors raised by Express's JSON body parser.
  if (error?.type === 'entity.too.large') {
    return {
      status: 413,
      level: 'info',
      body: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large.' },
      log: { code: 'PAYLOAD_TOO_LARGE' },
    };
  }
  if (error?.type === 'entity.parse.failed') {
    // The parser's own message can quote the raw body, so it is neither logged nor returned.
    return {
      status: 400,
      level: 'info',
      body: { code: 'INVALID_JSON', message: 'The request body is not valid JSON.' },
      log: { code: 'INVALID_JSON' },
    };
  }
  if (error?.type === 'encoding.unsupported' || error?.type === 'charset.unsupported') {
    return {
      status: 415,
      level: 'info',
      body: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Unsupported content encoding. Send UTF-8 JSON.' },
      log: { code: 'UNSUPPORTED_MEDIA_TYPE' },
    };
  }

  return {
    status: 500,
    level: 'error',
    body: { code: 'INTERNAL_ERROR', message: 'Something went wrong on the server. Please try again.' },
    log: { code: 'INTERNAL_ERROR', errorName: error?.name, stack: error?.stack },
  };
}

export function createErrorHandler({ logger }) {
  // Express recognises error middleware by its four parameters.
  // eslint-disable-next-line no-unused-vars
  return (error, req, res, next) => {
    if (res.headersSent) return next(error);
    const { status, body, level, log } = toErrorResponse(error);
    logger[level]('request_error', { status, ...log });
    return res.status(status).json({ error: body });
  };
}
