import { useEffect, useRef, useState } from "react";
import { LOADING_MESSAGES, LOADING_MESSAGE_INTERVAL_MS } from "../lib/loadingMessages.ts";

/**
 * Shown in place of the material picker while createEstimate() is in flight.
 * Cycles through LOADING_MESSAGES IN ORDER from index 0, with a soft fade
 * between each. Once the last message has been displayed for one full
 * interval, fires onCycleComplete and stops cycling (sticks on the last
 * message so the screen doesn't go blank).
 *
 * The caller (Home.tsx) gates navigation on this completion signal so the
 * full message sequence is guaranteed to play even if the API responds early.
 */
export function SubmittingLoader({ onCycleComplete }: { onCycleComplete?: () => void } = {}) {
  const [idx, setIdx] = useState(0);
  const [visible, setVisible] = useState(true);
  // Hold the latest callback in a ref so changes don't restart the timer.
  const cbRef = useRef(onCycleComplete);
  cbRef.current = onCycleComplete;

  useEffect(() => {
    if (LOADING_MESSAGES.length <= 1) {
      cbRef.current?.();
      return;
    }
    const id = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIdx((i) => {
          const next = i + 1;
          if (next >= LOADING_MESSAGES.length) {
            // Reached the end: signal completion and stop cycling.
            // Stay on the last message so the screen never goes blank.
            cbRef.current?.();
            clearInterval(id);
            return i;
          }
          return next;
        });
        setVisible(true);
      }, 250);
    }, LOADING_MESSAGE_INTERVAL_MS);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col items-center justify-center gap-4 py-10 min-h-[260px]">
      <div className="relative w-12 h-12">
        <div className="absolute inset-0 rounded-full border-4 border-brand-primary/15" />
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-brand-primary animate-spin" />
      </div>
      <p
        className={`text-sm text-muted text-center max-w-xs transition-opacity duration-200 ${
          visible ? "opacity-100" : "opacity-0"
        }`}
      >
        {LOADING_MESSAGES[idx]}
      </p>
    </div>
  );
}
