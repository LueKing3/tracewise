// Per-IP rate limits. AI calls are the scarce resource (free-tier quota), so
// submitting turns and creating runs have tighter limits than the API overall.

import { rateLimit } from 'express-rate-limit';
import { AppError } from '../errors.js';

function build({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => req.method === 'OPTIONS',
    handler: (req, res, next) => next(new AppError(429, 'RATE_LIMITED', message)),
  });
}

export function createRateLimiters(config) {
  const { windowMs, maxRequests, maxTurns, maxRunCreations } = config.rateLimit;
  return {
    api: build({
      windowMs,
      limit: maxRequests,
      message: 'Too many requests. Please slow down and try again shortly.',
    }),
    turns: build({
      windowMs,
      limit: maxTurns,
      message: 'Too many messages sent in a short time. Please wait a moment before sending another.',
    }),
    runCreations: build({
      windowMs,
      limit: maxRunCreations,
      message: 'Too many new runs started in a short time. Please wait a moment and try again.',
    }),
  };
}
