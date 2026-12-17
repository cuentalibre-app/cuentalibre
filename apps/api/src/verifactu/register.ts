import { and, desc, eq } from "drizzle-orm";
import type { VerifactuInvoice } from "@cuentalibre/core";
import type { Tx } from "../db/client";
import { verifactuFlow, verifactuOutbox as outbox, verifactuRecord as records } from "../db/schema";
import type { RegisterVerifactuInvoice } from "../sync/sales";
import { authorize, type Authority } from "./authority";
import { makeRecord } from "./record";

/** applyCommands holds the organization's numbering lock through commit. */
export function recordWriter(authority: Authority): RegisterVerifactuInvoice {
  return (tx, organizationId, invoice) => append(tx, authority, organizationId, invoice, 0);
}

async function append(
  tx: Tx,
  authority: Authority,
  organizationId: string,
  invoice: VerifactuInvoice,
  revision: number,
  correction?: "X" | "N" | "S",
) {
  const { installation } = await authorize(tx, authority, organizationId, invoice.issuer.taxId, invoice.issuedAt);
  const [last] = await tx
    .select()
    .from(records)
    .where(eq(records.organizationId, organizationId))
    .orderBy(desc(records.position))
    .limit(1);
  const prev = last?.data;
  if (
    prev &&
    (prev.issuer.taxId !== invoice.issuer.taxId ||
      prev.environment !== installation.environment ||
      prev.deployment !== installation.deployment ||
      prev.installation !== installation.installation)
  )
    throw new Error("VERI*FACTU chain mismatch");
  const position = (last?.position ?? 0) + 1;
  const data = await makeRecord(
    invoice,
    installation,
    prev ? { taxId: prev.issuer.taxId, number: prev.number, issuedOn: prev.issuedOn, hash: prev.hash } : null,
    correction,
  );
  await tx.insert(records).values({ organizationId, invoiceId: invoice.id, position, revision, data });
  await tx.insert(outbox).values({ organizationId, position });
  if (!last) await tx.insert(verifactuFlow).values({ organizationId });
}

/** For #266. A correction adds a link, never overwrites the previously issued invoice or receipt.
 * Called from an organization-locked command, with the corrected fields validated server-side. */
export async function registerCorrection(
  tx: Tx,
  authority: Authority,
  organizationId: string,
  invoiceId: string,
  changes: { issuerName?: string; recipient?: VerifactuInvoice["recipient"] },
) {
  const [prior] = await tx
    .select({ revision: records.revision, data: records.data, result: outbox.result })
    .from(records)
    .innerJoin(outbox, and(eq(records.organizationId, outbox.organizationId), eq(records.position, outbox.position)))
    .where(and(eq(records.organizationId, organizationId), eq(records.invoiceId, invoiceId)))
    .orderBy(desc(records.revision))
    .limit(1);
  if (
    !prior?.result ||
    prior.result.status === "Correcto" ||
    prior.result.code === "3000" ||
    (!changes.issuerName && !changes.recipient)
  )
    throw new Error("Cannot correct this VERI*FACTU record");
  const invoice: VerifactuInvoice = {
    ...prior.data,
    issuer: { ...prior.data.issuer, name: changes.issuerName ?? prior.data.issuer.name },
    recipient: changes.recipient ?? prior.data.recipient,
    issuedAt: new Date(),
  };
  const missing = !prior.data.correction || prior.data.correction === "X";
  const rejection = prior.result.status === "Incorrecto" ? (missing ? "X" : "S") : "N";
  await append(tx, authority, organizationId, invoice, prior.revision + 1, rejection);
}
