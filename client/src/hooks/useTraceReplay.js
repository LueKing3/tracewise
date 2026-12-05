import { useCallback, useEffect, useRef, useState } from 'react';

const STEP_MS = 1500;

// Local playback of a search trace the run has already made available. It only
// moves a step index over rows it is given: no requests, no model calls.
//
//   step -1      no trace is available (the run is still in progress)
//   step 0..n-1  the iteration currently shown on the board
export function useTraceReplay(rows, { reducedMotion = false } = {}) {
  const count = rows?.length ?? 0;
  const [step, setStep] = useState(count > 0 ? count - 1 : -1);
  const [playing, setPlaying] = useState(false);
  // A trace that is already there on mount belongs to a restored, finished run:
  // show its final state. A trace that appears later means the run just ended.
  const hadRows = useRef(count > 0);

  useEffect(() => {
    if (count === 0) {
      hadRows.current = false;
      setPlaying(false);
      setStep(-1);
      return;
    }
    if (hadRows.current) return;
    hadRows.current = true;
    if (reducedMotion) {
      setStep(count - 1);
    } else {
      setStep(0);
      setPlaying(true);
    }
  }, [count, reducedMotion]);

  useEffect(() => {
    if (!playing) return undefined;
    if (step >= count - 1) {
      setPlaying(false);
      return undefined;
    }
    const timer = setTimeout(() => setStep((current) => current + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, step, count]);

  const replay = useCallback(() => {
    if (count === 0) return;
    setStep(0);
    setPlaying(true);
  }, [count]);

  const goTo = useCallback(
    (index) => {
      if (index < 0 || index >= count) return;
      setPlaying(false);
      setStep(index);
    },
    [count],
  );

  return { step, playing, replay, goTo };
}
