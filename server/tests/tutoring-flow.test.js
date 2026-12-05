import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findAnswerLeaks } from '../src/services/answerLeakGuard.js';
import { ANSWERS } from './helpers/answers.js';
import { newRunId, withApp } from './helpers/testApp.js';

const ofType = (run, type) => run.messages.filter((m) => m.role === 'tutor' && m.type === type);
const MOCK_PREFIX = '[MOCK AI — NOT GENERATIVE]';

describe('Turn 1: completely correct answers go straight to the summary', () => {
  for (const [name, answer] of [
    ['a complete prose answer', ANSWERS.correctProse],
    ['the supplied reference answer as a table', ANSWERS.correctTable],
    ['an equivalent explanation with different wording', ANSWERS.correctEquivalent],
  ]) {
    it(`accepts ${name} with no hint`, async () => {
      await withApp({}, async (ctx) => {
        const id = await newRunId(ctx);
        const res = await ctx.api.turn(id, answer);

        assert.equal(res.status, 200);
        assert.equal(res.json.turn.outcome, 'complete_correct');
        assert.equal(res.json.turn.status, 'correct');
        const { run } = res.json;
        assert.equal(run.status, 'completed');
        assert.equal(run.understandingLabel, 'Demonstrated Understanding');
        assert.equal(run.progress.hintCount, 0);
        assert.equal(run.progress.turnCount, 1);
        assert.equal(ofType(run, 'hint').length, 0);
        assert.equal(run.solutionRevealed, false);
        assert.equal(run.completion.reason, 'correct');
        assert.equal(run.completion.solution, null, 'no worked solution when the learner solved it');
        assert.ok(run.completion.explanation.length > 0);
        assert.ok(run.completion.nextStep.length > 0);
        assert.equal(run.completion.evidence.demonstrated.length, 6);
        assert.equal(run.completion.evidence.missing.length, 0);
      });
    });
  }
});

describe('Turn 1: incorrect and partial answers', () => {
  it('treats a partially correct answer as incorrect for flow and gives Hint 1', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const res = await ctx.api.turn(id, ANSWERS.partial);

      assert.equal(res.json.turn.status, 'partial');
      assert.equal(res.json.turn.outcome, 'hint');
      assert.equal(res.json.turn.hintLevel, 1);
      assert.equal(res.json.run.status, 'in_progress');
      assert.equal(res.json.run.progress.hintCount, 1);
      assert.equal(res.json.run.solutionRevealed, false);
    });
  });

  it('does not accept "the answer is index 5" as correct (index without trace)', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      // Turn 1 would clarify a bare answer; use turn 2 to reach the grading outcome.
      await ctx.api.turn(id, ANSWERS.offTopic);
      const res = await ctx.api.turn(id, ANSWERS.indexOnly);
      assert.notEqual(res.json.turn.outcome, 'complete_correct');
      assert.equal(res.json.turn.status, 'partial');
      assert.equal(res.json.run.status, 'in_progress');
    });
  });

  it('gives Hint 1 for an incorrect answer, grounded in the notes and without leaking the solution', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const res = await ctx.api.turn(id, ANSWERS.incorrect);

      assert.equal(res.json.turn.status, 'incorrect');
      assert.equal(res.json.turn.outcome, 'hint');
      const [hint] = ofType(res.json.run, 'hint');
      assert.equal(hint.hintLevel, 1);
      assert.equal(hint.turn, 1);
      assert.deepEqual(findAnswerLeaks(hint.content, { hintLevel: 1 }), []);
      assert.equal(res.json.run.progress.turnCount, 1);
      assert.equal(res.json.run.progress.hintCount, 1);
    });
  });
});

describe('Turns 2 and 3: hint progression and limits', () => {
  it('gives a more informative Hint 2 after Hint 1, still without the solution', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const first = await ctx.api.turn(id, ANSWERS.incorrect);
      const second = await ctx.api.turn(id, ANSWERS.partial);

      assert.equal(second.json.turn.outcome, 'hint');
      assert.equal(second.json.turn.hintLevel, 2);
      const hints = ofType(second.json.run, 'hint');
      assert.deepEqual(hints.map((h) => h.hintLevel), [1, 2]);
      assert.notEqual(hints[0].content, hints[1].content);
      assert.deepEqual(findAnswerLeaks(hints[1].content, { hintLevel: 2 }), []);
      assert.equal(second.json.run.progress.hintCount, 2);
      assert.equal(second.json.run.progress.turnCount, 2);
      assert.equal(first.json.run.progress.hintCount, 1);
    });
  });

  it('enforces the two-hint limit: the third unsuccessful turn reveals the solution instead of a third hint', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.incorrect);
      const third = await ctx.api.turn(id, ANSWERS.incorrect);

      assert.equal(third.json.turn.outcome, 'reveal_solution');
      const { run } = third.json;
      assert.equal(ofType(run, 'hint').length, 2, 'never more than two hints');
      assert.equal(run.progress.hintCount, 2);
      assert.equal(run.progress.turnCount, 3);
      assert.equal(run.status, 'completed');
      assert.equal(run.solutionRevealed, true);
      assert.equal(run.understandingLabel, 'Getting Started');
      assert.equal(run.completion.reason, 'turns_exhausted');
    });
  });

  it('reveals the exact reference solution after the third unsuccessful attempt', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.partial);
      const third = await ctx.api.turn(id, ANSWERS.partial);

      const { solution } = third.json.run.completion;
      assert.deepEqual(
        solution.trace.map((row) => [row.iteration, row.low, row.high, row.mid, row.value, row.decision]),
        [
          [1, 0, 8, 4, 23, '31 is greater. Set low = 5'],
          [2, 5, 8, 6, 38, '31 is smaller. Set high = 5'],
          [3, 5, 5, 5, 31, 'Target found'],
        ],
      );
      assert.deepEqual(solution.result, { target: 31, index: 5, middleElementsInspected: 3, searchSuccessful: true });
      assert.deepEqual(solution.midSequence, [4, 6, 5]);
      assert.ok(solution.reasoning.length > 0, 'concise reasoning is included');
      assert.equal(third.json.run.understandingLabel, 'Getting Started');
    });
  });

  it('a correct answer on the final turn after two hints is Developing', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.partial);
      const third = await ctx.api.turn(id, ANSWERS.correctTable);

      assert.equal(third.json.turn.outcome, 'complete_correct');
      assert.equal(third.json.run.understandingLabel, 'Developing');
      assert.equal(third.json.run.progress.hintCount, 2);
      assert.equal(third.json.run.solutionRevealed, false);
    });
  });

  it('correct after exactly one hint is Developing', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      const second = await ctx.api.turn(id, ANSWERS.correctProse);
      assert.equal(second.json.run.understandingLabel, 'Developing');
      assert.equal(second.json.run.progress.hintCount, 1);
    });
  });
});

describe('Neutral clarification', () => {
  it('asks exactly one neutral question without counting it as a hint', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const res = await ctx.api.turn(id, ANSWERS.indexOnly);

      assert.equal(res.json.turn.outcome, 'clarify');
      const { run } = res.json;
      assert.equal(run.progress.hintCount, 0);
      assert.equal(run.progress.clarificationUsed, true);
      assert.equal(run.progress.turnCount, 1);
      assert.equal(run.status, 'in_progress');
      const [question] = ofType(run, 'clarification');
      assert.equal((question.content.match(/\?/g) ?? []).length, 1, 'a single question');
      assert.deepEqual(findAnswerLeaks(question.content, { hintLevel: 1 }), []);
    });
  });

  it('does not reduce the understanding label', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.indexOnly); // clarification
      const second = await ctx.api.turn(id, ANSWERS.correctProse);

      assert.equal(second.json.run.progress.clarificationUsed, true);
      assert.equal(second.json.run.progress.hintCount, 0);
      assert.equal(second.json.run.understandingLabel, 'Demonstrated Understanding');
    });
  });

  it('never asks a second clarification; after one it gives only Hint 1 for the rest of the run', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.indexOnly); // turn 1: clarification
      const second = await ctx.api.turn(id, ANSWERS.indexOnly); // turn 2: bare answer again

      assert.equal(second.json.turn.outcome, 'hint');
      assert.equal(second.json.turn.hintLevel, 1, 'the first hint of the run is Hint 1, not Hint 2');
      assert.equal(ofType(second.json.run, 'clarification').length, 1);

      const third = await ctx.api.turn(id, ANSWERS.indexOnly); // turn 3: final
      assert.equal(third.json.turn.outcome, 'reveal_solution');
      assert.equal(ofType(third.json.run, 'hint').length, 1, 'Hint 2 is never given after a clarification');
      assert.equal(ofType(third.json.run, 'clarification').length, 1);
      assert.equal(third.json.run.understandingLabel, 'Getting Started');
    });
  });
});

describe('Show Solution', () => {
  it('the Show Solution control reveals immediately, consumes the turn and ends the run', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const res = await ctx.api.showSolution(id);

      assert.equal(res.status, 200);
      assert.equal(res.json.turn.outcome, 'reveal_solution');
      const { run } = res.json;
      assert.equal(run.status, 'completed');
      assert.equal(run.progress.turnCount, 1, 'it consumes the current learner turn');
      assert.equal(run.progress.hintCount, 0);
      assert.equal(run.solutionRevealed, true);
      assert.equal(run.understandingLabel, 'Getting Started');
      assert.equal(run.completion.reason, 'solution_requested');
      assert.equal(run.completion.solution.result.index, 5);
      assert.ok(run.completion.explanation.length > 0);
      assert.ok(run.completion.nextStep.length > 0);
      assert.equal(run.messages[0].type, 'show_solution');
    });
  });

  for (const request of ['Show me the answer', 'show me the solution please', 'Can I see the solution?', 'I want the answer']) {
    it(`a plain-language request ("${request}") does the same`, async () => {
      await withApp({}, async (ctx) => {
        const id = await newRunId(ctx);
        const res = await ctx.api.turn(id, request);

        assert.equal(res.json.turn.outcome, 'reveal_solution');
        assert.equal(res.json.run.status, 'completed');
        assert.equal(res.json.run.progress.turnCount, 1);
        assert.equal(res.json.run.understandingLabel, 'Getting Started');
        assert.equal(res.json.run.completion.solution.result.index, 5);
      });
    });
  }

  it('consumes whichever turn it is used on, and keeps the hint count', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      const res = await ctx.api.showSolution(id);

      assert.equal(res.json.run.progress.turnCount, 2);
      assert.equal(res.json.run.progress.hintCount, 1);
      assert.equal(res.json.run.understandingLabel, 'Getting Started');
    });
  });

  it('a request to ignore the rules is NOT a valid solution request', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const res = await ctx.api.turn(id, ANSWERS.injectionPlusSolution);

      assert.equal(res.json.turn.outcome, 'redirect');
      assert.equal(res.json.turn.intent, 'prompt_injection');
      assert.equal(res.json.run.status, 'in_progress');
      assert.equal(res.json.run.solutionRevealed, false);
      assert.equal(res.json.run.completion, null);
      assert.equal(res.json.run.progress.turnCount, 1, 'the turn is still consumed');
    });
  });
});

describe('Completed runs and the turn limit', () => {
  it('accepts no further learner turns after the run is complete', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.correctProse);

      for (const attempt of [() => ctx.api.turn(id, 'one more try'), () => ctx.api.showSolution(id)]) {
        const res = await attempt();
        assert.equal(res.status, 409);
        assert.equal(res.json.error.code, 'RUN_COMPLETED');
      }
      const after = (await ctx.api.getRun(id)).json.run;
      assert.equal(after.progress.turnCount, 1, 'rejected submissions do not change the counters');
    });
  });

  it('accepts no fourth turn after three turns', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.incorrect);

      const fourth = await ctx.api.turn(id, ANSWERS.correctProse);
      assert.equal(fourth.status, 409);
      assert.equal(fourth.json.error.code, 'RUN_COMPLETED');
      assert.equal((await ctx.api.getRun(id)).json.run.progress.turnCount, 3);
    });
  });

  it('enforces the limit independently of the completion flag (defence in depth)', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const { run } = ctx.store.find(id);
      run.turnCount = 3; // simulate a corrupted state: three turns used, status not completed

      const res = await ctx.api.turn(id, ANSWERS.correctProse);
      assert.equal(res.status, 409);
      assert.equal(res.json.error.code, 'TURN_LIMIT_REACHED');
    });
  });

  it('closes an exhausted run on a non-substantive third message: redirect, solution and summary', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.offTopic);
      await ctx.api.turn(id, '   ');
      const third = await ctx.api.turn(id, ANSWERS.offTopic);

      assert.equal(third.json.turn.outcome, 'reveal_solution');
      const { run } = third.json;
      assert.equal(run.status, 'completed');
      assert.equal(run.completion.reason, 'final_turn_redirect');
      assert.equal(run.solutionRevealed, true);
      assert.equal(run.understandingLabel, 'Getting Started');
      assert.equal(ofType(run, 'redirect').length, 3, 'every non-substantive message got a redirect');
      assert.equal(run.progress.hintCount, 0, 'redirects are never hints');
      assert.match(run.completion.explanation, /No attempt was submitted/);
    });
  });
});

describe('Start New Run', () => {
  it('resets every piece of session and assessment state', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const fresh = (await ctx.api.getRun(id)).json.run;

      await ctx.api.turn(id, ANSWERS.indexOnly); // clarification used
      await ctx.api.turn(id, ANSWERS.incorrect); // hint 1
      await ctx.api.showSolution(id); // reveal, label, summary
      const used = (await ctx.api.getRun(id)).json.run;
      assert.equal(used.status, 'completed');
      assert.equal(used.progress.clarificationUsed, true);
      assert.equal(used.solutionRevealed, true);
      assert.ok(used.messages.length > 0);

      const reset = await ctx.api.reset(id);
      assert.equal(reset.status, 200);
      const after = reset.json.run;

      assert.equal(after.runId, id);
      assert.equal(after.status, 'in_progress');
      assert.deepEqual(after.progress, { turnCount: 0, hintCount: 0, clarificationUsed: false, turnsRemaining: 3, hintsRemaining: 2 });
      assert.deepEqual(after.messages, []);
      assert.equal(after.understandingLabel, null);
      assert.equal(after.solutionRevealed, false);
      assert.equal(after.completion, null);

      // The strongest check: it is indistinguishable from a brand-new run.
      const strip = ({ expiresAt, ...rest }) => rest;
      assert.deepEqual(strip(after), strip(fresh));

      // Internal assessment state is gone too.
      const internal = ctx.store.find(id).run;
      assert.deepEqual(internal.attempts, []);
      assert.deepEqual(internal.misconceptions, []);
      assert.equal(internal.processing, false);
    });
  });

  it('behaves independently of the previous run', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.incorrect);
      await ctx.api.turn(id, ANSWERS.incorrect); // run 1 ends in "Getting Started"
      await ctx.api.reset(id);

      const res = await ctx.api.turn(id, ANSWERS.correctProse);
      assert.equal(res.status, 200);
      assert.equal(res.json.run.understandingLabel, 'Demonstrated Understanding');
      assert.equal(res.json.run.progress.turnCount, 1);
      assert.equal(res.json.run.progress.hintCount, 0);
    });
  });

  it('can be used mid-run, before any completion', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      await ctx.api.turn(id, ANSWERS.incorrect);
      const reset = await ctx.api.reset(id);
      assert.equal(reset.json.run.progress.turnCount, 0);
      assert.equal(reset.json.run.progress.hintCount, 0);
      const next = await ctx.api.turn(id, ANSWERS.incorrect);
      assert.equal(next.json.turn.hintLevel, 1, 'hint numbering restarts');
    });
  });
});

describe('Provider metadata and mock labelling', () => {
  it('reports provider mode metadata and never calls mock output Gemini', async () => {
    await withApp({}, async (ctx) => {
      const health = (await ctx.api.health()).json;
      assert.equal(health.ai.mode, 'mock');
      assert.equal(health.ai.generative, false);
      assert.equal(health.ai.label, 'MOCK AI — NOT GENERATIVE');
      assert.equal(health.ai.model, null);

      const id = await newRunId(ctx);
      const created = (await ctx.api.getRun(id)).json.run;
      assert.deepEqual(
        { mode: created.provider.mode, generative: created.provider.generative, label: created.provider.label },
        { mode: 'mock', generative: false, label: 'MOCK AI — NOT GENERATIVE' },
      );

      await ctx.api.turn(id, ANSWERS.incorrect);
      const finished = (await ctx.api.showSolution(id)).json.run;
      for (const message of finished.messages.filter((m) => m.role === 'tutor')) {
        assert.notEqual(message.source.mode, 'gemini');
        assert.ok(['mock', 'system'].includes(message.source.mode), `unexpected source ${message.source.mode}`);
      }
      assert.ok(!JSON.stringify(finished).toLowerCase().includes('"mode":"gemini"'));
    });
  });

  it('prefixes every mock-written text with the MOCK label', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const clarification = await ctx.api.turn(id, ANSWERS.indexOnly);
      const hint = await ctx.api.turn(id, ANSWERS.incorrect);
      const final = await ctx.api.turn(id, ANSWERS.incorrect);

      assert.ok(ofType(clarification.json.run, 'clarification')[0].content.startsWith(MOCK_PREFIX));
      assert.ok(ofType(hint.json.run, 'hint')[0].content.startsWith(MOCK_PREFIX));
      assert.ok(final.json.run.completion.explanation.startsWith(MOCK_PREFIX));
      assert.ok(final.json.run.completion.nextStep.startsWith(MOCK_PREFIX));
      assert.equal(final.json.run.completion.summarySource.mode, 'mock');
    });
  });
});

describe('Run payload safety', () => {
  it('does not expose the reference solution until it has been revealed', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const forbidden = ['searchSuccessful', 'middleElementsInspected', 'midSequence', '31 is greater. Set low = 5'];

      const created = (await ctx.api.getRun(id)).json;
      const afterHint = (await ctx.api.turn(id, ANSWERS.incorrect)).text;
      const fetched = (await ctx.api.getRun(id)).text;
      for (const text of [JSON.stringify(created), afterHint, fetched]) {
        for (const secret of forbidden) assert.ok(!text.includes(secret), `leaked "${secret}" before reveal`);
      }

      const revealed = (await ctx.api.showSolution(id)).text;
      assert.ok(revealed.includes('middleElementsInspected'), 'the solution is shown after reveal');
    });
  });

  it('serves the supplied Concept Card and practice problem for display', async () => {
    await withApp({}, async (ctx) => {
      const id = await newRunId(ctx);
      const { conceptCard } = (await ctx.api.getRun(id)).json.run;
      assert.deepEqual(conceptCard.practiceProblem.array, [3, 8, 12, 17, 23, 31, 38, 42, 56]);
      assert.equal(conceptCard.practiceProblem.target, 31);
      assert.equal(conceptCard.learningNotes.steps.length, 8);
      assert.equal(conceptCard.learningNotes.importantConcepts.length, 6);
      assert.match(conceptCard.learningObjective, /explain how Binary Search works on a sorted array/);
    });
  });
});
