import InstrumentMark from './InstrumentMark.jsx';

const LABEL_MEANING = {
  'Demonstrated Understanding': 'You traced the search correctly before needing any hint.',
  Developing: 'You reached a correct answer with the help of hints.',
  'Getting Started': 'The worked solution was needed this time. Compare it with your own reasoning.',
};

const LABEL_CLASS = {
  'Demonstrated Understanding': 'demonstrated',
  Developing: 'developing',
  'Getting Started': 'started',
};

function SourceNote({ source }) {
  if (!source) return null;
  if (source.mode === 'mock') {
    return <p className="source-note source-note--mock">MOCK AI — NOT GENERATIVE: this summary is rule-based test output.</p>;
  }
  if (source.mode === 'fallback') {
    return (
      <p className="source-note source-note--fallback">
        FALLBACK GUIDANCE: written by rules because the AI service was unavailable.
      </p>
    );
  }
  if (source.mode === 'system') {
    return <p className="source-note">Written by fixed rules because the AI service was unavailable.</p>;
  }
  return <p className="source-note">Written by {source.label}.</p>;
}

function WorkedSolution({ solution }) {
  const { result } = solution;

  return (
    <section className="solution" aria-labelledby="solution-title">
      <h3 id="solution-title">Worked solution</h3>
      <div className="table-scroll">
        <table className="solution__table">
          <caption className="sr-only">Binary Search trace for target {result.target}</caption>
          <thead>
            <tr>
              <th scope="col">Iteration</th>
              <th scope="col">Low</th>
              <th scope="col">High</th>
              <th scope="col">Mid</th>
              <th scope="col">Array[Mid]</th>
              <th scope="col">Decision</th>
            </tr>
          </thead>
          <tbody>
            {solution.trace.map((row) => (
              <tr key={row.iteration}>
                <td>{row.iteration}</td>
                <td>{row.low}</td>
                <td>{row.high}</td>
                <td>{row.mid}</td>
                <td>{row.value}</td>
                <td>{row.decision}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="solution__result">
        <li>Target: {result.target}</li>
        <li>Index: {result.index}</li>
        <li>Middle elements inspected: {result.middleElementsInspected}</li>
        <li>Search successful: {result.searchSuccessful ? 'Yes' : 'No'}</li>
      </ul>
      <ol className="solution__reasoning">
        {solution.reasoning.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </section>
  );
}

function Evidence({ evidence }) {
  if (evidence.basedOnTurn === null) {
    return <p>No attempt was submitted, so there was no work of yours to assess.</p>;
  }
  return (
    <div className="evidence">
      <div>
        <h4>What your answer showed (turn {evidence.basedOnTurn})</h4>
        <ul className="evidence__list evidence__list--ok">
          {evidence.demonstrated.length > 0 ? (
            evidence.demonstrated.map((item) => <li key={item.key}>{item.label}</li>)
          ) : (
            <li className="evidence__none">None of the core parts yet</li>
          )}
        </ul>
      </div>
      <div>
        <h4>Still missing</h4>
        <ul className="evidence__list evidence__list--missing">
          {evidence.missing.length > 0 ? (
            evidence.missing.map((item) => <li key={item.key}>{item.label}</li>)
          ) : (
            <li className="evidence__none">Nothing: every core part was shown</li>
          )}
        </ul>
      </div>
    </div>
  );
}

export default function CompletionPanel({ run, busy, onStartNewRun }) {
  const { completion } = run;

  return (
    <section id="run-summary" tabIndex={-1} className="panel completion" aria-labelledby="completion-title">
      <h2 id="completion-title">Run summary</h2>

      <div className={`label-badge label-badge--${LABEL_CLASS[completion.understandingLabel]}`}>
        <span className="label-badge__caption">Understanding</span>
        <span className="label-badge__value">{completion.understandingLabel}</span>
        <span className="label-badge__meaning">{LABEL_MEANING[completion.understandingLabel]}</span>
      </div>

      <h3>Why</h3>
      <p className="completion__explanation">{completion.explanation}</p>
      <Evidence evidence={completion.evidence} />

      {completion.solution && <WorkedSolution solution={completion.solution} />}

      <section className="next-step" aria-labelledby="next-step-title">
        <h3 id="next-step-title">Your next step</h3>
        <p>{completion.nextStep}</p>
      </section>
      <SourceNote source={completion.summarySource} />

      <button type="button" className="btn btn--primary" onClick={onStartNewRun} disabled={busy !== null}>
        <InstrumentMark name="reset" />
        {busy === 'resetting' ? 'Resetting…' : 'Start New Run'}
      </button>
    </section>
  );
}
