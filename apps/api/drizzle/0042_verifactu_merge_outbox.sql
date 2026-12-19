ALTER TABLE "verifactu_record" ADD COLUMN "incident" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD COLUMN "has_response" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD COLUMN "uncertain" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD COLUMN "result" jsonb;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD COLUMN "csv" text;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD COLUMN "answered_at" timestamp with time zone;--> statement-breakpoint
UPDATE "verifactu_record" r SET incident = o.incident, has_response = o.has_response, uncertain = o.uncertain,
  result = o.result, csv = o.csv, answered_at = o.answered_at
FROM "verifactu_outbox" o WHERE o.organization_id = r.organization_id AND o.position = r.position;--> statement-breakpoint
DROP TABLE "verifactu_outbox" CASCADE;--> statement-breakpoint
CREATE INDEX "verifactu_record_organization_id_position_index" ON "verifactu_record" USING btree ("organization_id","position") WHERE "verifactu_record"."answered_at" is null;
