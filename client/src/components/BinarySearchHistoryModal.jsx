import { useEffect, useRef, useState } from 'react';
import img1946 from '../assets/history-1946-origins.jpg';
import img1960 from '../assets/history-1960-halving.jpg';
import imgScale from '../assets/history-modern-scale.jpg';
import InstrumentMark from './InstrumentMark.jsx';

const MILESTONES = [
  {
    year: '1946 · Origins',
    title: 'John Mauchly & Moore School Lectures',
    caption: 'Earliest published description—originally limited to lengths of 2ⁿ − 1.',
    image: img1946,
    alt: 'Illustration of a 1946 vacuum-tube computer console with brushed steel dials',
  },
  {
    year: '1960–1962 · Evolution',
    title: 'D. H. Lehmer & H. Bottenbruch',
    caption: 'Generalized to arrays of any size (1960) and streamlined loop comparisons (1962).',
    image: img1960,
    alt: 'Illustration of brushed metal array blocks split at the midpoint by a champagne-gold wedge',
  },
  {
    year: '1973–Today · Scale',
    title: 'Donald Knuth & Modern Indexing',
    caption: 'Chronicled in The Art of Computer Programming Vol. 3; now powers fast lookups everywhere.',
    image: imgScale,
    alt: 'Illustration of a luminous champagne-gold logarithmic binary search path through dark circuit nodes',
  },
];

export default function BinarySearchHistoryModal() {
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
    <>
      <div className="history-cue">
        <button
          ref={triggerRef}
          type="button"
          className="history-cue__btn"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span className="history-cue__icon" aria-hidden="true">
            <InstrumentMark name="compass" />
          </span>
          <span className="history-cue__text">Curious about the history of Binary Search?</span>
          <span className="history-cue__cta">Explore origins →</span>
        </button>
      </div>

      {open && (
        <div
          className="history-modal-backdrop"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) handleClose();
          }}
        >
          <section
            className="panel history-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="bs-history-title"
          >
            <header className="history-modal__head">
              <div>
                <span className="eyebrow">
                  Archive <i aria-hidden="true" /> Algorithm Origins
                </span>
                <h2 id="bs-history-title" className="history-modal__title">
                  The History of Binary Search
                </h2>
              </div>
              <button
                ref={closeRef}
                type="button"
                className="icon-btn"
                onClick={handleClose}
                aria-label="Close Binary Search history"
                title="Close"
              >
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
              </button>
            </header>

            <div className="history-modal__body">
              <p className="history-modal__story">
                John Mauchly first described binary search in his 1946 Moore School Lectures, though early
                versions only worked on lengths of 2<sup>n</sup> − 1. In 1960, Derrick Henry Lehmer
                generalized it to arrays of any size, Hermann Bottenbruch refined loop comparisons in
                1962, and Donald Knuth documented its full history in 1973.
              </p>

              <div className="history-modal__gallery">
                {MILESTONES.map((item) => (
                  <figure key={item.year} className="history-card">
                    <div className="history-card__media">
                      <img src={item.image} alt={item.alt} loading="lazy" />
                    </div>
                    <figcaption className="history-card__body">
                      <span className="history-card__year">{item.year}</span>
                      <h3 className="history-card__title">{item.title}</h3>
                      <p className="history-card__caption">{item.caption}</p>
                    </figcaption>
                  </figure>
                ))}
              </div>

              <div className="history-modal__importance">
                <span className="eyebrow">Why it became essential</span>
                <p>
                  By eliminating half of the remaining data on every comparison (<code>O(log n)</code>{' '}
                  time), binary search locates a target among one billion sorted records in roughly 30
                  steps—powering fast database indexes, dictionaries, and system lookups.
                </p>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
