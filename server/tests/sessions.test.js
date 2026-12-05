import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MockTutorProvider } from '../src/ai/mockProvider.js';
import { ANSWERS } from './helpers/answers.js';
import { newRunId, withApp } from './helpers/testApp.js';

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

describe('independent concurrent sessions', () => {
  it('keeps two runs completely separate, even when their turns overlap', async () => {
    await withApp({ provider: new MockTutorProvider({ latencyMs: 20 }) }, async (ctx) => {
      const a = await newRunId(ctx);
      const b = await newRunId(ctx);
      assert.notEqual(a, b);

      const [resA, resB] = await Promise.all([ctx.api.turn(a, ANSWERS.incorrect), ctx.api.turn(b, ANSWERS.correctProse)]);

      assert.equal(resA.json.run.runId, a);
      assert.equal(resA.json.turn.outcome, 'hint');
      assert.equal(resA.json.run.status, 'in_progress');
      assert.equal(resA.json.run.progress.hintCount, 1);

      assert.equal(resB.json.run.runId, b);
      assert.equal(resB.json.turn.outcome, 'complete_correct');
      assert.equal(resB.json.run.understandingLabel, 'Demonstrated Understanding');
      assert.equal(resB.json.run.progress.hintCount, 0);

      // Resetting one run does not touch the other.
      await ctx.api.reset(b);
      assert.equal((await ctx.api.getRun(a)).json.run.progress.turnCount, 1);
      assert.equal((await ctx.api.getRun(b)).json.run.progress.turnCount, 0);
    });
  });

  it('issues unique, unguessable run ids', async () => {
    await withApp({}, async (ctx) => {
      const ids = new Set();
      for (let i = 0; i < 25; i += 1) ids.add(await newRunId(ctx));
      assert.equal(ids.size, 25);
      for (const id of ids) assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });
  });
});

describe('overlapping requests cannot bypass the limits', () => {
  it('lets only one of two simultaneous turns through; the other gets 409 TURN_IN_PROGRESS', async () => {
    await withApp({ provider: new MockTutorProvider({ latencyMs: 60 }) }, async (ctx) => {
      const id = await newRunId(ctx);
      const results = await Promise.all([ctx.api.turn(id, ANSWERS.incorrect), ctx.api.turn(id, ANSWERS.incorrect)]);

      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const conflict = results.find((r) => r.status === 409);
      assert.equal(conflict.json.error.code, 'TURN_IN_PROGRESS');

      const run = (await ctx.api.getRun(id)).json.run;
      assert.equal(run.progress.turnCount, 1, 'exactly one turn was consumed');
      assert.equal(run.progress.hintCount, 1);

      // The lock is released afterwards, so the next turn is Hint 2.
      const next = await ctx.api.turn(id, ANSWERS.incorrect);
      assert.equal(next.status, 200);
      assert.equal(next.json.turn.hintLevel, 2);
    });
  });

  it('a burst of simultaneous turns consumes at most one turn', async () => {
    await withApp({ provider: new MockTutorProvider({ latencyMs: 40 }) }, async (ctx) => {
      const id = await newRunId(ctx);
      const results = await Promise.all(Array.from({ length: 6 }, () => ctx.api.turn(id, ANSWERS.incorrect)));
      assert.equal(results.filter((r) => r.status === 200).length, 1);
      assert.equal(results.filter((r) => r.status === 409).length, 5);
      assert.equal((await ctx.api.getRun(id)).json.run.progress.turnCount, 1);
    });
  });

  it('refuses to reset a run while one of its turns is being processed', async () => {
    await withApp({ provider: new MockTutorProvider({ latencyMs: 120 }) }, async (ctx) => {
      const id = await newRunId(ctx);
      const slowTurn = ctx.api.turn(id, ANSWERS.incorrect);
      await pause(30);
      const reset = await ctx.api.reset(id);
      assert.equal(reset.status, 409);
      assert.equal(reset.json.error.code, 'TURN_IN_PROGRESS');

      assert.equal((await slowTurn).status, 200);
      assert.equal((await ctx.api.reset(id)).status, 200, 'reset works once the turn has finished');
    });
  });
});

describe('invalid and expired sessions', () => {
  it('returns 404 RUN_NOT_FOUND for an id that never existed', async () => {
    await withApp({}, async (ctx) => {
      const res = await ctx.api.getRun('11111111-2222-3333-4444-555555555555');
      assert.equal(res.status, 404);
      assert.equal(res.json.error.code, 'RUN_NOT_FOUND');
    });
  });

  it('returns 410 RUN_EXPIRED on every endpoint once the idle time exceeds the TTL', async () => {
    await withApp({ env: { SESSION_TTL_MINUTES: '30' } }, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);

      ctx.clock.advance(30 * 60_000 + 1);
      for (const res of [
        await ctx.api.getRun(id),
        await ctx.api.turn(id, ANSWERS.correctProse),
        await ctx.api.showSolution(id),
        await ctx.api.reset(id),
      ]) {
        assert.equal(res.status, 410);
        assert.equal(res.json.error.code, 'RUN_EXPIRED');
      }
    });
  });

  it('keeps reporting 410 (not 404) after the expired run has been swept from memory', async () => {
    await withApp({ env: { SESSION_TTL_MINUTES: '30' } }, async (ctx) => {
      const id = await newRunId(ctx);
      ctx.clock.advance(30 * 60_000 + 1);
      ctx.store.purgeExpired();
      assert.equal(ctx.store.size, 0, 'the run is gone from memory');
      assert.equal((await ctx.api.getRun(id)).status, 410);
    });
  });

  it('extends the session while it is in use (sliding expiry)', async () => {
    await withApp({ env: { SESSION_TTL_MINUTES: '30' } }, async (ctx) => {
      const id = await newRunId(ctx);
      ctx.clock.advance(25 * 60_000);
      assert.equal((await ctx.api.turn(id, ANSWERS.incorrect)).status, 200);
      ctx.clock.advance(25 * 60_000);
      assert.equal((await ctx.api.getRun(id)).status, 200);
      ctx.clock.advance(31 * 60_000);
      assert.equal((await ctx.api.getRun(id)).status, 410);
    });
  });

  it('reports when the run will expire', async () => {
    await withApp({ env: { SESSION_TTL_MINUTES: '30' } }, async (ctx) => {
      const id = await newRunId(ctx);
      const { expiresAt } = (await ctx.api.getRun(id)).json.run;
      assert.equal(new Date(expiresAt).getTime(), ctx.clock.now() + 30 * 60_000);
    });
  });

  it('a new run can be created after an old one expired, and starts fresh', async () => {
    await withApp({ env: { SESSION_TTL_MINUTES: '30' } }, async (ctx) => {
      const old = await newRunId(ctx);
      ctx.clock.advance(31 * 60_000);
      assert.equal((await ctx.api.getRun(old)).status, 410);

      const fresh = await ctx.api.createRun();
      assert.equal(fresh.status, 201);
      assert.equal(fresh.json.run.progress.turnCount, 0);
      assert.notEqual(fresh.json.run.runId, old);
    });
  });

  it('refuses new runs at capacity instead of growing without bound', async () => {
    await withApp({ env: { MAX_ACTIVE_RUNS: '2' } }, async (ctx) => {
      await newRunId(ctx);
      await newRunId(ctx);
      const res = await ctx.api.createRun();
      assert.equal(res.status, 503);
      assert.equal(res.json.error.code, 'SERVER_BUSY');
    });
  });
});
