// Vercel Serverless / Fluid Compute entrypoint for the TraceWise Express API.
// Reuses the existing createApp() factory without modifying backend business logic.

import { createApp } from '../server/src/app.js';
import { createFallbackProvider, createTutorProvider } from '../server/src/ai/providerFactory.js';
import { loadConfig } from '../server/src/config/index.js';
import { createLogger } from '../server/src/logger.js';

const logger = createLogger();
const config = loadConfig(process.env);
const provider = createTutorProvider(config);
const fallbackProvider = createFallbackProvider(config);

const app = createApp({ config, provider, fallbackProvider, logger });

export default app;
