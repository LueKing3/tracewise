import { useId, useState } from 'react';
import InstrumentMark from './InstrumentMark.jsx';

// The Concept Card's learning notes as a compact, expandable reference. It is
// general Binary Search material served by the backend; it never contains the
// answer to the practice problem. Opening or closing it does not touch the draft.

// Sets complexity expressions such as O(log n) in the technical typeface.
function withNotation(text) {
  return text.split(/(O\([^)]*\))/g).map((part, index) =>
    index % 2 === 1 ? <code key={index}>{part}</code> : part,
  );
}

export default function ConceptReference({ card }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { learningObjective, learningNotes } = card;

  return (
    <section className={`reference${open ? ' reference--open' : ''}`}>
      <h3 className="reference__heading">
        <button
          type="button"
          className="reference__toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="reference__icon">
            <InstrumentMark name="book" />
          </span>
          <span className="reference__title">Concept reference</span>
          <span className="reference__meta">How Binary Search works</span>
          <span className="reference__chevron">
            <InstrumentMark name="chevron" />
          </span>
        </button>
      </h3>

      <div className="reference__panel" id={panelId} role="region" aria-label="Binary Search concept reference">
        <div className="reference__clip">
          <div className="reference__body">
            <p className="reference__objective">{learningObjective}</p>

            <div className="reference__columns">
              <div>
                <h4 className="eyebrow">Procedure</h4>
                {learningNotes.summary.map((line) => (
                  <p key={line} className="reference__lead">
                    {line}
                  </p>
                ))}
                <p className="reference__intro">{learningNotes.stepsIntro}</p>
                <ol className="reference__steps">
                  {learningNotes.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>

              <div>
                <h4 className="eyebrow">Key facts</h4>
                <ul className="reference__facts">
                  {learningNotes.importantConcepts.map((concept) => (
                    <li key={concept}>{withNotation(concept)}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
