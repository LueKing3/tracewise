import { Router } from 'express';

// Endpoints:
//   GET  /api/health
//   POST /api/runs                  create a run
//   GET  /api/runs/:runId           read run state
//   POST /api/runs/:runId/turn      submit a message or the Show Solution action
//   POST /api/runs/:runId/reset     Start New Run (resets all state)
export function createApiRouter({ healthController, runsController, limiters }) {
  const router = Router();
  router.get('/health', healthController.get);
  router.post('/runs', limiters.runCreations, runsController.create);
  router.get('/runs/:runId', runsController.get);
  router.post('/runs/:runId/turn', limiters.turns, runsController.submitTurn);
  router.post('/runs/:runId/reset', runsController.reset);
  return router;
}
