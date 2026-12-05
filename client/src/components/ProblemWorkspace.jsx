import ArrayBoard from './ArrayBoard.jsx';
import ConceptReference from './ConceptReference.jsx';
import InstrumentMark from './InstrumentMark.jsx';

// The learning console: the problem, the array board and the concept reference.
// It stays on screen for the whole run. It holds no answer field: the single
// answer draft lives in App and is edited in the tutor panel's composer.

// "Binary Search on a Sorted Array" reads better as a title plus a lighter tail.
function splitTitle(title) {
  const at = title.indexOf(' on ');
  return at === -1 ? [title, ''] : [title.slice(0, at), title.slice(at + 1)];
}

function TargetPlate({ value }) {
  return (
    <p className="target">
      <span className="target__label">Target</span> <span className="target__value">{value}</span>
    </p>
  );
}

function Criteria({ items }) {
  return (
    <section className="criteria" aria-labelledby="criteria-title">
      <h3 id="criteria-title" className="eyebrow">
        Your trace should show
      </h3>
      <ol className="criteria__list">
        {items.map((item, index) => (
          <li key={item}>
            <span className="criteria__no" aria-hidden="true">
              {String(index + 1).padStart(2, '0')}
            </span>
            {item}
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function ProblemWorkspace({ run, expanded, onToggleExpand }) {
  const card = run.conceptCard;
  const problem = card.practiceProblem;
  const [title, tail] = splitTitle(card.title);

  return (
    <section className="panel console" aria-labelledby="workspace-title">
      <div className="console__strip">
        <span className="eyebrow">
          Exercise 01 <i aria-hidden="true" /> Practice problem
        </span>
        <button
          type="button"
          className="icon-btn console__expand"
          aria-pressed={expanded}
          aria-label={expanded ? 'Restore the balanced layout' : 'Give the problem more space'}
          title={expanded ? 'Restore the balanced layout' : 'Give the problem more space'}
          onClick={onToggleExpand}
        >
          <InstrumentMark name={expanded ? 'collapse' : 'expand'} />
        </button>
      </div>

      <div className="console__head">
        <div className="console__intro">
          <h2 id="workspace-title" className="console__title">
            {title}
            {tail && <em> {tail}</em>}
          </h2>
          <p className="console__brief">
            Find the index of the target in the sorted array using binary search. Indices are zero-based.
          </p>
        </div>
        <TargetPlate value={problem.target} />
      </div>

      <ArrayBoard run={run} />
      <Criteria items={problem.mustDemonstrate} />
      <ConceptReference card={card} />
    </section>
  );
}
