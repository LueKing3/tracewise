import { useCallback, useMemo, useState } from 'react';
import {
  clearHistoryStore,
  computePerformanceSummary,
  loadHistoryStore,
  recordTurnInStore,
  saveHistoryStore,
  startFreshSessionInStore,
  syncRunInStore,
} from '../lib/learningHistory.js';

export function useLearningHistory() {
  const [store, setStore] = useState(() => loadHistoryStore());

  const recordTurn = useCallback((run, turn) => {
    setStore((prev) => {
      const next = recordTurnInStore(prev, run, turn);
      saveHistoryStore(next);
      return next;
    });
  }, []);

  const syncRun = useCallback((run) => {
    setStore((prev) => {
      const next = syncRunInStore(prev, run);
      if (next !== prev) saveHistoryStore(next);
      return next;
    });
  }, []);

  const markNewSession = useCallback(() => {
    setStore((prev) => {
      const next = startFreshSessionInStore(prev);
      if (next !== prev) saveHistoryStore(next);
      return next;
    });
  }, []);

  const resetHistory = useCallback(() => {
    setStore(() => clearHistoryStore());
  }, []);

  const summary = useMemo(() => computePerformanceSummary(store.sessions), [store.sessions]);

  return {
    sessions: store.sessions,
    summary,
    recordTurn,
    syncRun,
    markNewSession,
    resetHistory,
  };
}
