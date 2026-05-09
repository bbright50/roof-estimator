import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import type { PipelineEvent } from "@roof/shared";

class EventBus {
  private listeners = new Map<string, ((e: PipelineEvent) => void)[]>();
  emit(id: string, event: PipelineEvent) {
    for (const fn of this.listeners.get(id) ?? []) fn(event);
  }
  subscribe(id: string, fn: (e: PipelineEvent) => void): () => void {
    const arr = this.listeners.get(id) ?? [];
    arr.push(fn);
    this.listeners.set(id, arr);
    return () => {
      const cur = this.listeners.get(id) ?? [];
      this.listeners.set(
        id,
        cur.filter((f) => f !== fn)
      );
    };
  }
}
export const eventBus = new EventBus();

export const stream = new Hono();

stream.get("/api/estimates/:id/stream", (c) => {
  const id = c.req.param("id");
  return streamSSE(c, async (s) => {
    let done = false;
    const unsubscribe = eventBus.subscribe(id, async (event) => {
      await s.writeSSE({ data: JSON.stringify(event) });
      if (event.step === "narrative" && event.status === "done") done = true;
    });
    while (!done) await new Promise((r) => setTimeout(r, 200));
    unsubscribe();
  });
});
