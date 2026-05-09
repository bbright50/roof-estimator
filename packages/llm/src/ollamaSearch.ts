/**
 * Ollama Cloud's native web_search endpoint.
 * Returns results with FULL page body content (not just snippets), so the LLM
 * has actual prices to extract from rather than truncated previews.
 *
 * Endpoint: https://ollama.com/api/web_search
 * Auth: Bearer <Ollama Cloud API key> (same key used for chat completions)
 */
export interface OllamaSearchResult {
  title: string;
  url: string;
  content: string;
}

export async function ollamaWebSearch(
  query: string,
  apiKey: string,
  maxResults = 5
): Promise<OllamaSearchResult[]> {
  if (!apiKey || apiKey === "ollama") return [];
  const res = await fetch("https://ollama.com/api/web_search", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query, max_results: maxResults }),
  });
  if (!res.ok) return [];
  const body = (await res.json()) as { results?: OllamaSearchResult[] };
  return body.results ?? [];
}
