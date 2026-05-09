import { fmt } from "../lib/format.ts";

export function PitchViz({ degrees }: { degrees: number }) {
  const pitchLabel = fmt.pitch(degrees);
  const adjective =
    degrees <= 18 ? "low slope" : degrees <= 28 ? "moderate" : degrees <= 40 ? "moderate-steep" : "very steep";
  return (
    <div className="flex items-end gap-3.5 mt-2.5">
      <svg viewBox="0 0 96 56" className="w-24 h-14">
        <polygon points="0,52 48,8 96,52" fill="none" stroke="#1A73E8" strokeWidth={2} />
        <line x1="48" y1="8" x2="48" y2="52" stroke="#E4E8EF" strokeDasharray="2,2" />
        <line x1="48" y1="52" x2="80" y2="52" stroke="#9DB3D9" strokeWidth={1} />
      </svg>
      <div className="text-xs text-muted">
        <b className="text-gray-900 block text-sm">{pitchLabel} pitch</b>
        Considered {adjective}
        {degrees > 18 ? ` — adds ${(((degrees <= 28 ? 1.15 : degrees <= 40 ? 1.30 : 1.50) - 1) * 100).toFixed(0)}% to labor for safe walking & setup.` : "."}
      </div>
    </div>
  );
}
