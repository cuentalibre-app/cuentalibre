CREATE TABLE "verifactu_activation" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"revision" uuid NOT NULL,
	"issuer" text NOT NULL,
	"name" text NOT NULL,
	"region" text NOT NULL,
	"environment" text NOT NULL,
	"proxy" text,
	"requested_by" text NOT NULL,
	"evidence" text,
	"reviewed_at" timestamp with time zone,
	"valid_from" timestamp with time zone,
	"valid_until" timestamp with time zone,
	"verification_id" uuid,
	"active_from" timestamp with time zone,
	"declaration_id" text,
	"exit" text,
	"notified" boolean DEFAULT false NOT NULL,
	"sii" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "verifactu_activation" ADD CONSTRAINT "verifactu_activation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;