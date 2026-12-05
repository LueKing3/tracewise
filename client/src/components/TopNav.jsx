import InstrumentMark from './InstrumentMark.jsx';
import ProgressPanel from './ProgressPanel.jsx';

export default function TopNav({ run, phase, busy, onShowSolution, onStartNewRun }) {
  const completed = run?.status === 'completed';
  const disabled = !run || busy !== null || phase !== 'ready';
  const resetting = busy === 'resetting';
  const revealing = busy === 'revealing';
  const submitting = busy === 'submitting';

  return (
    <header className="topnav" role="banner">
      <div className="topnav__brand">
        <div className="topnav__logo">TraceWise</div>
        <div className="topnav__context">
          {run?.conceptCard?.title ? `${run.conceptCard.title} · Practice 01` : 'Binary Search · Practice 01'}
        </div>
      </div>

      {run ? <ProgressPanel run={run} /> : <div aria-hidden="true" />}

      <div className="topnav__actions">
        <button
          type="button"
          className="btn btn--key"
          onClick={onShowSolution}
          disabled={disabled || completed}
          title={completed ? 'This run is already complete' : 'Reveal the worked solution and end the run'}
        >
          <InstrumentMark name="reveal" />
          {revealing ? 'Revealing…' : submitting ? 'Working…' : 'Show Solution'}
        </button>
        <button
          type="button"
          className="btn btn--quiet"
          onClick={onStartNewRun}
          disabled={busy !== null || phase === 'loading'}
        >
          <InstrumentMark name="reset" />
          {resetting ? 'Resetting…' : 'New Run'}
        </button>
      </div>
    </header>
  );
}
