function Meter({ label, used, limit }) {
  return (
    <div className="meter">
      <dt>{label}</dt>
      <dd>{used}<span> / {limit}</span></dd>
      <dd className="meter__scale" aria-hidden="true">
        {Array.from({ length: limit }, (_, i) => <i className={i < used ? 'charged' : ''} key={i} />)}
      </dd>
    </div>
  );
}

export default function ProgressPanel({ run }) {
  const { progress, limits } = run;
  return (
    <dl className="meters" aria-label="Run progress" aria-live="polite">
      <Meter label="Turn" used={progress.turnCount} limit={limits.maxTurns} />
      <Meter label="Hints" used={progress.hintCount} limit={limits.maxHints} />
      <Meter label="Clarifications" used={Number(progress.clarificationUsed)} limit={limits.maxClarifications} />
    </dl>
  );
}
