import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { verifactuCorrection } from "@cuentalibre/core";
import type { VerifactuState } from "@cuentalibre/contracts";
import type { Tx } from "../db/client";
import { verifactuFlow as flow, verifactuOutbox as outbox, verifactuRecord as records } from "../db/schema";

export async function invoiceStates(tx: Tx, org: string, ids?: string[]) {
  const rows = await tx
    .selectDistinctOn([records.invoiceId], {
      id: records.invoiceId,
      revision: records.revision,
      generatedAt: sql<string>`${records.data}->>'generatedAt'`,
      recipient: sql<typeof records.$inferSelect.data.recipient>`${records.data}->'recipient'`,
      issuerName: sql<string>`${records.data}->'issuer'->>'name'`,
      hasResponse: outbox.hasResponse,
      result: outbox.result,
      csv: outbox.csv,
      answeredAt: outbox.answeredAt,
      uncertain: outbox.uncertain,
      suspended: flow.suspended,
      fault: flow.fault,
    })
    .from(records)
    .innerJoin(outbox, and(eq(records.organizationId, outbox.organizationId), eq(records.position, outbox.position)))
    .innerJoin(flow, eq(records.organizationId, flow.organizationId))
    .where(and(eq(records.organizationId, org), ids ? inArray(records.invoiceId, ids) : undefined))
    .orderBy(records.invoiceId, desc(records.revision));
  return new Map(
    rows.map((r): [string, VerifactuState] => {
      const { result, revision, generatedAt, recipient } = r;
      const target = result && r.answeredAt && verifactuCorrection(result, !!recipient.other);
      const status = !r.answeredAt
        ? "pending"
        : result?.status === "Correcto"
          ? "accepted"
          : result?.status === "AceptadoConErrores"
            ? "warnings"
            : "rejected";
      return [
        r.id,
        {
          revision,
          generatedAt,
          status,
          hasResponse: r.hasResponse || revision > 0,
          csv: r.csv ?? undefined,
          code: result?.code,
          description: result?.description,
          pause: r.answeredAt
            ? undefined
            : r.suspended
              ? "authorization"
              : r.fault
                ? "fault"
                : r.uncertain
                  ? "reconciling"
                  : undefined,
          correction:
            target === "issuer"
              ? { target, name: r.issuerName }
              : target === "recipient"
                ? { target, name: recipient.name, taxId: recipient.taxId }
                : undefined,
        },
      ];
    }),
  );
}
