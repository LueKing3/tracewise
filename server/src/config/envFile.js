// Loads the project-root `.env` for local development using Node's built-in
// loader (no dotenv dependency). Real environment variables always win, and a
// missing file is fine: on Render/Vercel the variables come from the dashboard.

import { fileURLToPath } from 'node:url';

const ROOT_ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

/** @returns {boolean} true when a file was found and loaded */
export function loadEnvFileIfPresent(path = ROOT_ENV_FILE) {
  try {
    process.loadEnvFile(path);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT') return false;
    throw error;
  }
}
