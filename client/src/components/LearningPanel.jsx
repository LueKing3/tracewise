import { useState } from 'react';

// Notes start open on wide screens and collapsed on phones, so the tutor stays
// within reach on a small display.
const startsOpen = () => typeof window !== 'undefined' && window.matchMedia('(min-width: 960px)').matches;

export default function LearningPanel({ card }) {
  const [open, setOpen] = useState(startsOpen);
  const { learningObjective, learningNotes } = card;

  return (
    <section className="card learning" aria-labelledby="learning-title">
      <h2 id="learning-title">Learning objective</h2>
      <p>{learningObjective}</p>

      <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>Binary Search notes</summary>
        <div className="notes">
          {learningNotes.summary.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>
            <strong>{learningNotes.stepsIntro}</strong>
          </p>
          <ol>
            {learningNotes.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p>
            <strong>Important concepts</strong>
          </p>
          <ul>
            {learningNotes.importantConcepts.map((concept) => (
              <li key={concept}>{concept}</li>
            ))}
          </ul>
        </div>
      </details>
    </section>
  );
}
