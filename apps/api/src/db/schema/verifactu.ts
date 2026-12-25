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
import { organization, user } from "./auth";
import { salesDocument } from "./sales";

/** One row per record, appended in chain order. The invoice, system, generation time and
 * predecessor in `data` never change on retries; the other columns track its delivery,
 * and keep the receipt even for a rejected or duplicate line. */
export const verifactuRecord = pgTable(
  "verifactu_record",
  {
    organizationId: uuid().notNull(),
    position: integer().notNull(),
    invoiceId: uuid().notNull(),
    revision: integer().notNull(),
    data: jsonb().$type<RecordData>().notNull(),
    incident: boolean().notNull().default(false),
    hasResponse: boolean().notNull().default(false),
    uncertain: boolean().notNull().default(false),
    result: jsonb().$type<LineResult>(),
    csv: text(),
    answeredAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.position] }),
    uniqueIndex().on(t.organizationId, t.invoiceId, t.revision),
    index()
      .on(t.organizationId, t.position)
      .where(sql`${t.answeredAt} is null`),
    check("verifactu_sequence", sql`${t.position} > 0 and ${t.revision} >= 0`),
    foreignKey({
      name: "verifactu_record_invoice_fk",
      columns: [t.organizationId, t.invoiceId],
      foreignColumns: [salesDocument.organizationId, salesDocument.id],
    }).onDelete("cascade"),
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

export const issuerCertificate = pgTable("verifactu_certificate", {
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

/** Who installed, replaced or removed a certificate and when. The fingerprint is public: never add secrets. */
export const certificateEvent = pgTable(
  "verifactu_certificate_event",
  {
    id: uuid().primaryKey(),
    organizationId: uuid()
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    action: text().$type<"installed" | "replaced" | "removed">().notNull(),
    fingerprint: text().notNull(),
    userId: uuid().references(() => user.id, { onDelete: "set null" }),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.organizationId, t.at)],
);

export const activation = pgTable("verifactu_activation", {
  organizationId: uuid()
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  revision: uuid().notNull(),
  issuer: text().notNull(),
  name: text().notNull(),
  region: text().notNull(),
  environment: text().notNull(),
  requestedBy: text().notNull(),
  verificationId: uuid(),
  activeFrom: timestamp({ withTimezone: true }),
  declarationId: text(),
  exit: text(),
  notified: boolean().notNull().default(false),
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
