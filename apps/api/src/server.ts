import { Hono } from "hono";
import { cors } from "hono/cors";
import { env } from "./env.ts";
import { estimates } from "./routes/estimates.ts";
import { stream } from "./routes/stream.ts";
import { places } from "./routes/places.ts";

const app = new Hono();
app.use("*", cors({ origin: "*" }));
app.get("/health", (c) => c.json({ ok: true, service: "roof-estimator-api" }));
app.route("/", estimates);
app.route("/", stream);
app.route("/", places);

export default { port: env.PORT, fetch: app.fetch };
