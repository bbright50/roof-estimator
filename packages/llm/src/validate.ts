import { z } from "zod";

export const NarrativeJsonSchema = z.object({
  tiers: z
    .array(
      z.object({
        grade: z.enum(["good", "better", "best"]),
        headline: z.string().min(1),
        benefits: z.array(z.string()).length(4),
        tradeoffs: z.array(z.string()).length(2),
      })
    )
    .length(3),
});
export type NarrativeJson = z.infer<typeof NarrativeJsonSchema>;

export function parseNarrativeJson(raw: string): NarrativeJson {
  let s = raw.trim();
  // strip ```json ... ``` or ``` ... ```
  s = s.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "");
  // first { to last }
  const first = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (first >= 0 && last > first) s = s.slice(first, last + 1);
  const obj = JSON.parse(s);
  return NarrativeJsonSchema.parse(obj);
}
