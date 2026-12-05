import { MAX_MESSAGE_LENGTH } from '../config/limits.js';
import { AppError } from '../errors.js';
import { turnRequestSchema } from '../schemas/requests.js';

// Thin HTTP layer: validates input, calls the engine, shapes the response.
// All tutoring rules live in the engine and policy, never here.
export function createRunsController({ engine }) {
  return {
    create(req, res) {
      res.status(201).json({ run: engine.createRun() });
    },

    get(req, res) {
      res.json({ run: engine.getRun(req.params.runId) });
    },

    async submitTurn(req, res) {
      const parsed = turnRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        throw new AppError(400, 'VALIDATION_ERROR', 'The request body is invalid.', {
          issues: parsed.error.issues.slice(0, 5).map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
        });
      }
      const input = parsed.data;
      // A too-long message is a malformed request, not a submission: no turn is used.
      if (input.action === 'submit' && input.message.length > MAX_MESSAGE_LENGTH) {
        throw new AppError(400, 'MESSAGE_TOO_LONG', `Messages can be at most ${MAX_MESSAGE_LENGTH} characters long.`, {
          maxLength: MAX_MESSAGE_LENGTH,
        });
      }
      res.json(await engine.submitTurn(req.params.runId, input));
    },

    reset(req, res) {
      res.json({ run: engine.resetRun(req.params.runId) });
    },
  };
}
