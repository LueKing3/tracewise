// All run state lives on the SERVER. This hook only mirrors what the backend
// returns (counters, messages, completion), so the UI can never drift from the
// real turn/hint counts. The one thing stored in the browser is the run id, in
// sessionStorage, so a page refresh resumes the same run.

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError } from '../services/apiClient.js';

const STORAGE_KEY = 'tracewise.runId';
const SESSION_GONE = new Set(['RUN_NOT_FOUND', 'RUN_EXPIRED']);

const savedRunId = {
  get() {
    try {
      return window.sessionStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  },
  set(id) {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Storage unavailable (private mode): the run still works, it just cannot resume.
    }
  },
  clear() {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  },
};

function toErrorState(error) {
  if (error instanceof ApiError) {
    return { code: error.code, message: error.message, sessionEnded: SESSION_GONE.has(error.code) };
  }
  return { code: 'UNEXPECTED', message: 'Something unexpected went wrong. Please try again.', sessionEnded: false };
}

const isSessionGone = (error) => error instanceof ApiError && SESSION_GONE.has(error.code);

export function useTutorRun({ onTurn, onRunReady, onNewRun } = {}) {
  const [run, setRun] = useState(null);
  const [phase, setPhase] = useState('loading'); // loading | ready | failed
  const [busy, setBusy] = useState(null); // null | 'submitting' | 'revealing' | 'resetting'
  const [error, setError] = useState(null);
  const started = useRef(false);

  const begin = useCallback(async () => {
    setPhase('loading');
    setError(null);
    try {
      const saved = savedRunId.get();
      if (saved) {
        try {
          const { run: restored } = await api.getRun(saved);
          setRun(restored);
          onRunReady?.(restored);
          setPhase('ready');
          return;
        } catch (restoreError) {
          if (!isSessionGone(restoreError)) throw restoreError;
          savedRunId.clear();
        }
      }
      const { run: created } = await api.createRun();
      savedRunId.set(created.runId);
      setRun(created);
      onRunReady?.(created);
      setPhase('ready');
    } catch (startError) {
      setError(toErrorState(startError));
      setPhase('failed');
    }
  }, [onRunReady]);

  useEffect(() => {
    if (started.current) return; // React StrictMode runs effects twice in development
    started.current = true;
    begin();
  }, [begin]);

  // Runs `action`, mirrors the server's reply, and reports whether it worked.
  const perform = useCallback(
    async (action, busyState = 'submitting') => {
      if (!run || busy || run.status === 'completed') return false;
      setBusy(busyState);
      setError(null);
      try {
        const { run: next, turn } = await action(run.runId);
        setRun(next);
        onTurn?.(next, turn);
        return true;
      } catch (actionError) {
        setError(toErrorState(actionError));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [run, busy, onTurn],
  );

  const submit = useCallback((message) => perform((runId) => api.submitTurn(runId, message), 'submitting'), [perform]);
  const showSolution = useCallback(() => perform((runId) => api.showSolution(runId), 'revealing'), [perform]);

  const startNewRun = useCallback(async () => {
    if (busy) return;
    setBusy('resetting');
    setError(null);
    try {
      if (run) {
        try {
          const { run: fresh } = await api.resetRun(run.runId);
          setRun(fresh);
          onNewRun?.(fresh);
          return;
        } catch (resetError) {
          if (!isSessionGone(resetError)) throw resetError;
          savedRunId.clear();
        }
      }
      const { run: created } = await api.createRun();
      savedRunId.set(created.runId);
      setRun(created);
      onNewRun?.(created);
      setPhase('ready');
    } catch (resetError) {
      setError(toErrorState(resetError));
    } finally {
      setBusy(null);
    }
  }, [run, busy, onNewRun]);

  const dismissError = useCallback(() => setError(null), []);

  return { run, phase, busy, error, submit, showSolution, startNewRun, retry: begin, dismissError };
}
