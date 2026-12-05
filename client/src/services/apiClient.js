// The ONLY place the browser talks to the backend. Components never call fetch.
//
// Base URL rules:
//   - development: empty, so requests go to the same origin and Vite proxies /api
//   - production:  VITE_API_BASE_URL (the deployed backend). If it is missing the
//                  client refuses to guess, so it can never accidentally call localhost.
// No AI credential ever exists in the browser; the browser never calls Gemini.

const configuredBase = import.meta.env.VITE_API_BASE_URL;
const API_BASE_URL = typeof configuredBase === 'string' ? configuredBase.trim().replace(/\/+$/, '') : '';

// Covers a cold-starting free-tier server plus an AI call and its one retry.
const REQUEST_TIMEOUT_MS = 90_000;

export class ApiError extends Error {
  constructor({ message, code, status, details }) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function urlFor(path) {
  if (import.meta.env.PROD && API_BASE_URL === '') {
    throw new ApiError({
      code: 'CLIENT_NOT_CONFIGURED',
      message:
        'This build does not know where the TraceWise server is. Set VITE_API_BASE_URL to the backend URL and rebuild the frontend.',
    });
  }
  return `${API_BASE_URL}${path}`;
}

async function request(method, path, body) {
  let response;
  try {
    response = await fetch(urlFor(path), {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error?.name === 'TimeoutError') {
      throw new ApiError({
        code: 'TIMEOUT',
        message: 'The server took too long to respond. It may be waking up, so please try again in a moment.',
      });
    }
    throw new ApiError({
      code: 'NETWORK_ERROR',
      message: 'Could not reach the TraceWise server. Check your connection and try again.',
    });
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null; // not JSON (for example a proxy error page)
  }

  if (!response.ok) {
    const error = payload?.error;
    // A 5xx with no JSON body did not come from the TraceWise API: it is a proxy,
    // a gateway, or a sleeping/starting host (for example a cold Render instance).
    if (!error && response.status >= 500) {
      throw new ApiError({
        status: response.status,
        code: 'SERVER_UNREACHABLE',
        message: 'The TraceWise server is not responding right now (it may be starting up). Please try again in a moment.',
      });
    }
    throw new ApiError({
      status: response.status,
      code: error?.code ?? 'HTTP_ERROR',
      message: error?.message ?? `The server responded with an error (${response.status}).`,
      details: error?.details,
    });
  }
  return payload;
}

const runPath = (runId) => `/api/runs/${encodeURIComponent(runId)}`;

export const api = {
  createRun: () => request('POST', '/api/runs'),
  getRun: (runId) => request('GET', runPath(runId)),
  submitTurn: (runId, message) => request('POST', `${runPath(runId)}/turn`, { message }),
  showSolution: (runId) => request('POST', `${runPath(runId)}/turn`, { action: 'show_solution' }),
  resetRun: (runId) => request('POST', `${runPath(runId)}/reset`),
};
