import { useEffect, useState } from 'react';
import { evaluateAchievements, loadDisplayName, saveDisplayName } from '../lib/achievements.js';
import { renderAchievementCardBlob, triggerPngDownload } from '../lib/achievementCard.js';
import AchievementBadgeEmblem from './AchievementBadgeEmblem.jsx';
import InstrumentMark from './InstrumentMark.jsx';

export default function AchievementSection({ summary }) {
  const { tiers, unlockedCount, currentBadge, nextBadge } = evaluateAchievements(summary);
  const [displayName, setDisplayName] = useState(() => loadDisplayName());
  const [selectedTierId, setSelectedTierId] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [cardBlob, setCardBlob] = useState(null);
  const [busyCard, setBusyCard] = useState(false);
  const [shareStatus, setShareStatus] = useState('');

  const activeTier =
    tiers.find((t) => t.id === selectedTierId && t.unlocked) ?? currentBadge ?? null;

  useEffect(() => {
    saveDisplayName(displayName);
  }, [displayName]);

  // Clean up previous blob URL on unmount or replacement
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Keep preview synced if open and name/summary/tier updates
  useEffect(() => {
    if (!previewOpen || !activeTier) return undefined;
    let cancelled = false;
    renderAchievementCardBlob({ tier: activeTier, summary, displayName })
      .then((blob) => {
        if (cancelled) return;
        const nextUrl = URL.createObjectURL(blob);
        setCardBlob(blob);
        setPreviewUrl(nextUrl);
      })
      .catch(() => {
        // ignore background preview refresh error
      });
    return () => {
      cancelled = true;
    };
  }, [previewOpen, activeTier, displayName, summary]);

  async function ensureCard(tier, { openPreview = false } = {}) {
    setBusyCard(true);
    setShareStatus('');
    try {
      const blob = await renderAchievementCardBlob({ tier, summary, displayName });
      const url = URL.createObjectURL(blob);
      setCardBlob(blob);
      setPreviewUrl(url);
      setSelectedTierId(tier.id);
      if (openPreview) setPreviewOpen(true);
      return blob;
    } finally {
      setBusyCard(false);
    }
  }

  async function handleDownload(tier) {
    try {
      const blob = await ensureCard(tier);
      triggerPngDownload(blob, `tracewise-${tier.id}-achievement.png`);
      setShareStatus(`${tier.tierLabel} achievement card downloaded as PNG.`);
    } catch {
      setShareStatus('Could not generate the achievement image in this browser.');
    }
  }

  async function handleShare(tier) {
    try {
      const blob = await ensureCard(tier);
      const filename = `tracewise-${tier.id}-achievement.png`;
      const file = typeof File !== 'undefined' ? new File([blob], filename, { type: 'image/png' }) : null;
      const shareText = `I unlocked the ${tier.tierLabel} — ${tier.title} badge in TraceWise (${summary.completedSessions} completed sessions${summary.accuracyPercent !== null ? `, ${summary.accuracyPercent}% accuracy` : ''}).`;

      if (file && typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `TraceWise ${tier.tierLabel} Achievement`,
          text: shareText,
          files: [file],
        });
        setShareStatus('Shared via your device share sheet.');
        return;
      }

      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `TraceWise ${tier.tierLabel} Achievement`,
          text: shareText,
        });
        triggerPngDownload(blob, filename);
        setShareStatus('Shared summary and downloaded the PNG card.');
        return;
      }

      // Fallback: download PNG and copy share text if Clipboard API is available
      triggerPngDownload(blob, filename);
      if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
        try {
          await navigator.clipboard.writeText(shareText);
          setShareStatus('Native share unavailable here — PNG downloaded and caption copied to clipboard.');
          return;
        } catch {
          // fall through to download-only message
        }
      }
      setShareStatus('Native share unavailable here — PNG downloaded so you can share it directly.');
    } catch (error) {
      if (error?.name === 'AbortError') {
        setShareStatus('Share cancelled.');
      } else {
        setShareStatus('Could not complete sharing; try Download PNG instead.');
      }
    }
  }

  return (
    <section className="achievements" aria-labelledby="achievements-title">
      <div className="achievements__head">
        <div>
          <span className="eyebrow">
            Milestones <i aria-hidden="true" /> {unlockedCount} of {tiers.length} unlocked
          </span>
          <h3 id="achievements-title" className="achievements__title">
            Achievement Badges
          </h3>
        </div>

        {currentBadge ? (
          <div className={`achievement-current achievement-current--${currentBadge.id}`}>
            <span className="achievement-current__kicker">Current badge</span>
            <strong>
              {currentBadge.tierLabel} — {currentBadge.title}
            </strong>
          </div>
        ) : (
          <div className="achievement-current achievement-current--none">
            <span className="achievement-current__kicker">Current badge</span>
            <strong>None unlocked yet</strong>
          </div>
        )}
      </div>

      {nextBadge ? (
        <div className="achievement-next">
          <div className="achievement-next__top">
            <span>
              Next badge: <strong>{nextBadge.tierLabel} — {nextBadge.title}</strong>
            </span>
            <span className="achievement-next__pct">{nextBadge.progress.percent}%</span>
          </div>
          <div className="achievement-next__bar" aria-hidden="true">
            <i style={{ width: `${nextBadge.progress.percent}%` }} />
          </div>
          <ul className="achievement-next__reqs">
            {nextBadge.progress.requirements.map((req) => (
              <li key={req.label} data-met={req.met}>
                {req.text}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="achievement-next achievement-next--done">
          <span>All TraceWise achievement badges unlocked — Mastery achieved.</span>
        </div>
      )}

      <ol className="achievement-grid" aria-label="Achievement tiers">
        {tiers.map((tier) => (
          <li
            key={tier.id}
            className={`badge-card badge-card--${tier.id}`}
            data-unlocked={tier.unlocked}
          >
            <div className="badge-card__top">
              <AchievementBadgeEmblem tier={tier.id} unlocked={tier.unlocked} />
              <div>
                <span className="badge-card__tier">{tier.tierLabel}</span>
                <h4 className="badge-card__name">{tier.title}</h4>
              </div>
              <span className="badge-card__state">
                {tier.unlocked ? 'Unlocked' : 'Locked'}
              </span>
            </div>

            <p className="badge-card__req">{tier.requirementText}</p>

            {!tier.unlocked ? (
              <ul className="badge-card__progress">
                {tier.progress.requirements.map((req) => (
                  <li key={req.label} data-met={req.met}>
                    {req.text}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="badge-card__actions">
                <button
                  type="button"
                  className="btn btn--key btn--small"
                  disabled={busyCard}
                  onClick={() => handleShare(tier)}
                >
                  <InstrumentMark name="send" />
                  Share
                </button>
                <button
                  type="button"
                  className="btn btn--quiet btn--small"
                  disabled={busyCard}
                  onClick={() => handleDownload(tier)}
                >
                  Download PNG
                </button>
                <button
                  type="button"
                  className="btn btn--quiet btn--small"
                  disabled={busyCard}
                  onClick={() => {
                    if (previewOpen && activeTier?.id === tier.id) {
                      setPreviewOpen(false);
                    } else {
                      ensureCard(tier, { openPreview: true });
                    }
                  }}
                >
                  {previewOpen && activeTier?.id === tier.id ? 'Hide Card' : 'Preview'}
                </button>
              </div>
            )}
          </li>
        ))}
      </ol>

      {unlockedCount > 0 && (
        <div className="achievement-card-options">
          <label className="achievement-name">
            <span className="eyebrow">Display name on certificate (optional)</span>
            <input
              type="text"
              maxLength={48}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              placeholder="Leave blank to keep anonymous"
            />
          </label>
        </div>
      )}

      {shareStatus && (
        <p className="achievement-status" role="status">
          {shareStatus}
        </p>
      )}

      {previewOpen && previewUrl && activeTier && (
        <div className="achievement-preview">
          <div className="achievement-preview__head">
            <span className="eyebrow">
              {activeTier.tierLabel} Certificate Preview
            </span>
            <div className="achievement-preview__btns">
              {cardBlob && (
                <button
                  type="button"
                  className="btn btn--key btn--small"
                  onClick={() =>
                    triggerPngDownload(cardBlob, `tracewise-${activeTier.id}-achievement.png`)
                  }
                >
                  Save PNG
                </button>
              )}
              <button
                type="button"
                className="btn btn--quiet btn--small"
                onClick={() => setPreviewOpen(false)}
              >
                Close
              </button>
            </div>
          </div>
          <img
            src={previewUrl}
            alt={`TraceWise ${activeTier.tierLabel} — ${activeTier.title} achievement certificate`}
          />
        </div>
      )}
    </section>
  );
}
