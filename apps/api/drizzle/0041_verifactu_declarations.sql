CREATE TABLE "verifactu_producer" (
	"deployment" text PRIMARY KEY NOT NULL,
	"producer" jsonb NOT NULL,
	"revision" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verifactu_declaration" (
	"id" uuid PRIMARY KEY NOT NULL,
	"deployment" text NOT NULL,
	"document" jsonb NOT NULL,
	"signed_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
