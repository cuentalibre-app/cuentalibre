CREATE TABLE "trial_notice" (
	"organization_id" uuid NOT NULL,
	"notice" text NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trial_notice_organization_id_notice_pk" PRIMARY KEY("organization_id","notice")
);
--> statement-breakpoint
ALTER TABLE "trial_notice" ADD CONSTRAINT "trial_notice_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;