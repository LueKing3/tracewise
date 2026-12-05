// Pure helpers for the array board. Nothing here talks to the backend or to an AI
// model. The board stays neutral for the whole run and only ever shows a trace
// that the run payload has legitimately made available once the run has ended.

// Textbook iterative binary search, recorded step by step.
export function deriveSearchTrace(array, target) {
  const rows = [];
  let low = 0;
  let high = array.length - 1;

  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const value = array[mid];
    rows.push({ iteration: rows.length + 1, low, high, mid, value });
    if (value === target) break;
    if (value < target) low = mid + 1;
    else high = mid - 1;
  }
  return rows;
}

/**
 * The trace the board may show for this run, or null.
 *   - Run still in progress: always null, so nothing can hint at the answer.
 *   - Solution revealed: the reference trace sent by the backend.
 *   - Completed with a correct answer: the backend sends no reference solution,
 *     and the learner has already demonstrated the full trace, so it is safe to
 *     recompute the same deterministic search from the public array and target.
 */
export function boardTraceFor(run) {
  const { completion } = run;
  if (!completion) return null;

  const reference = completion.solution?.trace;
  if (Array.isArray(reference) && reference.length > 0) {
    return {
      origin: 'reference',
      rows: reference.map(({ iteration, low, high, mid, value }) => ({ iteration, low, high, mid, value })),
    };
  }

  if (completion.reason === 'correct') {
    const { array, target } = run.conceptCard.practiceProblem;
    return { origin: 'learner', rows: deriveSearchTrace(array, target) };
  }

  return null;
}

// How one tile looks at one step of the trace.
export function tileStateAt(index, row, target) {
  if (!row) return 'idle';
  if (index < row.low || index > row.high) return 'out';
  if (index === row.mid) return row.value === target ? 'found' : 'probe';
  return 'in';
}

// The comparison made at this step and the boundary update that follows from it.
export function describeStep(row, target) {
  if (row.value === target) {
    return { compare: '=', outcome: `found at index ${row.mid}` };
  }
  if (row.value < target) {
    return { compare: '<', outcome: `low = ${row.mid + 1}` };
  }
  return { compare: '>', outcome: `high = ${row.mid - 1}` };
}
