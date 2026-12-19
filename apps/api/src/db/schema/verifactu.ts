import type { Declaration, Producer, CensusResult } from "@cuentalibre/contracts";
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
    incident: boolean().notNull().default(false),
    hasResponse: boolean().notNull().default(false),
    uncertain: boolean().notNull().default(false),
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
  failures: integer().notNull().default(0),
  suspended: boolean().notNull().default(false),
  deniedVerification: text(),
});

/** One original SOAP envelope per attempt, even for a thousand-line batch. */
export const verifactuResponse = pgTable(
  "verifactu_response",
  {
    id: uuid().primaryKey(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    positions: integer().array().notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    xml: text().notNull(),
  },
  (t) => [index().on(t.organizationId)],
);

export const censusCheck = pgTable(
  "verifactu_census",
  {
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    taxId: text().notNull(),
    name: text().notNull(),
    result: text().$type<CensusResult>().notNull(),
    checkedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.taxId, t.name] })],
);

export const localCertificate = pgTable("verifactu_certificate", {
  organizationId: uuid()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  holder: text().notNull(),
  taxId: text().notNull(),
  fingerprint: text().notNull(),
  expires: timestamp({ withTimezone: true }).notNull(),
  sealed: text().notNull(),
  notified: integer(),
});

/** Internal evidence is never returned through sync or organization settings. */
export const activation = pgTable("verifactu_activation", {
  organizationId: uuid()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  revision: uuid().notNull(),
  issuer: text().notNull(),
  name: text().notNull(),
  region: text().notNull(),
  environment: text().notNull(),
  proxy: text(),
  requestedBy: text().notNull(),
  evidence: text(),
  reviewedAt: timestamp({ withTimezone: true }),
  validFrom: timestamp({ withTimezone: true }),
  validUntil: timestamp({ withTimezone: true }),
  verificationId: uuid(),
  activeFrom: timestamp({ withTimezone: true }),
  declarationId: text(),
  exit: text(),
  notified: boolean().notNull().default(false),
  sii: boolean().notNull().default(false),
});

// Installation-wide, independent of tenant lifecycle. Never cascade from an organization or user.
export const producerProfile = pgTable("verifactu_producer", {
  deployment: text().primaryKey(),
  producer: jsonb().$type<Producer>().notNull(),
  revision: uuid().notNull(),
});
export const signedDeclaration = pgTable("verifactu_declaration", {
  id: uuid().primaryKey(),
  deployment: text().notNull(),
  document: jsonb().$type<Declaration & { written: string }>().notNull(),
  signedBy: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});
