// Honest labelling of who is answering. Mock output must never pass for Gemini,
// and fallback guidance must never pass for generative AI.

export default function ProviderBanner({ run }) {
  if (!run) return null;

  const usedFallback =
    run.messages.some((message) => message.source?.mode === 'fallback') ||
    run.completion?.summarySource?.mode === 'fallback';

  return (
    <>
      {run.provider.mode === 'mock' && (
        <div className="banner banner--mock" role="status">
          <strong>MOCK AI — NOT GENERATIVE</strong>
          <span>
            Every tutor reply here is rule-based test output, not Gemini. This mode is for development and testing
            only.
          </span>
        </div>
      )}
      {usedFallback && (
        <div className="banner banner--fallback" role="status">
          <strong>FALLBACK GUIDANCE — rule-based, not generative AI</strong>
          <span>
            The AI service was temporarily unavailable, so some replies were written by fixed rules. They are labelled
            as fallback guidance.
          </span>
        </div>
      )}
    </>
  );
}
