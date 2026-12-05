import { useCallback, useEffect, useRef, useState } from 'react';
import { clearJournalNotes, loadJournalNotes, saveJournalNotes } from '../lib/learningJournal.js';

const SAVE_DEBOUNCE_MS = 350;
const PLACEHOLDER =
  'What did you learn today? What mistakes did you make? What would you like to remember? Write anything you wish to keep.';

function NotebookIcon() {
  return (
    <svg
      className="journal-fab__icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
      <path d="M9 8h7M9 12h7M9 16h4M3.5 8h3M3.5 12h3M3.5 16h3" />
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

export default function LearningJournal() {
  const initial = useRef(loadJournalNotes());
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => initial.current.text);
  const [saveState, setSaveState] = useState('saved'); // 'saved' | 'saving'
  const [confirmClear, setConfirmClear] = useState(false);

  const timerRef = useRef(null);
  const latestTextRef = useRef(text);
  const dirtyRef = useRef(false);
  const editorRef = useRef(null);

  latestTextRef.current = text;

  const flushSave = useCallback(() => {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    if (!dirtyRef.current) return;
    saveJournalNotes(latestTextRef.current);
    dirtyRef.current = false;
    setSaveState('saved');
  }, []);

  // Flush pending notes before tab unload/hide or unmount so edits are never lost.
  useEffect(() => {
    const onHide = () => flushSave();
    window.addEventListener('beforeunload', onHide);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.removeEventListener('beforeunload', onHide);
      document.removeEventListener('visibilitychange', onHide);
      flushSave();
    };
  }, [flushSave]);

  // Focus editor when opened and allow Escape to close cleanly.
  useEffect(() => {
    if (!open) return undefined;
    requestAnimationFrame(() => editorRef.current?.focus());
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        flushSave();
        setOpen(false);
        setConfirmClear(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, flushSave]);

  function handleChange(event) {
    const next = event.target.value;
    setText(next);
    setConfirmClear(false);
    dirtyRef.current = true;
    setSaveState('saving');
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      saveJournalNotes(next);
      dirtyRef.current = false;
      setSaveState('saved');
    }, SAVE_DEBOUNCE_MS);
  }

  function togglePanel() {
    if (open) {
      flushSave();
      setConfirmClear(false);
      setOpen(false);
    } else {
      setOpen(true);
    }
  }

  function handleConfirmClear() {
    clearTimeout(timerRef.current);
    timerRef.current = null;
    dirtyRef.current = false;
    clearJournalNotes();
    setText('');
    setSaveState('saved');
    setConfirmClear(false);
    requestAnimationFrame(() => editorRef.current?.focus());
  }

  const hasContent = text.length > 0;
  const statusLabel =
    saveState === 'saving'
      ? 'Saving…'
      : hasContent
        ? 'All changes saved'
        : 'All changes saved · empty';

  return (
    <div className="journal-root">
      {open && (
        <section
          id="learning-journal-panel"
          className="panel journal-panel"
          role="dialog"
          aria-modal="false"
          aria-labelledby="journal-title"
        >
          <header className="journal-panel__head">
            <div className="journal-panel__titles">
              <span className="eyebrow">
                Personal Notes <i aria-hidden="true" /> Local
              </span>
              <h2 id="journal-title" className="journal-panel__title">
                Your Learning Journal
              </h2>
              <p className="journal-panel__sub">Write your experience. Capture your learning.</p>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={togglePanel}
              aria-label="Close Your Learning Journal"
              title="Close"
            >
              <CloseIcon />
            </button>
          </header>

          <div className="journal-panel__well">
            <label htmlFor="journal-editor" className="sr-only">
              Learning journal notes
            </label>
            <textarea
              id="journal-editor"
              ref={editorRef}
              value={text}
              onChange={handleChange}
              placeholder={PLACEHOLDER}
              rows={7}
            />
          </div>

          <footer className="journal-panel__foot">
            <span className="journal-panel__status" role="status" data-state={saveState}>
              <i aria-hidden="true" />
              {statusLabel}
            </span>

            <div className="journal-panel__actions">
              {confirmClear ? (
                <div className="journal-panel__confirm" role="alertdialog" aria-label="Confirm clearing notes">
                  <span>Clear notes?</span>
                  <button type="button" className="btn btn--key btn--small" onClick={handleConfirmClear}>
                    Confirm
                  </button>
                  <button
                    type="button"
                    className="btn btn--quiet btn--small"
                    onClick={() => setConfirmClear(false)}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn--quiet btn--small"
                  onClick={() => setConfirmClear(true)}
                  disabled={!hasContent}
                >
                  Clear Notes
                </button>
              )}
            </div>
          </footer>
        </section>
      )}

      <button
        type="button"
        className="journal-fab"
        aria-expanded={open}
        aria-controls="learning-journal-panel"
        aria-label={open ? 'Close Your Learning Journal' : 'Open Your Learning Journal'}
        title="Your Learning Journal"
        data-open={open}
        data-has-notes={hasContent}
        onClick={togglePanel}
      >
        <NotebookIcon />
      </button>
    </div>
  );
}
