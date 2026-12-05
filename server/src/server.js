// Process entry point: load environment, build the provider, start listening.
// Kept separate from app.js so the app can be tested without opening a port.

import { createApp } from './app.js';
import { createFallbackProvider, createTutorProvider } from './ai/providerFactory.js';
import { loadEnvFileIfPresent } from './config/envFile.js';
import { ConfigError, describeConfig, loadConfig } from './config/index.js';
import { createLogger } from './logger.js';

const logger = createLogger();

loadEnvFileIfPresent(); // local development only; real env vars always win

let config;
let provider;
let fallbackProvider;
try {
  config = loadConfig(process.env);
  provider = createTutorProvider(config);
  fallbackProvider = createFallbackProvider(config);
} catch (error) {
  if (error instanceof ConfigError) {
    logger.error('invalid_configuration', { problem: error.message });
    process.exit(1);
  }
  throw error;
}

if (provider.mode === 'mock') {
  logger.warn('MOCK AI ENABLED: responses are rule-based test output, NOT generative AI. Never use this in production.');
}
if (provider.mode === 'gemini' && !provider.isConfigured()) {
  logger.warn(
    'GEMINI_API_KEY is not set. The server will start, but new runs are refused with AI_NOT_CONFIGURED until a key is configured (see README).',
  );
}
if (config.isProduction && config.clientOrigins.every((origin) => origin.startsWith('http://localhost'))) {
  logger.warn('CLIENT_ORIGIN only allows localhost in production. Set it to your deployed frontend URL or browsers will be blocked by CORS.');
}

const app = createApp({ config, provider, fallbackProvider, logger });
const { sessionStore } = app.locals;
sessionStore.startSweeper(config.sessions.sweepIntervalMs);

const server = app.listen(config.port, () => {
  logger.info('server_started', describeConfig(config));
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    logger.error('port_in_use', {
      port: config.port,
      hint: `Port ${config.port} is already taken. Set a different PORT in .env (and API_PROXY_TARGET for the client). On macOS, port 5000 is used by AirPlay Receiver.`,
    });
  } else {
    logger.error('server_error', { code: error.code, errorName: error.name });
  }
  process.exit(1);
});

function shutdown(signal) {
  logger.info('shutting_down', { signal });
  sessionStore.stopSweeper();
  server.close(() => process.exit(0));
  server.closeIdleConnections(); // drop idle keep-alive sockets now instead of waiting for them
  setTimeout(() => process.exit(1), 10_000).unref(); // force-exit if connections linger
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
