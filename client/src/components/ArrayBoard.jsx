import { useMemo } from 'react';
import { useReducedMotion } from '../hooks/useReducedMotion.js';
import { usePointerTilt } from '../hooks/usePointerTilt.js';
import { useTraceReplay } from '../hooks/useTraceReplay.js';
import { boardTraceFor, describeStep, tileStateAt } from '../lib/searchTrace.js';
import InstrumentMark from './InstrumentMark.jsx';

// The array as a machined tray of metal tiles, built with real CSS 3D: every
// tile has a top, a front and two side faces and stands on the tray floor.
//
// While the run is in progress the board is deliberately neutral: no midpoint,
// no eliminated range, nothing that could give the answer away. Once the run
// has ended it plays back the trace the run made available (see boardTraceFor).

const STATE_WORDS = {
  out: 'outside the search range',
  in: 'inside the search range',
  probe: 'the middle element being inspected',
  found: 'the target, found here',
};

function Tile({ value, index, state, order }) {
  const described = STATE_WORDS[state];
  return (
    <li
      className={`tile tile--${state}`}
      style={{ '--i': index }}
      aria-label={`Index ${index}, value ${value}${described ? `, ${described}` : ''}`}
    >
      <span className="tile__shadow" aria-hidden="true" />
      <span className="tile__block" aria-hidden="true">
        <span className="tile__top">
          <span className="tile__value">{value}</span>
          {order !== null && <span className="tile__order">{order}</span>}
        </span>
        <span className="tile__front" />
        <span className="tile__side tile__side--l" />
        <span className="tile__side tile__side--r" />
      </span>
      <span className="tile__index" aria-hidden="true">
        {index}
      </span>
    </li>
  );
}

function Readout({ row, target, total, origin }) {
  if (!row) {
    return (
      <p className="board__readout">
        <span>Trace the search in your own words.</span>
        <span className="board__readout-dim">The board stays neutral until the run ends.</span>
      </p>
    );
  }

  const { compare, outcome } = describeStep(row, target);
  return (
    <p className="board__readout" aria-live="polite">
      <b>
        Iteration {row.iteration} of {total}
      </b>
      <span>
        low = {row.low}, high = {row.high}
      </span>
      <span>
        mid = ⌊({row.low} + {row.high}) / 2⌋ = {row.mid}
      </span>
      <span>
        array[{row.mid}] = {row.value} {compare} {target} → <b>{outcome}</b>
      </span>
      <span className="board__readout-dim">
        {origin === 'reference' ? 'Reference solution' : 'The search you traced'}
      </span>
    </p>
  );
}

export default function ArrayBoard({ run }) {
  const { array, target } = run.conceptCard.practiceProblem;
  const reducedMotion = useReducedMotion();
  const trace = useMemo(() => boardTraceFor(run), [run]);
  const rows = trace?.rows ?? null;
  const { step, playing, replay, goTo } = useTraceReplay(rows, { reducedMotion });
  const stageRef = usePointerTilt({ disabled: reducedMotion });

  const row = rows && step >= 0 && step < rows.length ? rows[step] : null;
  // Inspection order of the middle elements seen so far: index -> 1, 2, 3…
  const inspected = new Map();
  if (rows && row) {
    rows.slice(0, step + 1).forEach((seen, position) => inspected.set(seen.mid, position + 1));
  }

  const slabStyle = { '--n': array.length };
  if (row) {
    slabStyle['--low'] = row.low;
    slabStyle['--high'] = row.high;
  }

  return (
    <div className="board" data-live={row ? 'true' : 'false'}>
      <div className="board__bar">
        <span className="eyebrow">
          Array board <i aria-hidden="true" /> {array.length} values
        </span>
        {rows && (
          <div className="board__controls">
            <ol className="stepper" aria-label="Search iterations">
              {rows.map((item, position) => (
                <li key={item.iteration}>
                  <button
                    type="button"
                    className="stepper__pip"
                    aria-current={position === step ? 'step' : undefined}
                    aria-label={`Show iteration ${item.iteration}`}
                    onClick={() => goTo(position)}
                  >
                    {item.iteration}
                  </button>
                </li>
              ))}
            </ol>
            <button type="button" className="btn btn--quiet btn--small" onClick={replay} disabled={playing}>
              <InstrumentMark name="replay" />
              {playing ? 'Playing…' : 'Replay trace'}
            </button>
          </div>
        )}
      </div>

      <div className="board__stage" ref={stageRef}>
        <div className="board__slab" style={slabStyle}>
          <div className="board__plate" aria-hidden="true">
            <span>Sorted · ascending</span>
            <span>
              Index 0 – {array.length - 1}
            </span>
          </div>

          <div className="board__well">
            <ol className="tiles" aria-label={`Sorted array of ${array.length} values with their indices`}>
              {array.map((value, index) => (
                <Tile
                  key={index}
                  value={value}
                  index={index}
                  state={tileStateAt(index, row, target)}
                  order={inspected.get(index) ?? null}
                />
              ))}
            </ol>
            {row && (
              <div className="rail" data-single={row.low === row.high ? 'true' : 'false'} aria-hidden="true">
                <span className="rail__range">
                  {row.low === row.high ? (
                    <i>low = high</i>
                  ) : (
                    <>
                      <i>low</i>
                      <i>high</i>
                    </>
                  )}
                </span>
              </div>
            )}
          </div>

          <span className="board__front" aria-hidden="true" />
        </div>
      </div>

      <Readout row={row} target={target} total={rows?.length ?? 0} origin={trace?.origin} />
    </div>
  );
}
