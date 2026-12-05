import { useCallback, useState } from 'react';
import BinarySearchHistoryModal from './components/BinarySearchHistoryModal.jsx';
import CompletionPanel from './components/CompletionPanel.jsx';
import ErrorBanner from './components/ErrorBanner.jsx';
import LearningHistoryPanel from './components/LearningHistoryPanel.jsx';
import LearningJournal from './components/LearningJournal.jsx';
import LearningResources from './components/LearningResources.jsx';
import ProblemWorkspace from './components/ProblemWorkspace.jsx';
import ProviderBanner from './components/ProviderBanner.jsx';
import TopNav from './components/TopNav.jsx';
import TutorGuide from './components/TutorGuide.jsx';
import TutorPanel from './components/TutorPanel.jsx';
import { useLearningHistory } from './hooks/useLearningHistory.js';
import { useTutorRun } from './hooks/useTutorRun.js';

export default function App() {
  const { sessions, summary, recordTurn, syncRun, markNewSession, resetHistory } = useLearningHistory();
  const { run, phase, busy, error, submit, showSolution, startNewRun, retry, dismissError } = useTutorRun({
    onTurn: recordTurn,
    onRunReady: syncRun,
    onNewRun: markNewSession,
  });
  const [draft, setDraft] = useState('');
  const [focus, setFocus] = useState(null); // null | 'problem' | 'tutor'

  const toggleFocus = useCallback((panel) => {
    setFocus((current) => (current === panel ? null : panel));
  }, []);

  const handleSubmit = useCallback(
    async (message) => {
      const sent = await submit(message);
      if (sent) setDraft('');
      return sent;
    },
    [submit],
  );

  const handleShowSolution = useCallback(async () => {
    const shown = await showSolution();
    if (shown) setDraft('');
    return shown;
  }, [showSolution]);

  const handleNewRun = useCallback(async () => {
    await startNewRun();
    setDraft('');
  }, [startNewRun]);

  return (
    <div className="app">
      <TopNav
        run={run}
        phase={phase}
        busy={busy}
        onShowSolution={handleShowSolution}
        onStartNewRun={handleNewRun}
      />

      <div className="app__body">
        <BinarySearchHistoryModal />
        <ProviderBanner run={run} />
        <ErrorBanner
          error={error}
          canRetry={phase === 'failed'}
          onRetry={retry}
          onStartNewRun={handleNewRun}
          onDismiss={dismissError}
        />

        {phase === 'loading' && (
          <div className="boot" role="status">
            <TutorGuide state="thinking" size="lg" />
            <p className="boot__text">Starting your run…</p>
          </div>
        )}

        {phase === 'failed' && (
          <div className="boot">
            <TutorGuide state="alert" size="lg" />
            <p className="boot__text">
              The tutor could not be started. Use “Try again” above once the problem is fixed.
            </p>
          </div>
        )}

        {phase === 'ready' && run && (
          <>
            <main className="layout" data-focus={focus ?? undefined}>
              <div className="layout__workspace">
                <ProblemWorkspace
                  run={run}
                  expanded={focus === 'problem'}
                  onToggleExpand={() => toggleFocus('problem')}
                />
                {run.completion && <CompletionPanel run={run} busy={busy} onStartNewRun={handleNewRun} />}
              </div>
              <div className="layout__tutor">
                <TutorPanel
                  run={run}
                  busy={busy}
                  error={error}
                  draft={draft}
                  onDraftChange={setDraft}
                  onSubmit={handleSubmit}
                  expanded={focus === 'tutor'}
                  onToggleExpand={() => toggleFocus('tutor')}
                />
              </div>
            </main>
            <LearningHistoryPanel
              sessions={sessions}
              summary={summary}
              onResetHistory={resetHistory}
            />
          </>
        )}
      </div>
      <LearningResources />
      <LearningJournal />
    </div>
  );
}
