// The practice problem stays on screen for the whole run (sticky), so the learner
// never has to scroll back to see the array, its indices or the target.
// The answer cell is deliberately NOT highlighted: that would give the answer away.

export default function PracticeProblem({ problem }) {
  const { array, target, mustDemonstrate } = problem;

  return (
    <section className="card problem" aria-labelledby="problem-title">
      <div className="problem__head">
        <h2 id="problem-title">Practice problem</h2>
        <p className="problem__target">
          Target: <strong>{target}</strong>
        </p>
      </div>

      <ol className="array" aria-label={`Sorted array of ${array.length} values with their indices`}>
        {array.map((value, index) => (
          <li key={index} className="array__cell" aria-label={`Index ${index}, value ${value}`}>
            <span className="array__value">{value}</span>
            <span className="array__index" aria-hidden="true">
              {index}
            </span>
          </li>
        ))}
      </ol>
      <p className="array__legend">Top: value. Bottom: index (indexing starts at 0).</p>

      <details className="problem__details">
        <summary>What your answer should show</summary>
        <ul>
          {mustDemonstrate.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </details>
    </section>
  );
}
