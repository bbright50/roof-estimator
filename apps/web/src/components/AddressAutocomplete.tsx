import { useEffect, useRef, useState } from "react";

/**
 * Address input with custom dropdown of Google Places (New) suggestions.
 *
 * Calls https://places.googleapis.com/v1/places:autocomplete directly via fetch.
 * No Google Maps JS API, no web component — just a normal <input> with a
 * Tailwind-styled <ul> below it, so the look matches the rest of the form.
 *
 * Required: Places API (New) enabled in Google Cloud Console:
 *   https://console.cloud.google.com/apis/library/places.googleapis.com
 *
 * The key is read from VITE_GOOGLE_MAPS_KEY at build time. Restrict it by
 * HTTP referrer in Cloud Console before going public.
 */

const KEY =
  (import.meta as { env?: { VITE_GOOGLE_MAPS_KEY?: string } }).env?.VITE_GOOGLE_MAPS_KEY ?? "";

interface Suggestion {
  placeId: string;
  text: string; // Full address text — what we use as the selected value
  mainText: string; // e.g. "1600 Amphitheatre Pkwy"
  secondaryText: string; // e.g. "Mountain View, CA, USA"
}

interface PlacesAutocompleteResponseSuggestion {
  placePrediction?: {
    placeId: string;
    text?: { text: string };
    structuredFormat?: {
      mainText?: { text: string };
      secondaryText?: { text: string };
    };
  };
}

async function fetchSuggestions(query: string, signal: AbortSignal): Promise<Suggestion[]> {
  if (!KEY) return [];
  if (query.trim().length < 3) return [];
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": KEY,
      },
      body: JSON.stringify({
        input: query,
        includedPrimaryTypes: ["street_address", "premise", "subpremise"],
        includedRegionCodes: ["us"],
      }),
      signal,
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { suggestions?: PlacesAutocompleteResponseSuggestion[] };
    return (body.suggestions ?? []).flatMap((s): Suggestion[] => {
      const p = s.placePrediction;
      if (!p?.placeId || !p.text?.text) return [];
      return [
        {
          placeId: p.placeId,
          text: p.text.text,
          mainText: p.structuredFormat?.mainText?.text ?? p.text.text,
          secondaryText: p.structuredFormat?.secondaryText?.text ?? "",
        },
      ];
    });
  } catch (err) {
    if ((err as { name?: string }).name === "AbortError") return [];
    console.warn("[AddressAutocomplete] places:autocomplete failed:", err);
    return [];
  }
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
  onSelect: (place: AddressSelection) => void;
  onTextInput?: (raw: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  // Debounced fetch on query change.
  useEffect(() => {
    if (!query || query.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      const r = await fetchSuggestions(query, ctl.signal);
      setSuggestions(r);
      setHighlighted(0);
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [query]);

  // Close dropdown on click outside.
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  function handleSelect(s: Suggestion) {
    setQuery(s.text);
    setOpen(false);
    setSuggestions([]);
    onSelect({ formattedAddress: s.text, placeId: s.placeId });
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted((h) => (h - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      handleSelect(suggestions[highlighted]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div className="relative" ref={containerRef}>
      <input
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          onTextInput?.(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={className}
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
      />
      {open && suggestions.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full bg-white border border-line rounded-md shadow-lg max-h-64 overflow-auto">
          {suggestions.map((s, i) => (
            <li
              key={s.placeId}
              onMouseDown={(e) => {
                // mousedown beats blur; ensures the click registers before
                // the input loses focus and the dropdown closes.
                e.preventDefault();
                handleSelect(s);
              }}
              onMouseEnter={() => setHighlighted(i)}
              className={`px-3 py-2 cursor-pointer text-sm border-b border-line last:border-b-0 ${
                i === highlighted ? "bg-bg" : ""
              }`}
            >
              <div className="font-medium text-gray-900">{s.mainText}</div>
              {s.secondaryText && (
                <div className="text-xs text-muted">{s.secondaryText}</div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
