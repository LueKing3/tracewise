import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Local development talks to the API through this proxy, so the browser only
// ever calls its own origin (no CORS, no hard-coded backend URL in source).
// In production the build uses VITE_API_BASE_URL instead (see src/services/apiClient.js).
// API_PROXY_TARGET only affects the dev/preview servers; it is not embedded in the bundle.
const apiTarget = process.env.API_PROXY_TARGET || 'http://localhost:5001';
const proxy = { '/api': { target: apiTarget, changeOrigin: true } };

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
});
