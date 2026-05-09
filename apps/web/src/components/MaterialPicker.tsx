import type { Material } from "@roof/shared";

const OPTIONS: Array<{ key: Material; name: string; tag: string; swatchClass: string }> = [
  { key: "asphalt", name: "Asphalt Shingle", tag: "Most common · $$", swatchClass: "bg-[repeating-linear-gradient(135deg,#4a4a4a_0_8px,#3a3a3a_8px_16px)]" },
  { key: "metal", name: "Metal", tag: "Durable · $$$", swatchClass: "bg-gradient-to-b from-[#b8c5d6] to-[#8a99ad]" },
  { key: "tile", name: "Clay / Concrete Tile", tag: "SW style · $$$", swatchClass: "bg-[repeating-linear-gradient(180deg,#c2554b_0_14px,#a4453d_14px_16px)]" },
  { key: "slate", name: "Slate", tag: "Premium · $$$$", swatchClass: "bg-gradient-to-br from-[#4a5160] to-[#2e3340]" },
  { key: "shake", name: "Wood Shake", tag: "Rustic · $$$", swatchClass: "bg-[repeating-linear-gradient(90deg,#8b6f47_0_18px,#6f5635_18px_20px)]" },
  { key: "flat", name: "Flat Membrane", tag: "Low-slope · $$", swatchClass: "bg-[repeating-linear-gradient(0deg,#d8d8d0_0_22px,#9c9c92_22px_24px)]" },
];

export function MaterialPicker({ value, onChange }: { value: Material | null; onChange: (m: Material) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {OPTIONS.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={`text-left border rounded-lg overflow-hidden transition ${
            value === o.key ? "border-brand-primary ring-2 ring-brand-primary/30" : "border-line hover:border-brand-primary"
          }`}
        >
          <div className={`h-16 ${o.swatchClass}`} />
          <div className="px-3 py-2">
            <div className="font-semibold text-sm">{o.name}</div>
            <div className="text-xs text-muted">{o.tag}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
