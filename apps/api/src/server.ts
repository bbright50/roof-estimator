import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env.ts";

const app = new Hono();

app.use("*", cors({ origin: "*" }));

app.get("/health", (c) => c.json({ ok: true, service: "roof-estimator-api" }));

export default {
  port: env.PORT,
  fetch: app.fetch,
};
