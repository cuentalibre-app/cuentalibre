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
ALTER TABLE "verifactu_certificate" ADD CONSTRAINT "verifactu_certificate_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;