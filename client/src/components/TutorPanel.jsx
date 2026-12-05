import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { guideStatusText, resolveGuideState } from '../lib/guideState.js';
import CopyButton from './CopyButton.jsx';
import InstrumentMark from './InstrumentMark.jsx';
import TutorGuide from './TutorGuide.jsx';

// The tutor panel: the guide, an editorial transcript of the run, and the one
// place where the learner writes an answer. Everything shown here comes from
// the run the backend returned; the panel never invents a reply or a counter.

const SPEAKING_MS = 2600;
const MAX_INPUT_HEIGHT = 220;

const prefersCoarsePointer = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

// How each tutor message type is presented. The types are the backend's own.
function describeTutorMessage(message, limits) {
  switch (message.type) {
    case 'hint':
      return { kicker: `Hint ${message.hintLevel} of ${limits.maxHints}`, icon: 'lamp' };
    case 'concept_explanation':
      return { kicker: 'Concept explanation', note: 'Not counted as a hint', icon: 'book' };
    case 'clarification':
      return { kicker: 'Clarifying question', note: 'Not counted as a hint', icon: 'question' };
    case 'redirect':
      return { kicker: "Let's refocus", icon: 'compass' };
    case 'completion':
      return { kicker: 'Run complete', icon: 'done' };
    default:
      return { kicker: 'Tutor', icon: 'dial' };
  }
}

function SourceTag({ source }) {
  if (!source || source.mode === 'system') return null;
  if (source.mode === 'mock') return <span className="source source--mock">Mock AI — not generative</span>;
  if (source.mode === 'fallback') return <span className="source source--fallback">Fallback guidance</span>;
  return <span className="source">{source.label}</span>;
}

function LearnerEntry({ message, limits }) {
  if (message.type === 'show_solution') {
    return (
      <li className="entry entry--event">
        <span className="entry__mark" aria-hidden="true">
          <InstrumentMark name="reveal" />
        </span>
        <div className="entry__main">
          <p className="entry__kicker">
            Turn {message.turn} <i aria-hidden="true" /> You asked for the worked solution
          </p>
        </div>
      </li>
    );
  }

  return (
    <li className="entry entry--learner">
      <span className="entry__mark entry__mark--turn" aria-hidden="true">
        {String(message.turn).padStart(2, '0')}
      </span>
      <div className="entry__main">
        <p className="entry__kicker">
          Your attempt <i aria-hidden="true" /> Turn {message.turn} of {limits.maxTurns}
        </p>
        <blockquote className="entry__quote">
          {message.content === '' ? <em>(empty message)</em> : message.content}
        </blockquote>
      </div>
    </li>
  );
}

function TutorEntry({ message, limits }) {
  const { kicker, note, icon } = describeTutorMessage(message, limits);

  return (
    <li className={`entry entry--tutor entry--${message.type}`}>
      <span className="entry__mark" aria-hidden="true">
        <InstrumentMark name={icon} />
      </span>
      <div className="entry__main">
        <div className="entry__meta">
          <p className="entry__kicker">
            <span className="sr-only">Tutor: </span>
            {kicker}
            {message.type === 'hint' && (
              <span className="entry__level" aria-hidden="true">
                {Array.from({ length: limits.maxHints }, (_, index) => (
                  <i key={index} className={index < message.hintLevel ? 'on' : undefined} />
                ))}
              </span>
            )}
            {note && <span className="entry__note">{note}</span>}
          </p>
          <CopyButton text={message.content} describe={`Copy this ${kicker.toLowerCase()} text`} />
        </div>
        <p className="entry__text">{message.content}</p>
        <SourceTag source={message.source} />
      </div>
    </li>
  );
}

function Welcome({ run, guideState }) {
  const { target } = run.conceptCard.practiceProblem;
  return (
    <li className="welcome">
      <TutorGuide state={guideState} size="lg" />
      <p className="welcome__motto">Teach, don’t tell.</p>
      <p className="welcome__text">
        Trace the search for <b>{target}</b> in your own words. You have {run.limits.maxTurns} turns, so show your full
        reasoning in each answer. I will guide you with questions and hints, not the answer.
      </p>
    </li>
  );
}

function Thinking({ revealing }) {
  return (
    <li className="entry entry--thinking" aria-hidden="true">
      <span className="entry__mark">
        <span className="thinking__ring" />
      </span>
      <div className="entry__main">
        <p className="entry__kicker">{revealing ? 'Preparing the worked solution…' : 'Thinking through your response…'}</p>
        <span className="thinking__bars">
          <i />
          <i />
          <i />
        </span>
      </div>
    </li>
  );
}

function understandingStatus(run) {
  const label = run.completion?.understandingLabel ?? run.understandingLabel;
  return label ? { text: label, settled: true } : { text: 'Assessment pending', settled: false };
}

export default function TutorPanel({ run, busy, error, draft, onDraftChange, onSubmit, expanded, onToggleExpand }) {
  const logRef = useRef(null);
  const endRef = useRef(null);
  const inputRef = useRef(null);
  const seenMessages = useRef(run.messages.length);
  const [composing, setComposing] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const { limits, progress, messages } = run;
  const completed = run.status === 'completed';
  const thinking = busy === 'submitting' || busy === 'revealing';
  const locked = completed || busy !== null;
  const canSubmit = !locked && draft.trim() !== '';
  const finalTurn = progress.turnsRemaining === 1;

  const guideState = resolveGuideState({ run, busy, error, composing });
  const statusText = guideStatusText(guideState, { run, busy });
  const understanding = understandingStatus(run);

  // "Explaining": a short cue right after a tutor reply genuinely arrives.
  useEffect(() => {
    const previous = seenMessages.current;
    seenMessages.current = messages.length;
    if (messages.length <= previous || messages[messages.length - 1].role !== 'tutor') return undefined;
    setSpeaking(true);
    const timer = setTimeout(() => setSpeaking(false), SPEAKING_MS);
    return () => clearTimeout(timer);
  }, [messages]);

  // Keep the newest entry in view, without moving the rest of the page on desktop.
  const firstScroll = useRef(true);
  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const instant = firstScroll.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (log.scrollHeight > log.clientHeight + 1) {
      log.scrollTo({ top: log.scrollHeight, behavior: instant ? 'auto' : 'smooth' });
    } else if (!firstScroll.current && (messages.length > 0 || thinking)) {
      endRef.current?.scrollIntoView({ block: 'nearest', behavior: instant ? 'auto' : 'smooth' });
    }
    firstScroll.current = false;
  }, [messages.length, thinking]);

  // The answer field grows with its content, up to a limit.
  useLayoutEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, MAX_INPUT_HEIGHT)}px`;
  }, [draft, completed]);

  async function send() {
    if (!canSubmit) return;
    const sent = await onSubmit(draft);
    // Hand the keyboard back for the next attempt (not on touch: it would open the keyboard).
    if (sent && !prefersCoarsePointer()) requestAnimationFrame(() => inputRef.current?.focus());
  }

  function handleSubmit(event) {
    event.preventDefault();
    send();
  }

  // Enter submits; Shift+Enter adds a line. On touch keyboards Enter stays a line break.
  function handleKeyDown(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.altKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    const withModifier = event.metaKey || event.ctrlKey;
    if (!withModifier && prefersCoarsePointer()) return;
    event.preventDefault();
    send();
  }

  function viewSummary() {
    const summary = document.getElementById('run-summary');
    if (!summary) return;
    const instant = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    summary.scrollIntoView({ block: 'start', behavior: instant ? 'auto' : 'smooth' });
    summary.focus({ preventScroll: true });
  }

  return (
    <section className="panel tutor" aria-labelledby="tutor-title" aria-busy={thinking}>
      <header className="tutor__head">
        <TutorGuide state={guideState} speaking={speaking} size="sm" />
        <div className="tutor__id">
          <h2 id="tutor-title" className="tutor__title">
            TraceWise Tutor
          </h2>
          <p className="tutor__status" role="status" data-state={guideState}>
            {statusText}
          </p>
        </div>
        <button
          type="button"
          className="icon-btn"
          aria-pressed={expanded}
          aria-label={expanded ? 'Restore the balanced layout' : 'Give the tutor more space'}
          title={expanded ? 'Restore the balanced layout' : 'Give the tutor more space'}
          onClick={onToggleExpand}
        >
          <InstrumentMark name={expanded ? 'collapse' : 'expand'} />
        </button>
      </header>

      <p className="tutor__assess" data-settled={understanding.settled}>
        <span className="eyebrow">Understanding</span>
        <span className="tutor__assess-value">
          <i aria-hidden="true" />
          {understanding.text}
        </span>
      </p>

      <ol className="log" ref={logRef} role="log" aria-label="Conversation with the tutor" tabIndex={0}>
        {messages.length === 0 && !thinking && <Welcome run={run} guideState={guideState} />}
        {messages.map((message) =>
          message.role === 'tutor' ? (
            <TutorEntry key={message.id} message={message} limits={limits} />
          ) : (
            <LearnerEntry key={message.id} message={message} limits={limits} />
          ),
        )}
        {thinking && <Thinking revealing={busy === 'revealing'} />}
        <li ref={endRef} className="log__end" aria-hidden="true" />
      </ol>

      {completed ? (
        <footer className="tutor__done">
          <p>This run is complete. Your summary is ready.</p>
          <button type="button" className="btn btn--key btn--small" onClick={viewSummary}>
            <InstrumentMark name="done" />
            View run summary
          </button>
        </footer>
      ) : (
        <form className="composer" onSubmit={handleSubmit}>
          <div className="composer__top">
            <label className="eyebrow" htmlFor="answer">
              Your reasoning
            </label>
            <span className="composer__turn" data-final={finalTurn}>
              {finalTurn ? 'Final turn' : `Turn ${progress.turnCount + 1} of ${limits.maxTurns}`}
            </span>
          </div>

          <div className="composer__well">
            <textarea
              id="answer"
              ref={inputRef}
              rows={3}
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={handleKeyDown}
              onFocus={() => setComposing(true)}
              onBlur={() => setComposing(false)}
              maxLength={limits.maxMessageLength}
              disabled={locked}
              placeholder="Explain your reasoning"
              aria-describedby="answer-help"
              enterKeyHint="enter"
            />
            <div className="composer__foot">
              <span className="composer__count">
                {draft.length} / {limits.maxMessageLength}
              </span>
              <span className="composer__keys">
                <kbd>Enter</kbd> submit <i aria-hidden="true" /> <kbd>Shift</kbd>
                <kbd>Enter</kbd> new line
              </span>
            </div>
          </div>

          <div className="composer__actions">
            <p id="answer-help" className="composer__note">
              Every submission uses one of your {limits.maxTurns} turns.
            </p>
            <button type="submit" className="btn btn--primary" disabled={!canSubmit}>
              {busy === 'submitting' ? 'Submitting…' : 'Submit Attempt'}
              <InstrumentMark name="send" />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
