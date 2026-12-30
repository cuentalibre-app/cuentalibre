CREATE TABLE "verifactu_activation" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"revision" uuid NOT NULL,
	"issuer" text NOT NULL,
	"name" text NOT NULL,
	"region" text NOT NULL,
	"environment" text NOT NULL,
	"requested_by" text NOT NULL,
	"verification_id" uuid,
	"active_from" timestamp with time zone,
	"declaration_id" text,
	"exit" text,
	"notified" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verifactu_census" (
	"organization_id" uuid NOT NULL,
	"tax_id" text NOT NULL,
	"name" text NOT NULL,
	"result" text NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "verifactu_census_organization_id_tax_id_name_pk" PRIMARY KEY("organization_id","tax_id","name")
);
--> statement-breakpoint
CREATE TABLE "verifactu_certificate_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"action" text NOT NULL,
	"fingerprint" text NOT NULL,
	"user_id" uuid,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "verifactu_certificate" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"holder" text NOT NULL,
	"tax_id" text NOT NULL,
	"fingerprint" text NOT NULL,
	"expires" timestamp with time zone NOT NULL,
	"sealed" text NOT NULL,
	"notified" integer
);
--> statement-breakpoint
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
--> statement-breakpoint
CREATE TABLE "verifactu_flow" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"wait_seconds" integer DEFAULT 60 NOT NULL,
	"next_at" timestamp with time zone,
	"lease" uuid,
	"batch_end" integer,
	"locked_until" timestamp with time zone,
	"incident" boolean DEFAULT false NOT NULL,
	"fault" text,
	"failures" integer DEFAULT 0 NOT NULL,
	"suspended" boolean DEFAULT false NOT NULL,
	"denied_verification" text
);
--> statement-breakpoint
CREATE TABLE "verifactu_record" (
	"organization_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"invoice_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"data" jsonb NOT NULL,
	"incident" boolean DEFAULT false NOT NULL,
	"has_response" boolean DEFAULT false NOT NULL,
	"uncertain" boolean DEFAULT false NOT NULL,
	"result" jsonb,
	"csv" text,
	"answered_at" timestamp with time zone,
	CONSTRAINT "verifactu_record_organization_id_position_pk" PRIMARY KEY("organization_id","position"),
	CONSTRAINT "verifactu_sequence" CHECK ("verifactu_record"."position" > 0 and "verifactu_record"."revision" >= 0)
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
ALTER TABLE "verifactu_activation" ADD CONSTRAINT "verifactu_activation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_census" ADD CONSTRAINT "verifactu_census_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_certificate_event" ADD CONSTRAINT "verifactu_certificate_event_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_certificate_event" ADD CONSTRAINT "verifactu_certificate_event_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_certificate" ADD CONSTRAINT "verifactu_certificate_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_flow" ADD CONSTRAINT "verifactu_flow_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_record" ADD CONSTRAINT "verifactu_record_invoice_fk" FOREIGN KEY ("organization_id","invoice_id") REFERENCES "public"."sales_document"("organization_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "verifactu_response" ADD CONSTRAINT "verifactu_response_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "verifactu_certificate_event_organization_id_at_index" ON "verifactu_certificate_event" USING btree ("organization_id","at");--> statement-breakpoint
CREATE UNIQUE INDEX "verifactu_record_organization_id_invoice_id_revision_index" ON "verifactu_record" USING btree ("organization_id","invoice_id","revision");--> statement-breakpoint
CREATE INDEX "verifactu_record_organization_id_position_index" ON "verifactu_record" USING btree ("organization_id","position") WHERE "verifactu_record"."answered_at" is null;--> statement-breakpoint
CREATE INDEX "verifactu_response_organization_id_index" ON "verifactu_response" USING btree ("organization_id");