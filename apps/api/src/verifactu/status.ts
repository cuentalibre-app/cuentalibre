import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { verifactuCorrection, verifactuVoided } from "@cuentalibre/core";
import type { VerifactuState } from "@cuentalibre/contracts";
import type { Tx } from "../db/client";
import { verifactuFlow as flow, verifactuRecord as records } from "../db/schema";

export async function invoiceStates(tx: Tx, org: string, ids?: string[]) {
  const rows = await tx
    .selectDistinctOn([records.invoiceId], {
      id: records.invoiceId,
      revision: records.revision,
      generatedAt: sql<string>`${records.data}->>'generatedAt'`,
      qrUrl: sql<string>`${records.data}->>'qrUrl'`,
      recipient: sql<typeof records.$inferSelect.data.recipient>`${records.data}->'recipient'`,
      issuerName: sql<string>`${records.data}->'issuer'->>'name'`,
      voids: sql<boolean | null>`(${records.data}->>'voids')::boolean`,
      hasResponse: records.hasResponse,
      result: records.result,
      csv: records.csv,
      answeredAt: records.answeredAt,
      uncertain: records.uncertain,
      suspended: flow.suspended,
      fault: flow.fault,
    })
    .from(records)
    .innerJoin(flow, eq(records.organizationId, flow.organizationId))
    .where(and(eq(records.organizationId, org), ids ? inArray(records.invoiceId, ids) : undefined))
    .orderBy(records.invoiceId, desc(records.revision));
  return new Map(
    rows.map((r): [string, VerifactuState] => {
      const { result, revision, generatedAt, qrUrl, recipient } = r;
      const voided = !!r.voids && !!result && verifactuVoided(result);
      const target = result && r.answeredAt && !voided && verifactuCorrection(result, !!recipient.other);
      const status = !r.answeredAt
        ? "pending"
        : voided
          ? "voided"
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
          qrUrl,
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
                ? { target, ...recipient }
                : target
                  ? { target }
                  : undefined,
        },
      ];
    }),
  );
}
