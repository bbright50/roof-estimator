import { useEffect, useRef } from "react";
import { loadGoogleMaps } from "../lib/googleMapsLoader.ts";

/**
 * Address input with Google Places Autocomplete attached.
 *
 * - Restricted to US addresses ("country: 'us'") and "address" type so the
 *   suggestions are real street addresses, not POIs.
 * - When the user picks a suggestion, calls `onSelect` with the canonical
 *   formatted address + place_id. The backend uses `place_id` to fetch the
 *   exact lat/lng — no geocoding ambiguity, no nearby-house mismatch.
 * - Falls back gracefully: if the API fails to load (no key, Places disabled),
 *   the input still works as a plain text field.
 */
interface PlaceLike {
  formatted_address?: string;
  place_id?: string;
}
interface AutocompleteLike {
  getPlace: () => PlaceLike;
  addListener: (event: string, fn: () => void) => { remove: () => void };
}
interface PlacesNamespace {
  Autocomplete: new (
    input: HTMLInputElement,
    opts: {
      types?: string[];
      componentRestrictions?: { country: string };
      fields?: string[];
    }
  ) => AutocompleteLike;
}

export interface AddressSelection {
  formattedAddress: string;
  placeId: string;
}

export function AddressAutocomplete({
  value,
  onChange,
  onSelect,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  onSelect: (place: AddressSelection) => void;
  placeholder?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  // Hold latest onSelect/onChange in refs so we don't have to re-init on every render.
  const onSelectRef = useRef(onSelect);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onChangeRef.current = onChange;
  }, [onSelect, onChange]);

  useEffect(() => {
    let listener: { remove: () => void } | undefined;
    let cancelled = false;

    loadGoogleMaps()
      .then(() => {
        if (cancelled || !inputRef.current) return;
        const w = window as unknown as { google?: { maps?: { places?: PlacesNamespace } } };
        const places = w.google?.maps?.places;
        if (!places) return;
        const ac = new places.Autocomplete(inputRef.current, {
          types: ["address"],
          componentRestrictions: { country: "us" },
          fields: ["formatted_address", "place_id"],
        });
        listener = ac.addListener("place_changed", () => {
          const p = ac.getPlace();
          if (p.formatted_address && p.place_id) {
            onChangeRef.current(p.formatted_address);
            onSelectRef.current({
              formattedAddress: p.formatted_address,
              placeId: p.place_id,
            });
          }
        });
      })
      .catch((err) => {
        // No key, Places disabled, or network error — silently fall back to plain input.
        console.warn("[AddressAutocomplete] Places API unavailable:", err.message);
      });

    return () => {
      cancelled = true;
      listener?.remove();
    };
  }, []);

  return (
    <input
      ref={inputRef}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={className}
      autoComplete="off"
    />
  );
}
