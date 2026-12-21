-- A reviewed proxy grant is not an activation with the business's own certificate: suspend it until the business activates again.
UPDATE "verifactu_activation" SET "revision" = gen_random_uuid(), "verification_id" = NULL, "declaration_id" = NULL, "requested_by" = '' WHERE "proxy" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "verifactu_activation" DROP COLUMN "proxy";--> statement-breakpoint
ALTER TABLE "verifactu_activation" DROP COLUMN "evidence";--> statement-breakpoint
ALTER TABLE "verifactu_activation" DROP COLUMN "reviewed_at";--> statement-breakpoint
ALTER TABLE "verifactu_activation" DROP COLUMN "valid_from";--> statement-breakpoint
ALTER TABLE "verifactu_activation" DROP COLUMN "valid_until";