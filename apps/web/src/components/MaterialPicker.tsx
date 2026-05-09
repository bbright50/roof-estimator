import type { Material } from "@roof/shared";

const OPTIONS: Array<{ key: Material; name: string; tag: string; image: string }> = [
  { key: "asphalt", name: "Asphalt Shingle",     tag: "Most common · $$",  image: "/materials/asphalt-shingles.jpeg" },
  { key: "metal",   name: "Metal",                tag: "Durable · $$$",     image: "/materials/metal-roofing.jpeg" },
  { key: "tile",    name: "Clay / Concrete Tile", tag: "SW style · $$$",    image: "/materials/clay-tile.jpeg" },
  { key: "slate",   name: "Slate",                tag: "Premium · $$$$",    image: "/materials/slate.jpeg" },
  { key: "shake",   name: "Wood Shake",           tag: "Rustic · $$$",      image: "/materials/wood-shake.jpeg" },
  { key: "flat",    name: "Flat Membrane",        tag: "Low-slope · $$",    image: "/materials/flat-membrane.jpeg" },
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
          <img
            src={o.image}
            alt={o.name}
            className="w-full h-16 object-cover"
            loading="lazy"
          />
          <div className="px-3 py-2">
            <div className="font-semibold text-sm">{o.name}</div>
            <div className="text-xs text-muted">{o.tag}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
