import { useEffect, useState } from "react";
import { LOADING_MESSAGES, LOADING_MESSAGE_INTERVAL_MS } from "../lib/loadingMessages.ts";

/**
 * Shown in place of the material picker while createEstimate() is in flight.
 * Cycles through LOADING_MESSAGES with a soft fade between each.
 */
export function SubmittingLoader() {
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * LOADING_MESSAGES.length));
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (LOADING_MESSAGES.length <= 1) return;
    const id = setInterval(() => {
      // Fade out, swap, fade in.
      setVisible(false);
      setTimeout(() => {
        setIdx((i) => (i + 1) % LOADING_MESSAGES.length);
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
