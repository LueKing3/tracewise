import { useEffect, useRef, useState } from 'react';

export const LEARNING_RESOURCES = Object.freeze([
  {
    id: '01',
    title: 'Binary Search Algorithm – Theory + Code',
    description: 'Learn the fundamentals of Binary Search with examples, dry runs, and code.',
    url: 'https://youtu.be/TbbSJrY5GqQ?si=AhncWPR106pKxBXl',
  },
  {
    id: '02',
    title: "Beginner's Binary Search Tutorial",
    description: 'An additional explanation to help beginners understand the algorithm.',
    url: 'https://youtu.be/eVuPCG5eIr4?si=l3ZG76qCOazpabFq',
  },
  {
    id: '03',
    title: 'Binary Search Algorithm in 100 Seconds',
    description: 'A quick visual introduction to the core concept.',
    url: 'https://youtu.be/MFhxShGxHWc?si=REGFz0DF7q3ob8Ie',
  },
]);

function ResourcePlayIcon() {
  return (
    <svg
      className="resources-fab__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8.8 5.5 3.2-5.5 3.2V8.8Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      className="mark"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function ExternalArrowIcon() {
  return (
    <svg
      className="resource-card__arrow"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  );
}

export default function LearningResources() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    requestAnimationFrame(() => closeRef.current?.focus());

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
        requestAnimationFrame(() => triggerRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  function handleClose() {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  return (
    <div className="resources-root" data-open={open}>
      {open && (
        <section
          id="learning-resources-panel"
          className="panel resources-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="resources-title"
        >
          <header className="resources-panel__head">
            <div className="resources-panel__titles">
              <span className="eyebrow">
                Study Guide <i aria-hidden="true" /> Video Resources
              </span>
              <h2 id="resources-title" className="resources-panel__title">
                New to Binary Search? We&apos;ve got you covered.
              </h2>
              <p className="resources-panel__sub">
                Start with these handpicked resources and build your understanding step by step.
              </p>
            </div>
            <button
              ref={closeRef}
              type="button"
              className="icon-btn"
              onClick={handleClose}
              aria-label="Close Binary Search resources"
              title="Close"
            >
              <CloseIcon />
            </button>
          </header>

          <ul className="resources-list" aria-label="Binary Search YouTube resources">
            {LEARNING_RESOURCES.map((item) => (
              <li key={item.id}>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="resource-card"
                >
                  <span className="resource-card__index" aria-hidden="true">
                    {item.id}
                  </span>
                  <span className="resource-card__content">
                    <span className="resource-card__title">{item.title}</span>
                    <span className="resource-card__desc">{item.description}</span>
                  </span>
                  <ExternalArrowIcon />
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <button
        ref={triggerRef}
        type="button"
        className="resources-fab"
        aria-expanded={open}
        aria-controls="learning-resources-panel"
        aria-label={open ? 'Close Binary Search video resources' : 'Open Binary Search video resources'}
        title="Binary Search Video Resources"
        data-open={open}
        onClick={() => setOpen((current) => !current)}
      >
        <ResourcePlayIcon />
      </button>
    </div>
  );
}
