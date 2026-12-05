// Basic security middleware: standard security headers, an explicit CORS
// allow-list, and no-store caching for API responses (run state is per-learner).

import cors from 'cors';
import helmet from 'helmet';

export function createSecurityHeaders() {
  // The API is meant to be called from the separately hosted frontend, so the
  // resource policy must not forbid cross-origin use. It holds no secrets and
  // CORS (below) still decides which origins may read responses.
  return helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } });
}

export function createCors(config) {
  return cors({
    origin: [...config.clientOrigins], // exact origins from CLIENT_ORIGIN, never "*"
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600,
  });
}

export function noStore(req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}
