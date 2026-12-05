import { useEffect, useRef, useState } from 'react';
import InstrumentMark from './InstrumentMark.jsx';

const canCopy = typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function';

// Copies text the app already holds (a tutor explanation, the worked solution)
// to the clipboard. It renders nothing where the Clipboard API is unavailable,
// and says so honestly when the browser refuses the write.
export default function CopyButton({ text, label = 'Copy', describe = 'Copy this text' }) {
  const [state, setState] = useState('idle'); // idle | copied | failed
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!canCopy) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('failed');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1800);
  }

  const caption = state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label;

  return (
    <button type="button" className="copy" data-state={state} onClick={copy} aria-label={describe}>
      <InstrumentMark name={state === 'copied' ? 'check' : 'copy'} />
      <span aria-live="polite">{caption}</span>
    </button>
  );
}
