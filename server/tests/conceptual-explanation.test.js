import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findAnswerLeaks } from '../src/services/answerLeakGuard.js';
import { CONCEPT_EXPLANATION_MESSAGE } from '../src/services/tutorMessages.js';
import { ANSWERS } from './helpers/answers.js';
import { ScriptedProvider } from './helpers/scriptedProvider.js';
import { newRunId, withApp } from './helpers/testApp.js';

const EXAMPLES = [
  "I don't understand.",
  "I don't know binary search.",
  'I have never studied this.',
  'Can you explain from the beginning?',
  "I'm confused about this concept.",
];

describe('conceptual explanation behaviour', () => {
  for (const prompt of EXAMPLES) {
    it(`explains binary search concisely for "${prompt}" without leaking answers`, async () => {
      const provider = new ScriptedProvider();
      await withApp({ provider }, async (ctx) => {
        const id = await newRunId(ctx);
        const res = await ctx.api.turn(id, prompt);

        assert.equal(res.status, 200);
        assert.equal(res.json.turn.outcome, 'concept_explanation');
        assert.equal(res.json.turn.intent, 'concept_explanation');
        assert.equal(provider.assessmentCalls.length, 0, 'does not waste AI quota');

        const { run } = res.json;
        assert.equal(run.progress.turnCount, 1);
        assert.equal(run.progress.hintCount, 0);
        assert.equal(run.progress.clarificationUsed, false);
        assert.equal(run.status, 'in_progress');
        assert.equal(run.solutionRevealed, false);

        const [explanation] = run.messages.filter((m) => m.role === 'tutor' && m.type === 'concept_explanation');
        assert.ok(explanation);
        assert.equal(explanation.content, CONCEPT_EXPLANATION_MESSAGE);

        const wordCount = explanation.content.trim().split(/\s+/).length;
        assert.ok(wordCount >= 40 && wordCount <= 65, `expected ~50 words, got ${wordCount}`);
        assert.match(explanation.content, /sorted array/i);
        assert.match(explanation.content, /middle element/i);
        assert.match(explanation.content, /eliminates the half/i);
        assert.match(explanation.content, /repeat/i);
        assert.match(explanation.content, /empty/i);
        assert.deepEqual(findAnswerLeaks(explanation.content, { hintLevel: 1 }), []);
        assert.doesNotMatch(explanation.content, /\b(31|index 5)\b/i);
      });
    });
  }

  it('preserves hint counts and understanding label when followed by a correct trace', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, "I don't understand.");
      const res = await ctx.api.turn(id, ANSWERS.correctProse);

      assert.equal(res.status, 200);
      assert.equal(res.json.turn.outcome, 'complete_correct');
      assert.equal(res.json.run.progress.turnCount, 2);
      assert.equal(res.json.run.progress.hintCount, 0);
      assert.equal(res.json.run.progress.clarificationUsed, false);
      assert.equal(res.json.run.understandingLabel, 'Demonstrated Understanding');
    });
  });

  it('gives Hint 1 (not Hint 2) if followed by an incorrect attempt', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, 'I have never studied this.');
      const res = await ctx.api.turn(id, ANSWERS.incorrect);

      assert.equal(res.json.turn.outcome, 'hint');
      assert.equal(res.json.turn.hintLevel, 1);
      assert.equal(res.json.run.progress.hintCount, 1);
    });
  });

  it('still ends the run on Turn 3 when turns are exhausted', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.partial);
      const third = await ctx.api.turn(id, "I'm confused about this concept.");

      assert.equal(third.json.turn.outcome, 'reveal_solution');
      assert.equal(third.json.run.status, 'completed');
      assert.equal(third.json.run.solutionRevealed, true);
      assert.equal(third.json.run.understandingLabel, 'Getting Started');
    });
  });

  it('does not hijack unsupported topics or genuine trace attempts', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const unsupported = await ctx.api.turn(id, ANSWERS.unsupportedTopic);
      assert.equal(unsupported.json.turn.outcome, 'redirect');

      const traceAttempt = await ctx.api.turn(id, "low = 0, high = 8, I'm confused what mid is");
      assert.equal(traceAttempt.json.turn.outcome, 'hint');
      assert.equal(traceAttempt.json.turn.hintLevel, 1);
    });
  });
});
