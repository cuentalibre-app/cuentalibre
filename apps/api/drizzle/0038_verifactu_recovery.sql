CREATE TABLE "verifactu_census" (
	"organization_id" uuid NOT NULL,
	"tax_id" text NOT NULL,
	"name" text NOT NULL,
	"result" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verifactu_census_organization_id_tax_id_name_pk" PRIMARY KEY("organization_id","tax_id","name")
);
--> statement-breakpoint
CREATE TABLE "verifactu_response" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"positions" integer[] NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"xml" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verifactu_flow" ADD COLUMN "failures" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_flow" ADD COLUMN "suspended" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_flow" ADD COLUMN "denied_verification" text;--> statement-breakpoint
ALTER TABLE "verifactu_outbox" ADD COLUMN "incident" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_outbox" ADD COLUMN "has_response" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_outbox" ADD COLUMN "uncertain" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_census" ADD CONSTRAINT "verifactu_census_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_response" ADD CONSTRAINT "verifactu_response_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verifactu_response_organization_id_index" ON "verifactu_response" USING btree ("organization_id");
--> statement-breakpoint
-- An expired lease from the previous worker still needs reconciliation.
UPDATE verifactu_outbox o SET uncertain = true FROM verifactu_flow f
WHERE o.organization_id = f.organization_id AND o.answered_at IS NULL
  AND f.lease IS NOT NULL AND o.position <= f.batch_end;
--> statement-breakpoint
UPDATE verifactu_outbox SET uncertain = true, answered_at = NULL WHERE result->>'code' = '3000';
--> statement-breakpoint
INSERT INTO outbox (organization_id, topic, key)
SELECT DISTINCT organization_id, 'verifactu', 'verifactu'
FROM verifactu_outbox WHERE answered_at IS NULL ON CONFLICT DO NOTHING;
