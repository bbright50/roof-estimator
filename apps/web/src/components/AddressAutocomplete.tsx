import { useEffect, useRef } from "react";
import { loadGoogleMaps } from "../lib/googleMapsLoader.ts";

/**
 * Address input using Google Places Autocomplete (new web-component API).
 *
 * Uses google.maps.places.PlaceAutocompleteElement (Places API New) instead
 * of the legacy google.maps.places.Autocomplete constructor — the legacy one
 * was locked out of new Cloud projects in March 2025.
 *
 * Required APIs (Cloud Console):
 *   - Maps JavaScript API
 *   - Places API (New)
 *
 * Falls back to a plain text input if the element fails to load (no key,
 * APIs not enabled, network error).
 */

interface PlacePrediction {
  toPlace: () => Place;
}
interface Place {
  formattedAddress?: string;
  id?: string;
  fetchFields: (opts: { fields: string[] }) => Promise<void>;
}
interface GmpSelectEvent extends Event {
  placePrediction?: PlacePrediction;
}

export interface AddressSelection {
  formattedAddress: string;
  placeId: string;
}

export function AddressAutocomplete({
  onSelect,
  onTextInput,
  placeholder,
  className,
}: {
  /** Fired when the user picks a verified suggestion. */
  onSelect: (place: AddressSelection) => void;
  /** Fired on every keystroke so callers can clear "verified" state when the user keeps typing. */
  onTextInput?: (raw: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  const onTextInputRef = useRef(onTextInput);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onTextInputRef.current = onTextInput;
  });

  useEffect(() => {
    let cancelled = false;
    let element: HTMLElement | null = null;
    const container = containerRef.current;
    let inputListener: ((e: Event) => void) | null = null;
    let selectListener: ((e: Event) => void) | null = null;

    const fallbackToPlainInput = () => {
      if (cancelled || !container) return;
      const input = document.createElement("input");
      input.type = "text";
      input.placeholder = placeholder ?? "";
      if (className) input.className = className;
      input.autocomplete = "off";
      input.addEventListener("input", () => onTextInputRef.current?.(input.value));
      container.appendChild(input);
      element = input;
    };

    loadGoogleMaps()
      .then(async () => {
        if (cancelled || !container) return;
        const w = window as unknown as {
          google?: {
            maps?: {
              importLibrary?: (name: string) => Promise<{ PlaceAutocompleteElement?: new (opts?: object) => HTMLElement }>;
            };
          };
        };
        const importLib = w.google?.maps?.importLibrary;
        if (!importLib) throw new Error("google.maps.importLibrary unavailable");
        const lib = await importLib("places");
        if (cancelled || !container) return;
        const Ctor = lib.PlaceAutocompleteElement;
        if (!Ctor) throw new Error("PlaceAutocompleteElement not available — enable Places API (New)");

        const ac = new Ctor({
          includedPrimaryTypes: ["street_address", "premise", "subpremise"],
          includedRegionCodes: ["us"],
        });
        // Apply our visual class so it matches the rest of the form.
        if (className) ac.className = className;
        // Some style overrides via CSS custom properties supported by the element.
        ac.style.width = "100%";

        // Fired on every keystroke inside the embedded input.
        inputListener = (e: Event) => {
          const target = e.target as HTMLInputElement;
          onTextInputRef.current?.(target.value ?? "");
        };
        ac.addEventListener("input", inputListener);

        // Fired when the user picks a suggestion.
        selectListener = async (rawEvt: Event) => {
          const evt = rawEvt as GmpSelectEvent;
          const prediction = evt.placePrediction;
          if (!prediction) return;
          const place = prediction.toPlace();
          await place.fetchFields({ fields: ["formattedAddress", "id"] });
          if (place.formattedAddress && place.id) {
            onSelectRef.current({
              formattedAddress: place.formattedAddress,
              placeId: place.id,
            });
          }
        };
        ac.addEventListener("gmp-select", selectListener);

        container.appendChild(ac);
        element = ac;
      })
      .catch((err) => {
        console.warn("[AddressAutocomplete] Places API unavailable, using plain input:", err.message);
        fallbackToPlainInput();
      });

    return () => {
      cancelled = true;
      if (element) {
        if (inputListener) element.removeEventListener("input", inputListener);
        if (selectListener) element.removeEventListener("gmp-select", selectListener);
        element.remove();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} />;
}
