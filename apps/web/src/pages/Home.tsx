import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Material } from "@roof/shared";
import { MaterialPicker } from "../components/MaterialPicker.tsx";
import { AddressAutocomplete, type AddressSelection } from "../components/AddressAutocomplete.tsx";
import { SubmittingLoader } from "../components/SubmittingLoader.tsx";
import { createEstimate } from "../lib/api.ts";

export default function Home() {
  const [address, setAddress] = useState("");
  // Set by Places Autocomplete when the user picks a verified suggestion.
  // Cleared if the user keeps typing afterward (i.e. they edited away from
  // the verified value, so we shouldn't claim it's still verified).
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [material, setMaterial] = useState<Material | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nav = useNavigate();

  function handleAddressTextInput(v: string) {
    setAddress(v);
    // If user keeps typing after picking a verified address, the placeId no
    // longer matches what's in the input — drop it.
    if (placeId) setPlaceId(null);
  }

  function handleAddressSelect(p: AddressSelection) {
    setAddress(p.formattedAddress);
    setPlaceId(p.placeId);
  }

  async function submit() {
    if (!address || !material) return;
    setSubmitting(true);
    setError(null);
    const r = await createEstimate({
      address,
      material,
      ...(placeId ? { placeId } : {}),
    });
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
    <div className="max-w-lg mx-auto p-5">
      <div className="bg-white rounded-xl border border-line p-5">
        <h1 className="text-xl font-bold">Generate a roof estimate</h1>
        <p className="text-sm text-muted mt-1">Enter the property address and pick a material.</p>

        <label className="block mt-5 text-xs font-semibold text-muted uppercase tracking-wide">
          Property address
          {placeId && <span className="ml-2 text-green-600 font-normal normal-case">✓ verified</span>}
        </label>
        <div className="mt-2">
          <AddressAutocomplete
            onSelect={handleAddressSelect}
            onTextInput={handleAddressTextInput}
            placeholder="Start typing your address…"
            className="w-full border border-line rounded-md px-3 py-2 text-sm focus:outline-none focus:border-brand-primary"
          />
        </div>

        <label className="block mt-5 text-xs font-semibold text-muted uppercase tracking-wide">
          {submitting ? "Generating estimate" : "Material"}
        </label>
        <div className="mt-2">
          {submitting ? (
            <SubmittingLoader />
          ) : (
            <MaterialPicker value={material} onChange={setMaterial} />
          )}
        </div>

        {error && <p className="text-red-600 text-sm mt-4">{error}</p>}

        {!submitting && (
          <button
            type="button"
            onClick={submit}
            disabled={!address || !material}
            className="mt-6 w-full bg-brand-primary text-white py-3 rounded-md font-semibold disabled:opacity-50"
          >
            Generate Estimate
          </button>
        )}
      </div>
    </div>
  );
}
