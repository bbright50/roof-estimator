import { pgTable, uuid, text, timestamp, numeric, integer, jsonb } from "drizzle-orm/pg-core";
import type { EdgeBreakdown, Tier } from "@roof/shared";

export const estimates = pgTable("estimates", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),

  address: text("address").notNull(),
  placeId: text("place_id"),
  lat: numeric("lat"),
  lng: numeric("lng"),
  material: text("material").notNull(),

  roofAreaSqft: numeric("roof_area_sqft"),
  avgPitchDegrees: numeric("avg_pitch_degrees"),
  segmentCount: integer("segment_count"),
  imageryQuality: text("imagery_quality"),
  solarApiRaw: jsonb("solar_api_raw"),
  edgeBreakdown: jsonb("edge_breakdown").$type<EdgeBreakdown | null>(),

  tiers: jsonb("tiers").$type<Tier[]>().notNull(),

  pricingTableVersion: text("pricing_table_version"),
  llmProvider: text("llm_provider"),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
});

export type EstimateRow = typeof estimates.$inferSelect;
export type EstimateInsert = typeof estimates.$inferInsert;
