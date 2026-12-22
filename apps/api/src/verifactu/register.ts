import { and, desc, eq, sql } from "drizzle-orm";
import {
  priorRejection,
  verifactuCorrection,
  verifactuRecipientTaxId,
  validVerifactuName,
  type VerifactuInvoice,
} from "@cuentalibre/core";
import type { CorrectVerifactu } from "@cuentalibre/contracts";
import { ApiError } from "../errors";
import { enqueue } from "../outbox/outbox";
import type { Tx } from "../db/client";
import { salesDocument, verifactuFlow, verifactuRecord as records } from "../db/schema";
import { voidInvoice, type RegisterVerifactuInvoice } from "../sync/sales";
import { authorize, enrollment, mode } from "./activation";
import { denied, type Authority } from "./authority";
import { makeRecord } from "./record";

/**
 * What registers a new invoice, or undefined while the business issues outside VERI*FACTU.
 * applyCommands holds the organization's numbering lock through commit.
 */
export async function recordWriter(
  tx: Tx,
  organizationId: string,
  authority: Authority | null | undefined,
): Promise<RegisterVerifactuInvoice | undefined> {
  const policy = mode(await enrollment(tx, organizationId));
  if (policy === "legacy") return undefined;
  if (policy === "blocked" || !authority) denied();
  return (tx, organizationId, invoice) => append(tx, authority, organizationId, invoice, 0);
}

async function append(
  tx: Tx,
  authority: Authority,
  organizationId: string,
  invoice: VerifactuInvoice,
  revision: number,
  correction?: "X" | "N" | "S",
  voids?: true,
) {
  const { installation, verificationId } = await authorize(
    tx,
    authority,
    organizationId,
    invoice.issuer.taxId,
    invoice.issuedAt,
  );
  const [state] = await tx.select().from(verifactuFlow).where(eq(verifactuFlow.organizationId, organizationId));
  if (state?.deniedVerification === verificationId) denied();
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
    voids,
  );
  await tx
    .insert(records)
    .values({ organizationId, invoiceId: invoice.id, position, revision, data, incident: state?.incident });
  if (!last) await tx.insert(verifactuFlow).values({ organizationId });
  await enqueue(tx, { organizationId, topic: "verifactu", key: "verifactu" });
}

/**
 * A correction appends one link and keeps the previous response. A recipient
 * correction also rewrites the invoice's frozen client, so the invoice and the
 * record the AEAT holds name the same recipient. A resend repeats the same data
 * with the current time. An invoice whose number another one holds at the AEAT is
 * voided, here and with its own record. Only records the AEAT has not
 * accepted cleanly can be corrected, so an accepted invoice never changes.
 */
export async function registerCorrection(
  tx: Tx,
  authority: Authority,
  organizationId: string,
  command: CorrectVerifactu,
) {
  const { id, changes, revision } = command;
  const [prior] = await tx
    .select({ revision: records.revision, data: records.data, result: records.result, answeredAt: records.answeredAt })
    .from(records)
    .where(and(eq(records.organizationId, organizationId), eq(records.invoiceId, id)))
    .orderBy(desc(records.revision))
    .limit(1);
  if (!prior?.answeredAt || !prior.result || prior.revision !== revision)
    throw new ApiError(409, "verifactu_stale", "The record is missing, pending or already corrected.");
  const { data, result } = prior;
  const target = verifactuCorrection(result, !!data.recipient.other);
  const voids = "void" in changes || data.voids;
  const issuerName = "issuerName" in changes ? changes.issuerName : data.issuer.name;
  const { other } = data.recipient;
  const recipient =
    "recipient" in changes
      ? {
          name: changes.recipient.name,
          taxId: verifactuRecipientTaxId(changes.recipient.taxId, other) ?? "",
          ...(other && { other }),
        }
      : data.recipient;
  const allowed =
    "resend" in changes || "void" in changes
      ? target === ("resend" in changes ? "resend" : "void") && !("void" in changes && data.voids)
      : "issuerName" in changes
        ? target === "issuer" && validVerifactuName(issuerName) && issuerName !== data.issuer.name
        : target === "recipient" &&
          validVerifactuName(recipient.name) &&
          !!recipient.taxId &&
          recipient.taxId !== data.issuer.taxId &&
          (recipient.name !== data.recipient.name || recipient.taxId !== data.recipient.taxId);
  if (!allowed) throw new ApiError(400, "verifactu_correction", "The change does not match the AEAT error.");
  const invoice: VerifactuInvoice = {
    ...data,
    issuer: { ...data.issuer, name: issuerName },
    recipient,
    issuedAt: new Date(),
  };
  if ("void" in changes) await voidInvoice(tx, organizationId, id);
  await append(
    tx,
    authority,
    organizationId,
    invoice,
    revision + 1,
    voids ? undefined : priorRejection(result.status === "Incorrecto", data.correction),
    voids,
  );
  if ("recipient" in changes)
    await tx
      .update(salesDocument)
      .set({
        clientSnapshot: sql`${salesDocument.clientSnapshot} || ${JSON.stringify({ name: recipient.name, taxId: recipient.taxId })}::jsonb`,
      })
      .where(and(eq(salesDocument.organizationId, organizationId), eq(salesDocument.id, id)));
}
