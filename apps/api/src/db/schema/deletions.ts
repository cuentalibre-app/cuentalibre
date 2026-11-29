import type { PlanStatus } from "@cuentalibre/contracts";
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt } from "./columns";

/**
 * One anonymous row per deleted account, so churn can be counted after the user is gone:
 * when they signed up, when they left and, on instances that bill, the best plan among
 * the organizations deleted with them. Nothing here identifies the person.
 */
export const accountDeletion = pgTable("account_deletion", {
  id: uuid().primaryKey().defaultRandom(),
  signedUpAt: timestamp({ withTimezone: true }).notNull(),
  deletedAt: createdAt(),
  /** Null without billing, or when no organization went with the account. */
  plan: text().$type<PlanStatus>(),
});
