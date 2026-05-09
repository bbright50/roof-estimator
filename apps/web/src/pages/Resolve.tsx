import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { GeocodeCandidate, Material } from "@roof/shared";
import { createEstimate } from "../lib/api.ts";

export default function Resolve() {
  const [candidates, setCandidates] = useState<GeocodeCandidate[]>([]);
  const [material, setMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();

  useEffect(() => {
    const c = sessionStorage.getItem("resolve.candidates");
    const m = sessionStorage.getItem("resolve.material") as Material | null;
    if (!c || !m) {
      nav("/");
      return;
    }
    setCandidates(JSON.parse(c));
    setMaterial(m);
  }, [nav]);

  async function pick(c: GeocodeCandidate) {
    if (!material) return;
    setSubmitting(c.placeId);
    setError(null);
    const r = await createEstimate({ address: c.formattedAddress, placeId: c.placeId, material });
    setSubmitting(null);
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
    if (r.status === "ok") nav(`/pipeline/${r.id}`);
  }

  return (
    <div className="max-w-md mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Which address is correct?</h1>
        <p className="text-sm text-muted mt-1">We found multiple matches. Pick the right one.</p>

        <div className="mt-4 divide-y divide-line">
          {candidates.map((c) => (
            <button
              key={c.placeId}
              type="button"
              onClick={() => pick(c)}
              disabled={submitting !== null}
              className="w-full text-left py-3 hover:bg-bg flex items-start justify-between gap-3 disabled:opacity-50"
            >
              <div>
                <div className="text-sm font-medium">{c.formattedAddress}</div>
                {c.types.length > 0 && (
                  <div className="text-[11px] text-muted mt-1">{c.types.slice(0, 3).join(" · ")}</div>
                )}
              </div>
              <span className="text-brand-primary text-xs whitespace-nowrap">
                {submitting === c.placeId ? "Loading…" : "Use this →"}
              </span>
            </button>
          ))}
        </div>

        {error && <p className="text-red-600 text-sm mt-4">{error}</p>}
      </div>
    </div>
  );
}
