CREATE TABLE IF NOT EXISTS "estimates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"address" text NOT NULL,
	"place_id" text,
	"lat" numeric,
	"lng" numeric,
	"material" text NOT NULL,
	"roof_area_sqft" numeric,
	"avg_pitch_degrees" numeric,
	"segment_count" integer,
	"imagery_quality" text,
	"solar_api_raw" jsonb,
	"tiers" jsonb NOT NULL,
	"pricing_table_version" text,
	"llm_provider" text,
	"generated_at" timestamp with time zone NOT NULL
);
