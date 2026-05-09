const ITEMS = [
  "Tear off existing roofing material to deck",
  "Inspect decking, replace rotten sections",
  "Install ice & water shield at eaves and valleys",
  "Install synthetic underlayment over full roof",
  "Install drip edge along all edges",
  "Install new roofing material per mfr spec",
  "Install ridge cap and ridge vent",
  "Install step flashing at walls",
  "Install new pipe boots and vent flashing",
  "Haul away debris (dumpster included)",
  "Pull permits and arrange final inspection",
  "Register manufacturer warranty",
  "Magnetic nail sweep of yard + driveway",
  "Post-job cleanup and walkthrough",
];

export function ScopeChecklist() {
  return (
    <div className="grid sm:grid-cols-2 gap-x-4 gap-y-1">
      {ITEMS.map((it) => (
        <div key={it} className="text-[12.5px] pl-5 relative py-1">
          <span className="absolute left-0 text-green-600 font-bold">✓</span>
          {it}
        </div>
      ))}
    </div>
  );
}
