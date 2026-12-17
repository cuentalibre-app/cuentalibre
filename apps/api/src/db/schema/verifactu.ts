import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { RecordData } from "../../verifactu/record";
import type { LineResult } from "../../verifactu/response";
import { organization } from "./auth";
import { salesDocument } from "./sales";

/** Append only. The invoice, system, generation time and predecessor never change on retries. */
export const verifactuRecord = pgTable(
  "verifactu_record",
  {
    organizationId: uuid().notNull(),
    position: integer().notNull(),
    invoiceId: uuid().notNull(),
    revision: integer().notNull(),
    data: jsonb().$type<RecordData>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.position] }),
    uniqueIndex().on(t.organizationId, t.invoiceId, t.revision),
    check("verifactu_sequence", sql`${t.position} > 0 and ${t.revision} >= 0`),
    foreignKey({
      name: "verifactu_record_invoice_fk",
      columns: [t.organizationId, t.invoiceId],
      foreignColumns: [salesDocument.organizationId, salesDocument.id],
    }).onDelete("cascade"),
  ],
);

/** One delivery per record. Keep the receipt even for a rejected or duplicate line. */
export const verifactuOutbox = pgTable(
  "verifactu_outbox",
  {
    organizationId: uuid().notNull(),
    position: integer().notNull(),
    result: jsonb().$type<LineResult>(),
    csv: text(),
    answeredAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.position] }),
    foreignKey({
      name: "verifactu_outbox_record_fk",
      columns: [t.organizationId, t.position],
      foreignColumns: [verifactuRecord.organizationId, verifactuRecord.position],
    }).onDelete("cascade"),
    index()
      .on(t.organizationId, t.position)
      .where(sql`${t.answeredAt} is null`),
  ],
);

/** Serialize dispatch without holding an open database transaction during HTTPS. */
export const verifactuFlow = pgTable("verifactu_flow", {
  organizationId: uuid()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  waitSeconds: integer().notNull().default(60),
  nextAt: timestamp({ withTimezone: true }),
  lease: uuid(),
  /** Freeze the range to reconcile even if more invoices arrive while sending. */
  batchEnd: integer(),
  lockedUntil: timestamp({ withTimezone: true }),
  incident: boolean().notNull().default(false),
  fault: text(),
});
