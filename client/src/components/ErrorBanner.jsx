export default function ErrorBanner({ error, canRetry, onRetry, onStartNewRun, onDismiss }) {
  if (!error) return null;

  return (
    <div className="banner banner--error" role="alert">
      <div className="banner__body">
        <strong>That did not work.</strong>
        <span>{error.message}</span>
      </div>
      <div className="banner__actions">
        {error.sessionEnded && (
          <button type="button" className="btn btn--small" onClick={onStartNewRun}>
            Start New Run
          </button>
        )}
        {canRetry && (
          <button type="button" className="btn btn--small" onClick={onRetry}>
            Try again
          </button>
        )}
        {!canRetry && (
          <button type="button" className="btn btn--small btn--ghost" onClick={onDismiss}>
            Dismiss
          </button>
        )}
      </div>
    </div>
  );
}
