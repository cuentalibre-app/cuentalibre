import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { certificateWarning } from "@cuentalibre/core";
import { ownerEmails } from "../billing/retention-job";
import type { Db } from "../db/client";
import { issuerCertificate as cert, organization } from "../db/schema";
import type { Mailer } from "../email/mailer";
import { notify } from "./worker";

export async function sendReminders(db: Db, mailer: Mailer, now = new Date()) {
  // The SQL window includes both Madrid daylight-saving transitions.
  const due = await db
    .select({ id: cert.organizationId })
    .from(cert)
    .where(
      and(
        gt(cert.expires, now),
        lt(cert.expires, sql`${now.toISOString()}::timestamptz + interval '32 days'`),
        or(isNull(cert.notified), eq(cert.notified, 30)),
      ),
    );
  let failed = false;
  for (const { id } of due) {
    try {
      await db.transaction(async (tx) => {
        const [row] = await tx
          .select({ expires: cert.expires, notified: cert.notified, name: organization.name })
          .from(cert)
          .innerJoin(organization, eq(organization.id, cert.organizationId))
          .where(eq(cert.organizationId, id))
          .for("update", { of: cert, skipLocked: true });
        if (!row) return;
        const warning = certificateWarning(row.expires, now);
        const days = warning === "week" ? 7 : warning === "month" ? 30 : null;
        if (!days || (row.notified && row.notified <= days)) return;
        const to = await ownerEmails(tx, id);
        if (!to.length) throw new Error("Missing owner");
        const date = row.expires.toLocaleString("es-ES", {
          timeZone: "Europe/Madrid",
          dateStyle: "long",
          timeStyle: "short",
        });
        await mailer.send({
          fromName: "cuentalibre",
          to,
          cc: [],
          attachments: [],
          subject: "Tu certificado de VERI*FACTU caduca pronto",
          text: `El certificado de ${row.name} caduca el ${date} (hora peninsular). Sustitúyelo en Configuración → Datos de la empresa para evitar que se interrumpan la emisión y los envíos de VERI*FACTU.`,
        });
        await tx.update(cert).set({ notified: days }).where(eq(cert.organizationId, id));
      });
    } catch {
      failed = true;
    }
  }
  if (failed) throw new Error("Certificate notification failed");
}

export function startReminders(db: Db, mailer: Mailer, webhook?: string) {
  let pending: Promise<void> | undefined;
  async function check() {
    try {
      await sendReminders(db, mailer);
      if (webhook) await notify(webhook, false, true);
    } catch {
      console.warn("Could not send certificate reminders");
      if (webhook) await notify(webhook, true, true);
    }
  }
  function run() {
    pending ??= check().finally(() => {
      pending = undefined;
    });
  }
  run();
  const timer = setInterval(run, 3600000);
  return async () => {
    clearInterval(timer);
    await pending;
  };
}
