const STATUS_LABELS = {
  loading: 'Starting…',
  failed: 'Unavailable',
  in_progress: 'In progress',
  completed: 'Completed',
};

export default function Header({ phase, run }) {
  const state = phase === 'ready' && run ? run.status : phase;

  return (
    <header className="app-header">
      <div className="app-header__brand">
        <h1>TraceWise</h1>
        <p className="tagline">Teach, Don&apos;t Tell.</p>
      </div>
      <div className="app-header__status" aria-live="polite">
        <span className={`status status--${state}`}>
          Run status: <strong>{STATUS_LABELS[state]}</strong>
        </span>
        {run && (
          <span className="chip" title="The tutor currently answering you">
            Tutor: {run.provider.label}
          </span>
        )}
      </div>
    </header>
  );
}
