import { useState } from 'react';
import { deriveSessionOutcomeLabel } from '../lib/learningHistory.js';
import AchievementSection from './AchievementSection.jsx';
import InstrumentMark from './InstrumentMark.jsx';

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function formatTimestamp(iso) {
  try {
    return DATE_FORMAT.format(new Date(iso));
  } catch {
    return iso;
  }
}

function MetricCard({ label, value, sublabel }) {
  return (
    <div className="history-metric">
      <dt className="history-metric__label">{label}</dt>
      <dd className="history-metric__value">{value}</dd>
      {sublabel && <dd className="history-metric__sub">{sublabel}</dd>}
    </div>
  );
}

function HistoryEntry({ session }) {
  const [expanded, setExpanded] = useState(false);
  const outcome = deriveSessionOutcomeLabel(session);
  const hasDetails = session.mistakeDetails.length > 0 || session.missingAreas.length > 0;
  const finalResult = session.understandingLabel ?? (session.completed ? 'Completed' : 'In progress');

  return (
    <li className="history-item">
      <div className="history-item__top">
        <div className="history-item__heading">
          <span className="history-item__time">{formatTimestamp(session.updatedAt)}</span>
          <h3 className="history-item__challenge">{session.challenge}</h3>
        </div>
        <span className={`history-pill history-pill--${outcome.tone}`}>{outcome.text}</span>
      </div>

      <dl className="history-item__facts">
        <div>
          <dt>Mistakes</dt>
          <dd>{session.mistakes}</dd>
        </div>
        <div>
          <dt>Hints used</dt>
          <dd>
            {session.hintsUsed} / {session.maxHints}
          </dd>
        </div>
        <div>
          <dt>Final result</dt>
          <dd className="history-item__result">{finalResult}</dd>
        </div>
      </dl>

      {hasDetails && (
        <div className="history-item__details-wrap">
          <button
            type="button"
            className="btn btn--quiet btn--small"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded ? 'Hide mistake breakdown' : 'View where mistakes happened'}
          </button>

          {expanded && (
            <div className="history-item__details">
              {session.missingAreas.length > 0 && (
                <div className="history-item__missing">
                  <span className="eyebrow">Criteria missed in final evaluation</span>
                  <ul>
                    {session.missingAreas.map((area) => (
                      <li key={area}>{area}</li>
                    ))}
                  </ul>
                </div>
              )}

              {session.mistakeDetails.length > 0 && (
                <div className="history-item__turns">
                  <span className="eyebrow">Attempts with mistakes</span>
                  <ol>
                    {session.mistakeDetails.map((item) => (
                      <li key={item.turn}>
                        <strong>Turn {item.turn}</strong> ({item.status})
                        {item.attemptExcerpt && <> — “{item.attemptExcerpt}”</>}
                        {item.tutorNote && <p className="history-item__note">{item.tutorNote}</p>}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export default function LearningHistoryPanel({ sessions, summary, onResetHistory }) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  const accuracyText = summary.accuracyPercent === null ? '—' : `${summary.accuracyPercent}%`;

  function handleConfirmReset() {
    onResetHistory();
    setConfirmingReset(false);
  }

  return (
    <section className="panel history" aria-labelledby="history-title">
      <div className="history__head">
        <div>
          <span className="eyebrow">
            Progress Log <i aria-hidden="true" /> Stored locally
          </span>
          <h2 id="history-title" className="history__title">
            Learning History &amp; Performance
          </h2>
        </div>

        <div className="history__controls">
          {confirmingReset ? (
            <div className="history__confirm" role="alertdialog" aria-label="Confirm learning history reset">
              <span>Clear saved history?</span>
              <button type="button" className="btn btn--key btn--small" onClick={handleConfirmReset}>
                Confirm Reset
              </button>
              <button
                type="button"
                className="btn btn--quiet btn--small"
                onClick={() => setConfirmingReset(false)}
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="btn btn--quiet btn--small"
              onClick={() => setConfirmingReset(true)}
              disabled={sessions.length === 0}
            >
              <InstrumentMark name="reset" />
              Reset History
            </button>
          )}
        </div>
      </div>

      <dl className="history-metrics" aria-label="Performance overview">
        <MetricCard label="Questions attempted" value={summary.questionsAttempted} sublabel="Active or finished runs" />
        <MetricCard label="Correct answers" value={summary.correctAnswers} sublabel="Verified traces" />
        <MetricCard label="Incorrect answers" value={summary.incorrectAnswers} sublabel="Incomplete / wrong traces" />
        <MetricCard label="Total mistakes" value={summary.totalMistakes} sublabel="Hint & concept requests excluded" />
        <MetricCard label="Accuracy" value={accuracyText} sublabel="Of evaluated answers" />
        <MetricCard label="Completed sessions" value={summary.completedSessions} sublabel="Finished runs" />
      </dl>

      {sessions.length === 0 ? (
        <div className="history__empty" role="status">
          <p>No learning activity recorded yet.</p>
          <span>
            Submit a trace attempt above to record accuracy, mistakes, hints used, and completed sessions on this
            browser.
          </span>
        </div>
      ) : (
        <ol className="history-list" aria-label="Previous learning sessions">
          {sessions.map((session) => (
            <HistoryEntry key={session.sessionKey} session={session} />
          ))}
        </ol>
      )}

      <AchievementSection summary={summary} />
    </section>
  );
}
