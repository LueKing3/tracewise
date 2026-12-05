import { describeProvider } from '../ai/tutorProvider.js';

// Health check for Render and for humans. It reports whether the AI is
// configured but never exposes the key, environment variables or stack traces.
export function createHealthController({ provider, fallbackProvider }) {
  return {
    get(req, res) {
      res.json({
        status: 'ok',
        service: 'tracewise-api',
        time: new Date().toISOString(),
        uptimeSeconds: Math.round(process.uptime()),
        ai: {
          ...describeProvider(provider),
          emergencyFallbackEnabled: Boolean(fallbackProvider),
        },
      });
    },
  };
}
