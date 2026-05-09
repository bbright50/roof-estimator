/**
 * TEMPORARY page for picking better material swatches.
 *
 * Visit at /materials-preview, look at the 3 candidates per material,
 * tell the assistant which "v#" wins for each. The winning className
 * goes into MaterialPicker.tsx. This file can be deleted afterward (and
 * the route removed from main.tsx).
 *
 * All candidates are pure CSS so they render reliably without external
 * image dependencies.
 */

interface Candidate {
  label: string;
  className: string;
}

interface MaterialGroup {
  material: string;
  candidates: Candidate[];
}

const GROUPS: MaterialGroup[] = [
  {
    material: "Asphalt Shingle",
    candidates: [
      {
        label: "v1 — diagonal stripes (current)",
        className:
          "bg-[repeating-linear-gradient(135deg,#4a4a4a_0_8px,#3a3a3a_8px_16px)]",
      },
      {
        label: "v2 — overlapping 3-tab grid",
        className:
          "bg-[#3a3a3a] [background-image:repeating-linear-gradient(0deg,transparent_0_22px,rgba(0,0,0,0.4)_22px_24px),repeating-linear-gradient(90deg,transparent_0_38px,rgba(255,255,255,0.06)_38px_40px)]",
      },
      {
        label: "v3 — speckled/textured charcoal",
        className:
          "bg-[#3d3d3d] [background-image:radial-gradient(circle_at_20%_30%,rgba(0,0,0,0.6)_1px,transparent_2px),radial-gradient(circle_at_60%_70%,rgba(255,255,255,0.08)_1px,transparent_2px),radial-gradient(circle_at_80%_20%,rgba(0,0,0,0.5)_1px,transparent_2px),repeating-linear-gradient(0deg,transparent_0_18px,rgba(0,0,0,0.35)_18px_20px)] [background-size:24px_24px,32px_32px,28px_28px,auto]",
      },
    ],
  },
  {
    material: "Metal",
    candidates: [
      {
        label: "v1 — smooth gradient (current)",
        className: "bg-gradient-to-b from-[#b8c5d6] to-[#8a99ad]",
      },
      {
        label: "v2 — standing-seam vertical ribs",
        className:
          "bg-[#94a4b8] [background-image:repeating-linear-gradient(90deg,#94a4b8_0_22px,#6e7e92_22px_24px,#94a4b8_24px_26px)]",
      },
      {
        label: "v3 — corrugated horizontal ridges",
        className:
          "bg-[#a8b6c8] [background-image:repeating-linear-gradient(0deg,#bcc8d8_0_4px,#7a8a9e_4px_8px,#bcc8d8_8px_10px)]",
      },
    ],
  },
  {
    material: "Clay / Concrete Tile",
    candidates: [
      {
        label: "v1 — horizontal bars (current)",
        className:
          "bg-[repeating-linear-gradient(180deg,#c2554b_0_14px,#a4453d_14px_16px)]",
      },
      {
        label: "v2 — Spanish curved tile (S-shape)",
        className:
          "bg-[#b8503e] [background-image:radial-gradient(ellipse_18px_8px_at_15%_50%,rgba(0,0,0,0.18),transparent_60%),radial-gradient(ellipse_18px_8px_at_50%_50%,rgba(0,0,0,0.18),transparent_60%),radial-gradient(ellipse_18px_8px_at_85%_50%,rgba(0,0,0,0.18),transparent_60%),repeating-linear-gradient(180deg,#c2554b_0_22px,#9a3e36_22px_24px)]",
      },
      {
        label: "v3 — barrel tile pattern (rounded rows)",
        className:
          "bg-[#a8483b] [background-image:radial-gradient(ellipse_22px_10px_at_25%_50%,#c8584b,transparent_70%),radial-gradient(ellipse_22px_10px_at_75%_50%,#c8584b,transparent_70%),repeating-linear-gradient(180deg,#a8483b_0_18px,#7a3329_18px_20px)] [background-size:80px_18px,80px_18px,auto]",
      },
    ],
  },
  {
    material: "Slate",
    candidates: [
      {
        label: "v1 — dark gradient (current)",
        className: "bg-gradient-to-br from-[#4a5160] to-[#2e3340]",
      },
      {
        label: "v2 — staggered slate plates",
        className:
          "bg-[#3a414f] [background-image:repeating-linear-gradient(180deg,#3a414f_0_18px,#262b35_18px_20px),repeating-linear-gradient(90deg,transparent_0_42px,rgba(255,255,255,0.05)_42px_44px)]",
      },
      {
        label: "v3 — fish-scale slate plates",
        className:
          "bg-[#2f3540] [background-image:radial-gradient(ellipse_24px_14px_at_50%_0,#4a5260,transparent_75%),repeating-linear-gradient(0deg,transparent_0_22px,rgba(0,0,0,0.4)_22px_23px)] [background-size:40px_22px,auto]",
      },
    ],
  },
  {
    material: "Wood Shake",
    candidates: [
      {
        label: "v1 — vertical planks (current)",
        className:
          "bg-[repeating-linear-gradient(90deg,#8b6f47_0_18px,#6f5635_18px_20px)]",
      },
      {
        label: "v2 — staggered cedar shakes",
        className:
          "bg-[#7a5e3b] [background-image:repeating-linear-gradient(90deg,#7a5e3b_0_28px,#5a4327_28px_30px),repeating-linear-gradient(0deg,transparent_0_18px,rgba(0,0,0,0.25)_18px_20px)]",
      },
      {
        label: "v3 — weathered cedar with grain",
        className:
          "bg-[#8a6d44] [background-image:repeating-linear-gradient(90deg,transparent_0_2px,rgba(0,0,0,0.18)_2px_3px,transparent_3px_22px,rgba(255,255,255,0.06)_22px_23px,transparent_23px_24px,rgba(0,0,0,0.4)_24px_26px),repeating-linear-gradient(0deg,transparent_0_24px,rgba(0,0,0,0.3)_24px_26px)]",
      },
    ],
  },
  {
    material: "Flat Membrane",
    candidates: [
      {
        label: "v1 — gray with seams (current)",
        className:
          "bg-[repeating-linear-gradient(0deg,#d8d8d0_0_22px,#9c9c92_22px_24px)]",
      },
      {
        label: "v2 — white TPO with subtle seams",
        className:
          "bg-[#ececec] [background-image:repeating-linear-gradient(0deg,transparent_0_42px,rgba(0,0,0,0.18)_42px_44px),linear-gradient(180deg,#f4f4f4,#dcdcd5)]",
      },
      {
        label: "v3 — black EPDM with weather marks",
        className:
          "bg-[#3a3a38] [background-image:radial-gradient(ellipse_60px_20px_at_30%_40%,rgba(255,255,255,0.05),transparent_60%),radial-gradient(ellipse_50px_15px_at_70%_70%,rgba(255,255,255,0.04),transparent_60%),repeating-linear-gradient(0deg,transparent_0_38px,rgba(255,255,255,0.06)_38px_40px)]",
      },
    ],
  },
];

export default function MaterialsPreview() {
  return (
    <div className="max-w-5xl mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-6">
        <h1 className="text-xl font-bold">Material swatch preview</h1>
        <p className="text-sm text-muted mt-1">
          Three CSS pattern candidates per material. Tell the assistant which "v#" wins
          for each — the winning className gets pasted into MaterialPicker.tsx.
        </p>

        <div className="mt-6 space-y-8">
          {GROUPS.map((g) => (
            <section key={g.material}>
              <h2 className="text-base font-bold mb-3">{g.material}</h2>
              <div className="grid grid-cols-3 gap-3">
                {g.candidates.map((c) => (
                  <div key={c.label} className="border border-line rounded-lg overflow-hidden">
                    <div className={`h-24 ${c.className}`} />
                    <div className="p-2 text-xs text-muted">{c.label}</div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
