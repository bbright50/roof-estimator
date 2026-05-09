import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Material } from "@roof/shared";
import { MaterialPicker } from "../components/MaterialPicker.tsx";
import { createEstimate } from "../lib/api.ts";

export default function Home() {
  const [address, setAddress] = useState("");
  const [material, setMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();

  async function submit() {
    if (!address || !material) return;
    setSubmitting(true);
    setError(null);
    const r = await createEstimate({ address, material });
    setSubmitting(false);
    if ("error" in r) {
      const msg =
        r.error === "no_solar_coverage"
          ? "Roof imagery isn't available for that address. Try another US address."
          : r.error === "address_not_found"
          ? "We couldn't find that address. Check spelling and try again."
          : "Something went wrong. Please try again.";
      setError(msg);
      return;
    }
    if (r.status === "ambiguous") {
      sessionStorage.setItem("resolve.candidates", JSON.stringify(r.candidates));
      sessionStorage.setItem("resolve.material", material);
      nav("/resolve");
      return;
    }
    nav(`/pipeline/${r.id}`);
  }

  return (
    <div className="max-w-md mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Generate a roof estimate</h1>
        <p className="text-sm text-muted mt-1">Enter the property address and pick a material.</p>

        <label className="block mt-5 text-xs font-semibold text-muted uppercase tracking-wide">Property address</label>
        <input
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="123 Main St, Austin, TX 78704"
          className="mt-2 w-full border border-line rounded-md px-3 py-2 text-sm focus:outline-none focus:border-brand-primary"
        />

        <label className="block mt-5 text-xs font-semibold text-muted uppercase tracking-wide">Material</label>
        <div className="mt-2">
          <MaterialPicker value={material} onChange={setMaterial} />
        </div>

        {error && <p className="text-red-600 text-sm mt-4">{error}</p>}

        <button
          type="button"
          onClick={submit}
          disabled={!address || !material || submitting}
          className="mt-6 w-full bg-brand-primary text-white py-3 rounded-md font-semibold disabled:opacity-50"
        >
          {submitting ? "Generating…" : "Generate Estimate"}
        </button>
      </div>
    </div>
  );
}
