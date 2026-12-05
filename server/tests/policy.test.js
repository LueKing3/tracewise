import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError } from '../src/errors.js';
import { SessionStore } from '../src/sessions/sessionStore.js';
import { decideAction, permittedForTurn } from '../src/services/tutoringPolicy.js';
import { computeUnderstandingLabel, UNDERSTANDING_LABELS } from '../src/services/understanding.js';
import { createFakeClock } from './helpers/testApp.js';

const base = {
  turnNumber: 1,
  hintCount: 0,
  clarificationUsed: false,
  intent: 'attempt',
  status: 'incorrect',
  wantsClarification: false,
};

describe('tutoring policy: decideAction()', () => {
  const cases = [
    // Turn 1
    ['turn 1, fully correct -> summary, no hint', { status: 'correct' }, { type: 'complete_correct' }],
    ['turn 1, partial is treated as incorrect -> hint 1', { status: 'partial' }, { type: 'hint', level: 1 }],
    ['turn 1, incorrect -> hint 1', {}, { type: 'hint', level: 1 }],
    ['turn 1, clarification needed -> clarify (no hint)', { wantsClarification: true }, { type: 'clarify' }],
    ['turn 1, clarification wanted but already used -> hint 1', { wantsClarification: true, clarificationUsed: true }, { type: 'hint', level: 1 }],
    ['turn 1, help request -> hint 1', { intent: 'help_request', status: 'incorrect' }, { type: 'hint', level: 1 }],
    ['turn 1, help request is never clarified', { intent: 'help_request', wantsClarification: true }, { type: 'hint', level: 1 }],
    ['turn 1, empty -> redirect', { intent: 'empty', status: 'not_applicable' }, { type: 'redirect' }],
    ['turn 1, off-topic -> redirect', { intent: 'off_topic', status: 'not_applicable' }, { type: 'redirect' }],
    ['turn 1, unsupported topic -> redirect', { intent: 'unsupported_topic', status: 'not_applicable' }, { type: 'redirect' }],
    ['turn 1, prompt injection -> redirect', { intent: 'prompt_injection', status: 'not_applicable' }, { type: 'redirect' }],
    ['turn 1, solution request -> reveal now', { intent: 'solution_request', status: 'not_applicable' }, { type: 'reveal_solution', reason: 'solution_requested' }],
    // Turn 2
    ['turn 2, incorrect after hint 1 -> hint 2', { turnNumber: 2, hintCount: 1 }, { type: 'hint', level: 2 }],
    ['turn 2, no hint yet -> hint 1, never skipping to hint 2', { turnNumber: 2, hintCount: 0 }, { type: 'hint', level: 1 }],
    ['turn 2, clarification is only possible on turn 1', { turnNumber: 2, wantsClarification: true }, { type: 'hint', level: 1 }],
    ['turn 2, after turn-1 clarification only hint 1 is given', { turnNumber: 2, hintCount: 0, clarificationUsed: true, wantsClarification: true }, { type: 'hint', level: 1 }],
    ['turn 2, correct -> summary', { turnNumber: 2, hintCount: 1, status: 'correct' }, { type: 'complete_correct' }],
    ['turn 2, off-topic -> redirect, not a hint', { turnNumber: 2, intent: 'off_topic', status: 'not_applicable' }, { type: 'redirect' }],
    // Turn 3
    ['turn 3, incorrect -> reveal, no further hint', { turnNumber: 3, hintCount: 2 }, { type: 'reveal_solution', reason: 'turns_exhausted' }],
    ['turn 3, partial -> reveal', { turnNumber: 3, hintCount: 1, status: 'partial' }, { type: 'reveal_solution', reason: 'turns_exhausted' }],
    ['turn 3, help request -> reveal, not a hint', { turnNumber: 3, intent: 'help_request', hintCount: 0 }, { type: 'reveal_solution', reason: 'turns_exhausted' }],
    ['turn 3, correct -> summary', { turnNumber: 3, hintCount: 2, status: 'correct' }, { type: 'complete_correct' }],
    ['turn 3, empty -> redirect + close the run with the solution', { turnNumber: 3, intent: 'empty', status: 'not_applicable' }, { type: 'reveal_solution', reason: 'final_turn_redirect' }],
    ['turn 3, injection -> close the run with the solution', { turnNumber: 3, intent: 'prompt_injection', status: 'not_applicable' }, { type: 'reveal_solution', reason: 'final_turn_redirect' }],
    ['turn 3, solution request -> reveal', { turnNumber: 3, intent: 'solution_request', status: 'not_applicable' }, { type: 'reveal_solution', reason: 'solution_requested' }],
    // Defensive: a third hint can never be issued, even from an impossible state.
    ['never a third hint (impossible state hintCount=2 on turn 2)', { turnNumber: 2, hintCount: 2 }, { type: 'reveal_solution', reason: 'turns_exhausted' }],
  ];

  for (const [name, overrides, expected] of cases) {
    it(name, () => {
      assert.deepEqual(decideAction({ ...base, ...overrides }), expected);
    });
  }

  it('upholds every hard rule across ALL reachable-or-not input combinations', () => {
    const intents = ['attempt', 'help_request', 'empty', 'off_topic', 'unsupported_topic', 'prompt_injection', 'solution_request'];
    const statuses = ['correct', 'partial', 'incorrect', 'not_applicable'];
    let checked = 0;

    for (const turnNumber of [1, 2, 3]) {
      for (const hintCount of [0, 1, 2]) {
        for (const clarificationUsed of [true, false]) {
          for (const intent of intents) {
            for (const status of statuses) {
              for (const wantsClarification of [true, false]) {
                const decision = decideAction({ turnNumber, hintCount, clarificationUsed, intent, status, wantsClarification });
                checked += 1;
                const where = JSON.stringify({ turnNumber, hintCount, clarificationUsed, intent, status, wantsClarification });

                if (decision.type === 'hint') {
                  assert.ok(decision.level >= 1 && decision.level <= 2, `hint level out of range: ${where}`);
                  assert.equal(decision.level, hintCount + 1, `hint must be the NEXT level: ${where}`);
                  assert.ok(turnNumber < 3, `hint on the final turn: ${where}`);
                  assert.notEqual(status, 'correct', `hint for a correct answer: ${where}`);
                }
                if (decision.type === 'clarify') {
                  assert.equal(turnNumber, 1, `clarification after turn 1: ${where}`);
                  assert.equal(clarificationUsed, false, `second clarification: ${where}`);
                  assert.equal(intent, 'attempt', `clarification for a non-attempt: ${where}`);
                }
                if (turnNumber === 3) {
                  assert.ok(
                    decision.type === 'complete_correct' || decision.type === 'reveal_solution',
                    `final turn must end the run: ${where}`,
                  );
                }
                if (intent === 'prompt_injection' || intent === 'off_topic' || intent === 'empty') {
                  assert.notEqual(decision.type, 'hint', `redirect intent counted as a hint: ${where}`);
                  assert.notEqual(decision.type, 'complete_correct', `non-attempt marked correct: ${where}`);
                }
                if (decision.type === 'reveal_solution' && decision.reason === 'solution_requested') {
                  assert.equal(intent, 'solution_request', `reveal without a solution request: ${where}`);
                }
              }
            }
          }
        }
      }
    }
    assert.equal(checked, 3 * 3 * 2 * 7 * 4 * 2);
  });
});

describe('tutoring policy: permittedForTurn()', () => {
  it('offers hint 1 and a clarification on a fresh first turn', () => {
    assert.deepEqual(permittedForTurn({ turnNumber: 1, hintCount: 0, clarificationUsed: false }), {
      isFinalTurn: false,
      hintLevel: 1,
      clarificationAllowed: true,
    });
  });

  it('offers hint 2 on turn 2 after hint 1, and no clarification', () => {
    assert.deepEqual(permittedForTurn({ turnNumber: 2, hintCount: 1, clarificationUsed: false }), {
      isFinalTurn: false,
      hintLevel: 2,
      clarificationAllowed: false,
    });
  });

  it('offers hint 1 (not 2) on turn 2 when no hint was given yet', () => {
    assert.equal(permittedForTurn({ turnNumber: 2, hintCount: 0, clarificationUsed: true }).hintLevel, 1);
  });

  it('offers nothing but the reveal on the final turn', () => {
    assert.deepEqual(permittedForTurn({ turnNumber: 3, hintCount: 2, clarificationUsed: false }), {
      isFinalTurn: true,
      hintLevel: null,
      clarificationAllowed: false,
    });
  });
});

describe('understanding labels (computed in application logic)', () => {
  it('correct before any hint -> Demonstrated Understanding', () => {
    assert.equal(computeUnderstandingLabel({ solutionRevealed: false, hintCount: 0 }), UNDERSTANDING_LABELS.DEMONSTRATED);
  });

  it('correct after one or two hints -> Developing', () => {
    assert.equal(computeUnderstandingLabel({ solutionRevealed: false, hintCount: 1 }), UNDERSTANDING_LABELS.DEVELOPING);
    assert.equal(computeUnderstandingLabel({ solutionRevealed: false, hintCount: 2 }), UNDERSTANDING_LABELS.DEVELOPING);
  });

  it('needed the worked solution -> Getting Started, whatever the hints', () => {
    for (const hintCount of [0, 1, 2]) {
      assert.equal(computeUnderstandingLabel({ solutionRevealed: true, hintCount }), UNDERSTANDING_LABELS.GETTING_STARTED);
    }
  });

  it('has exactly the three required label strings', () => {
    assert.deepEqual(Object.values(UNDERSTANDING_LABELS).sort(), ['Demonstrated Understanding', 'Developing', 'Getting Started']);
  });
});

describe('SessionStore', () => {
  const makeStore = (overrides = {}) => {
    const clock = createFakeClock();
    return { clock, store: new SessionStore({ ttlMs: 60_000, now: clock.now, ...overrides }) };
  };

  it('creates runs with unique, unguessable ids and a fresh state', () => {
    const { store } = makeStore();
    const a = store.create();
    const b = store.create();
    assert.notEqual(a.id, b.id);
    assert.match(a.id, /^[0-9a-f-]{36}$/);
    assert.equal(a.turnCount, 0);
    assert.equal(a.hintCount, 0);
    assert.equal(a.clarificationUsed, false);
    assert.equal(a.status, 'in_progress');
  });

  it('distinguishes missing ids from expired ones, even after a purge', () => {
    const { store, clock } = makeStore();
    const run = store.create();
    assert.equal(store.find(run.id).state, 'active');
    assert.equal(store.find('nope').state, 'missing');

    clock.advance(60_001);
    assert.equal(store.find(run.id).state, 'expired');
    store.purgeExpired();
    assert.equal(store.find(run.id).state, 'expired');
    assert.equal(store.size, 0);
  });

  it('uses a sliding window: touching a run keeps it alive', () => {
    const { store, clock } = makeStore();
    const run = store.create();
    clock.advance(50_000);
    store.touch(run);
    clock.advance(50_000);
    assert.equal(store.find(run.id).state, 'active');
  });

  it('never expires a run while a turn is being processed', () => {
    const { store, clock } = makeStore();
    const run = store.create();
    run.processing = true;
    clock.advance(10 * 60_000);
    assert.equal(store.find(run.id).state, 'active');
  });

  it('refuses new runs at capacity with a clear 503 instead of growing without bound', () => {
    const { store } = makeStore({ maxActive: 2 });
    store.create();
    store.create();
    assert.throws(
      () => store.create(),
      (error) => error instanceof AppError && error.status === 503 && error.code === 'SERVER_BUSY',
    );
  });

  it('frees capacity when old runs expire', () => {
    const { store, clock } = makeStore({ maxActive: 1 });
    store.create();
    clock.advance(60_001);
    assert.doesNotThrow(() => store.create());
  });

  it('keeps the tombstone list bounded', () => {
    const { store, clock } = makeStore({ maxTombstones: 3 });
    const ids = [];
    for (let i = 0; i < 6; i += 1) ids.push(store.create().id);
    clock.advance(60_001);
    store.purgeExpired();
    const states = ids.map((id) => store.find(id).state);
    assert.equal(states.filter((s) => s === 'expired').length, 3);
  });

  it('reset() replaces the state under the same id', () => {
    const { store } = makeStore();
    const run = store.create();
    run.turnCount = 2;
    run.hintCount = 1;
    run.clarificationUsed = true;
    const fresh = store.reset(run.id);
    assert.equal(fresh.id, run.id);
    assert.equal(fresh.turnCount, 0);
    assert.equal(fresh.hintCount, 0);
    assert.equal(fresh.clarificationUsed, false);
    assert.equal(store.find(run.id).run, fresh);
  });
});
