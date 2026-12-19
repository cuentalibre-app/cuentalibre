import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { newId } from "@cuentalibre/core";
import type { Tx } from "../db/client";
import { activation, membership } from "../db/schema";
import { denied } from "./authority";
import { enrollment, tenant, currentIdentity } from "./activation";

const evidence = z.string().trim().min(1).max(128);
export const reviewSchema = z
  .object({
    organizationId: z.uuid(),
    revision: z.uuid(),
    issuer: z.string(),
    environment: z.enum(["test", "production"]),
  })
  .and(
    z.discriminatedUnion("decision", [
      z.object({
        decision: z.literal("verify"),
        proxy: z.string(),
        power: z.literal("IZ860"),
        grantRef: evidence,
        accountRef: evidence,
        validFrom: z.iso.datetime(),
        validUntil: z.iso.datetime(),
      }),
      z.object({ decision: z.enum(["revoke", "sii"]) }),
    ]),
  );

/** Operator-only. Never mount as an HTTP endpoint or accept a review in sync. */
export async function review(tx: Tx, input: z.infer<typeof reviewSchema>) {
  const id = input.organizationId;
  const row = await enrollment(tx, id);
  if (
    !row ||
    row.revision !== input.revision ||
    row.issuer !== input.issuer ||
    row.environment !== input.environment ||
    row.sii
  )
    denied();
  const revision = newId();
  if (input.decision !== "revoke" && !(await currentIdentity(tx, row))) denied();
  if (input.decision !== "verify") {
    await tx
      .update(activation)
      .set({
        revision,
        verificationId: null,
        evidence: null,
        reviewedAt: null,
        declarationId: null,
        requestedBy: "",
        sii: input.decision === "sii",
      })
      .where(tenant(id));
    return;
  }
  if (!row.requestedBy || row.declarationId) denied();
  const [admin] = await tx
    .select({ id: membership.id })
    .from(membership)
    .where(
      and(
        eq(membership.organizationId, id),
        eq(membership.userId, row.requestedBy),
        inArray(membership.role, ["admin", "owner"]),
      ),
    );
  const validFrom = new Date(input.validFrom),
    validUntil = new Date(input.validUntil),
    reviewedAt = new Date();
  if (
    !admin ||
    !row.proxy ||
    row.proxy !== input.proxy ||
    row.verificationId ||
    input.accountRef === input.grantRef ||
    !(validFrom <= reviewedAt && reviewedAt < validUntil)
  )
    denied();
  await tx
    .update(activation)
    .set({
      revision,
      verificationId: newId(),
      reviewedAt,
      validFrom,
      validUntil,
      evidence: JSON.stringify({ grant: input.grantRef, account: input.accountRef }),
    })
    .where(tenant(id));
}
