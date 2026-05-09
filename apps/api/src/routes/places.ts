import { Hono } from "hono";
import { z } from "zod";
import { env } from "../env.ts";

/**
 * Server-side proxy for Google Places API (New) autocomplete.
 *
 * Why proxy instead of calling Google directly from the browser?
 *  - Avoids exposing the API key in the browser bundle.
 *  - Avoids HTTP-referrer / API-key-restriction surprises (the browser
 *    sends a Referer header that may not be on the key's allow list,
 *    even when curl from this server succeeds).
 *  - Centralizes rate limiting / caching if we ever add it.
 */
export const places = new Hono();

const AutocompleteBody = z.object({
  input: z.string().min(1).max(200),
});

interface PlacesAutocompleteSuggestion {
  placePrediction?: {
    placeId: string;
    text?: { text: string };
    structuredFormat?: {
      mainText?: { text: string };
      secondaryText?: { text: string };
    };
  };
}

places.post("/api/places/autocomplete", async (c) => {
  const parsed = AutocompleteBody.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: "invalid input", issues: parsed.error.issues }, 400);

  if (!env.GOOGLE_MAPS_KEY) {
    return c.json({ error: "GOOGLE_MAPS_KEY not configured" }, 503);
  }

  try {
    const upstream = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.GOOGLE_MAPS_KEY,
      },
      body: JSON.stringify({
        input: parsed.data.input,
        includedPrimaryTypes: ["street_address", "premise", "subpremise"],
        includedRegionCodes: ["us"],
      }),
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => "");
      return c.json(
        { error: "places_upstream_error", status: upstream.status, detail: detail.slice(0, 400) },
        502
      );
    }

    const body = (await upstream.json()) as { suggestions?: PlacesAutocompleteSuggestion[] };
    const suggestions = (body.suggestions ?? []).flatMap((s) => {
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
    return c.json({ suggestions });
  } catch (err) {
    return c.json({ error: "places_proxy_failed", detail: String(err) }, 500);
  }
});
