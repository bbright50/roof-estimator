import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { getEstimate, streamPipeline } from "../lib/api.ts";

const STEPS = [
  { key: "geocode", label: "Locating roof" },
  { key: "measure", label: "Measuring roof" },
  { key: "price", label: "Building tiers" },
  { key: "spot", label: "Searching live prices" },
  { key: "narrative", label: "Writing summary" },
];

export default function Pipeline() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [done, setDone] = useState<Record<string, "start" | "done" | "error">>({});

  useEffect(() => {
    if (!id) return;

    // Check if estimate is already complete (POST is synchronous; work may be done by the time we mount).
    getEstimate(id).then((e) => {
      if (e) {
        // Mark all steps as done for the brief flash before redirect
        setDone({
          geocode: "done",
          measure: "done",
          price: "done",
          spot: "done",
          narrative: "done",
        });
        setTimeout(() => nav(`/e/${id}`), 400);
      }
    });

    const stop = streamPipeline(id, (e) => {
      setDone((d) => ({ ...d, [e.step]: e.status as "start" | "done" | "error" }));
      if (e.step === "narrative" && e.status === "done") {
        setTimeout(() => nav(`/e/${id}`), 600);
      }
    });
    return stop;
  }, [id, nav]);

  return (
    <div className="max-w-md mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Generating your estimate</h1>
        <p className="text-sm text-muted mt-1">~10–30 seconds. Don't close this page.</p>

        <ul className="mt-5 space-y-2">
          {STEPS.map((s, idx) => {
            const status = done[s.key];
            const icon =
              status === "done" ? "✓" : status === "error" ? "✗" : status === "start" ? "•" : "·";
            const colorClass =
              status === "done"
                ? "text-green-600"
                : status === "error"
                ? "text-red-600"
                : status === "start"
                ? "text-brand-primary"
                : "text-muted";
            return (
              <li key={s.key} className="flex items-center gap-3 text-sm">
                <span className={`w-5 text-center font-bold ${colorClass}`}>{icon}</span>
                <span className="text-xs text-muted w-20">Step {idx + 1}/5</span>
                <span className={status === "start" ? "font-medium" : ""}>{s.label}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
