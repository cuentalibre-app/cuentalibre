CREATE TABLE "verifactu_flow" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"wait_seconds" integer DEFAULT 60 NOT NULL,
	"next_at" timestamp with time zone,
	"lease" uuid,
	"batch_end" integer,
	"locked_until" timestamp with time zone,
	"incident" boolean DEFAULT false NOT NULL,
	"fault" text
);
--> statement-breakpoint
CREATE TABLE "verifactu_outbox" (
	"organization_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"result" jsonb,
	"csv" text,
	"answered_at" timestamp with time zone,
	CONSTRAINT "verifactu_outbox_organization_id_position_pk" PRIMARY KEY("organization_id","position")
);
--> statement-breakpoint
CREATE TABLE "verifactu_record" (
	"organization_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"invoice_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "verifactu_record_organization_id_position_pk" PRIMARY KEY("organization_id","position"),
	CONSTRAINT "verifactu_sequence" CHECK ("verifactu_record"."position" > 0 and "verifactu_record"."revision" >= 0)
);
--> statement-breakpoint
ALTER TABLE "verifactu_flow" ADD CONSTRAINT "verifactu_flow_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_outbox" ADD CONSTRAINT "verifactu_outbox_record_fk" FOREIGN KEY ("organization_id","position") REFERENCES "public"."verifactu_record"("organization_id","position") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD CONSTRAINT "verifactu_record_invoice_fk" FOREIGN KEY ("organization_id","invoice_id") REFERENCES "public"."sales_document"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verifactu_outbox_organization_id_position_index" ON "verifactu_outbox" USING btree ("organization_id","position") WHERE "verifactu_outbox"."answered_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "verifactu_record_organization_id_invoice_id_revision_index" ON "verifactu_record" USING btree ("organization_id","invoice_id","revision");