// Builds the Express app WITHOUT starting a server, so routes can be tested
// directly. Everything that varies (config, AI provider, clock, logger) is
// injected, which is how the tests run without any real AI calls.

import express from 'express';
import { assertTutorProvider } from './ai/tutorProvider.js';
import { MAX_JSON_BODY } from './config/limits.js';
import { ConfigError } from './config/index.js';
import { createHealthController } from './controllers/healthController.js';
import { createRunsController } from './controllers/runsController.js';
import { createErrorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRateLimiters } from './middleware/rateLimit.js';
import { requestLogger } from './middleware/requestLogger.js';
import { createCors, createSecurityHeaders, noStore } from './middleware/security.js';
import { createApiRouter } from './routes/index.js';
import { silentLogger } from './logger.js';
import { createTutorEngine } from './services/tutorEngine.js';
import { SessionStore } from './sessions/sessionStore.js';

const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {object} deps
 * @param {object} deps.config            from loadConfig()
 * @param {object} deps.provider          a TutorProvider (Gemini, mock, or a test double)
 * @param {object|null} [deps.fallbackProvider]
 * @param {SessionStore} [deps.sessionStore]
 * @param {object} [deps.logger]
 * @param {(ms: number) => Promise<void>} [deps.sleep]   injectable so tests do not wait on retries
 * @param {() => number} [deps.now]       injectable clock so tests can expire sessions
 */
export function createApp({
  config,
  provider,
  fallbackProvider = null,
  sessionStore,
  logger = silentLogger,
  sleep = realSleep,
  now = Date.now,
}) {
  assertTutorProvider(provider);
  if (fallbackProvider) assertTutorProvider(fallbackProvider);

  // Last line of defence: no wiring mistake can put the mock in front of real users.
  if (config.isProduction && provider.mode === 'mock') {
    throw new ConfigError('The mock AI provider cannot be used when NODE_ENV=production.');
  }

  const store =
    sessionStore ??
    new SessionStore({ ttlMs: config.sessions.ttlMs, maxActive: config.sessions.maxActive, now });
  const engine = createTutorEngine({ provider, fallbackProvider, sessionStore: store, logger, sleep });
  const limiters = createRateLimiters(config);

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);

  app.use(createSecurityHeaders());
  app.use(createCors(config));
  app.use(requestLogger(logger));

  app.use('/api', noStore, limiters.api);
  app.use(express.json({ limit: MAX_JSON_BODY }));
  app.use(
    '/api',
    createApiRouter({
      healthController: createHealthController({ provider, fallbackProvider }),
      runsController: createRunsController({ engine }),
      limiters,
    }),
  );

  app.use(notFoundHandler);
  app.use(createErrorHandler({ logger }));

  app.locals.sessionStore = store;
  app.locals.engine = engine;
  return app;
}
