import { isDeepStrictEqual } from "node:util";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { declarationText, type DeclarationAction, type Declarations, type Producer } from "@cuentalibre/contracts";
import { checkSpanishTaxId, newId, verifactuToday } from "@cuentalibre/core";
import type { Tx } from "../db/client";
import { activation, producerProfile as profile, signedDeclaration as archive, user } from "../db/schema";
import type { Env } from "../env";
import { denied } from "./authority";
import { system, type Installation } from "./record";

type Deployment = Installation["deployment"];
export function template(mode: Deployment) {
  return {
    systemName: system.name,
    systemId: system.id,
    version: system.version,
    text: [
      "DECLARACIÓN RESPONSABLE DEL SISTEMA INFORMÁTICO DE FACTURACIÓN",
      "a) Nombre del sistema informático: " + system.name,
      "b) Código identificador del sistema: " + system.id,
      "c) Identificador completo de la versión: " + system.version,
      "d) Componentes y funciones: equipo o móvil con navegador, servidor con Node.js y PostgreSQL, almacenamiento persistente y conexión a Internet. Aplicación web para emitir facturas, generar registros encadenados y remitirlos a la AEAT. " +
        (mode === "cloud"
          ? "Servicio Cloud gestionado por el productor. Cada negocio aporta su certificado."
          : "Instalación interna compilada desde el código fuente y mantenida por el productor. Cada negocio aporta su certificado."),
      "e) Funcionamiento exclusivo como VERI*FACTU: S",
      "f) Soporte para varios obligados tributarios: S",
      "g) Tipos de firma de registros fuera de VERI*FACTU: no procede.",
    ].join("\n\n"),
    annex:
      "Anexo técnico\n\nCada negocio mantiene su propia cadena. La emisión guarda en PostgreSQL el registro, la fecha y hora, la huella SHA-256 y el enlace al anterior junto con la factura. Los registros y las respuestas se conservan para su consulta. El operador debe proteger el acceso, mantener copias y comprobar su restauración.\n\nEl envío usa SOAP con certificado. Ante una interrupción se conservan los pendientes y se reintentan en orden. Si se desconoce el resultado se comprueba la recepción antes de repetir. Las subsanaciones añaden registros sin alterar el original. Los errores de factura se corrigen mediante rectificativa.\n\nEl QR permite contrastar la factura mediante la dirección de la AEAT con el NIF del emisor, serie y número, fecha e importe total.",
  };
}

export function cloudProducer(env: Env): Producer | null {
  const { VERIFACTU_PRODUCER_NAME: name, VERIFACTU_PRODUCER_NIF: taxId, VERIFACTU_PRODUCER_ADDRESS: address } = env;
  return name && taxId && address ? { name, taxId, address } : null;
}
async function latest(tx: Tx, mode: Deployment) {
  const [row] = await tx.select().from(profile).where(eq(profile.deployment, mode)).for("share");
  return row;
}
export async function localProfile(tx: Tx) {
  return (await latest(tx, "selfHosted"))?.producer ?? null;
}
export async function currentDeclaration(tx: Tx, mode: Deployment, env: Env) {
  const row = await latest(tx, mode);
  if (!row) return null;
  const [entry] = await tx
    .select()
    .from(archive)
    .where(and(eq(archive.deployment, mode), eq(archive.id, row.revision)));
  if (!entry) return null;
  const { producer, systemId, systemName, version } = entry.document;
  if (
    systemId !== system.id ||
    systemName !== system.name ||
    version !== system.version ||
    !isDeepStrictEqual(producer, mode === "cloud" ? cloudProducer(env) : row.producer)
  )
    return null;
  return { id: entry.id, producer, systemId, systemName, version };
}

/** Whoever set up a self-hosted installation: its first account. The app has no way to delete accounts. */
async function isAdministrator(tx: Tx, userId: string) {
  const [first] = await tx.select({ id: user.id }).from(user).orderBy(asc(user.createdAt), asc(user.id)).limit(1);
  return first?.id === userId;
}

export async function declarations(
  tx: Tx,
  mode: Deployment,
  env: Env,
  organizationId: string,
  userId: string,
): Promise<Declarations> {
  const current = await currentDeclaration(tx, mode, env);
  const history = await tx.select().from(archive).where(eq(archive.deployment, mode)).orderBy(desc(archive.createdAt));
  return {
    organizationId,
    editable: mode === "selfHosted" && (await isAdministrator(tx, userId)),
    current: current?.id ?? null,
    template: template(mode),
    producer: mode === "selfHosted" ? await localProfile(tx) : null,
    history: history.map(({ id, document }) => ({ id, ...document })),
  };
}

export async function subscribe(tx: Tx, mode: Deployment, env: Env, input: DeclarationAction, userId: string | null) {
  const { document, revision } = input;
  const { producer, date, town, country, ...reviewed } = document;
  if (
    mode === "cloud"
      ? userId !== null || !isDeepStrictEqual(producer, cloudProducer(env))
      : !userId || !(await isAdministrator(tx, userId))
  )
    denied();
  if (
    !input.confirm ||
    !checkSpanishTaxId(producer.taxId).valid ||
    date > verifactuToday(new Date()) ||
    !isDeepStrictEqual(reviewed, template(mode))
  )
    denied();
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended('verifactu:producer', 1))`);
  const previous = await latest(tx, mode);
  if ((previous?.revision ?? null) !== revision) denied();
  const id = newId();
  await tx.insert(archive).values({
    id,
    deployment: mode,
    document: { ...document, written: declarationText(document) },
    signedBy: userId ?? "operator",
    createdAt: sql`clock_timestamp()`,
  });
  await tx
    .insert(profile)
    .values({ deployment: mode, producer, revision: id })
    .onConflictDoUpdate({ target: profile.deployment, set: { producer, revision: id } });
  // A new version or address from the same producer keeps every business active. Another producer
  // needs each business to activate again. Runs last, so it also sees activations that held the lock.
  if (previous?.producer.taxId === producer.taxId)
    await tx.update(activation).set({ declarationId: id }).where(eq(activation.declarationId, previous.revision));
}

/**
 * Subscribes the running version's declaration in Cloud, dated today. The place comes from the last
 * one, which an operator subscribed after reviewing it: without it there is nothing to renew.
 */
export async function renew(tx: Tx, env: Env) {
  const previous = await latest(tx, "cloud");
  if (!previous) return "none";
  if (await currentDeclaration(tx, "cloud", env)) return "current";
  const producer = cloudProducer(env);
  // Another producer would suspend every business, so an operator has to subscribe it
  if (producer?.taxId !== previous.producer.taxId) return "otherProducer";
  const [last] = await tx.select().from(archive).where(eq(archive.id, previous.revision));
  if (!last) denied();
  const { town, country } = last.document;
  const document = { ...template("cloud"), producer, date: verifactuToday(new Date()), town, country };
  await subscribe(tx, "cloud", env, { organizationId: "", revision: previous.revision, document, confirm: true }, null);
  return "renewed";
}
