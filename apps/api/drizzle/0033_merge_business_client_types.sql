-- Preserve both classifications used by the initial client type selector.
UPDATE "contact" SET "client_type" = 'business' WHERE "client_type" IN ('professional', 'company');--> statement-breakpoint
UPDATE "sales_document" SET "client_type" = 'business' WHERE "client_type" IN ('professional', 'company');
