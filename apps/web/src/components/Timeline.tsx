const DAYS = [
  { d: "Day 1", h: "Tear-off & prep", b: "Crew arrives 7am, drops dumpster, tears off existing roof, inspects decking, installs underlayment." },
  { d: "Day 2", h: "Installation", b: "Install drip edge, ice & water shield, shingles/material, ridge cap, vents, and flashing. Most jobs of this size finish on day 2." },
  { d: "Day 3", h: "Cleanup & inspection", b: "Buffer for weather. Final cleanup, magnetic nail sweep, photos for warranty registration, walkthrough." },
];

export function Timeline({ squares }: { squares: number }) {
  const duration = squares <= 25 ? "1–3 working days" : squares <= 40 ? "2–4 working days" : "3–5 working days";
  return (
    <>
      <p className="text-xs text-muted mb-2">For this roof size ({squares.toFixed(1)} squares), typical duration is {duration}, weather permitting.</p>
      <div className="grid sm:grid-cols-3 gap-2.5">
        {DAYS.map((d) => (
          <div key={d.d} className="bg-bg rounded-lg p-3">
            <div className="text-[10.5px] uppercase tracking-wide text-brand-primary font-bold">{d.d}</div>
            <div className="text-sm font-bold mt-0.5">{d.h}</div>
            <div className="text-[11.5px] text-muted mt-1 leading-snug">{d.b}</div>
          </div>
        ))}
      </div>
    </>
  );
}
