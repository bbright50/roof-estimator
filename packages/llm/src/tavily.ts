export interface TavilyResult {
  title: string;
  url: string;
  content: string;
  score: number;
}

export async function tavilySearch(
  query: string,
  apiKey: string,
  topK = 5
): Promise<TavilyResult[]> {
  if (!apiKey) return [];
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "basic",
      max_results: topK,
      include_answer: false,
    }),
  });
  if (!res.ok) return [];
  const body = (await res.json()) as { results?: TavilyResult[] };
  return body.results ?? [];
}
