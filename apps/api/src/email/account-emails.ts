import {
  button,
  buttonFallback,
  codeBlock,
  details,
  escapeHtml,
  layout,
  link,
  linkHtml,
  note,
  paragraph,
  steps,
  SITE,
  SUPPORT_EMAIL,
} from "./account-email-html";
import type { BillingPeriod } from "@cuentalibre/contracts";
import type { DeletionNotice } from "../billing/retention";
import type { Mailer, OutgoingEmail } from "./mailer";

/** How long a code to verify an email works: long enough to read the mail on another device. */
export const VERIFICATION_EXPIRES_IN = 60 * 60;

interface Recipient {
  name: string;
  email: string;
}

/** Where an email comes from. */
export interface Sender {
  /** Sent by cuentalibre Cloud: replies go to support and the footer has its legal pages. */
  cloud: boolean;
}

/** When and from what a sensitive request was made, so the owner can tell whether it was them. */
export interface RequestOrigin {
  at: Date;
  /** Such as «Chrome en macOS» (`describeDevice`); null when unknown. */
  device: string | null;
}

const SIGN_OFF = "Un saludo,\nEl equipo de cuentalibre";

/** The plain text version's ending: the sign-off and, on Cloud, where to ask. */
const textEnding = ({ cloud }: Sender) =>
  `${SIGN_OFF}\n${cloud ? `\n¿Dudas? Responde a este email o escríbenos a ${SUPPORT_EMAIL}.\n` : ""}`;

const accountEmail = (
  to: string[],
  sender: Sender,
  email: { subject: string; text: string; html: string },
): OutgoingEmail => ({
  fromName: "cuentalibre",
  ...(sender.cloud && { replyTo: SUPPORT_EMAIL }),
  to,
  cc: [],
  ...email,
  attachments: [],
});

const greeting = (to: Recipient) => paragraph(`Hola, ${escapeHtml(to.name)}:`);

/** A day as people say it in Spain, such as «18 de noviembre de 2027». */
const spanishDate = (date: Date) =>
  new Intl.DateTimeFormat("es-ES", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Madrid",
  }).format(date);

/** A moment in Spain's time, such as «30 de noviembre de 2026, 16:04». */
const spanishTime = (date: Date) =>
  `${spanishDate(date)}, ${new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Madrid",
  }).format(date)}`;

/** The rows that say when and from what a request was made. */
const originRows = (origin: RequestOrigin): [string, string][] => [
  ["Pedido el", escapeHtml(spanishTime(origin.at))],
  ...(origin.device ? [["Desde", escapeHtml(origin.device)] as [string, string]] : []),
];

const originText = (origin: RequestOrigin) =>
  `Pedido el ${spanishTime(origin.at)}${origin.device ? ` desde ${origin.device}` : ""}.`;

/** The code to verify the email the user signed up with; the subject carries it, for phone notifications. */
export const verificationCodeEmail = (to: Recipient, code: string, sender: Sender) =>
  accountEmail([to.email], sender, {
    subject: `${code} es tu código de cuentalibre`,
    text: `Hola, ${to.name}:

Para confirmar que este email es tuyo, escribe este código en cuentalibre:

${code}

Caduca en una hora. Si ya no vale, pide otro desde la misma pantalla.

${textEnding(sender)}
Te llega porque alguien ha creado una cuenta en cuentalibre con este email. Si no has sido tú, ignóralo.
`,
    html: layout({
      topic: "Código",
      title: "Confirma tu email",
      preheader: `Escribe ${code} en cuentalibre para confirmar que este email es tuyo.`,
      body: [
        greeting(to),
        paragraph("Para confirmar que este email es tuyo, escribe este código en cuentalibre:"),
        codeBlock(code),
        note("Caduca en una hora. Si ya no vale, pide otro desde la misma pantalla."),
      ].join("\n"),
      reason:
        "Te llega porque alguien ha creado una cuenta en cuentalibre con este email. Si no has sido tú, ignóralo.",
      cloud: sender.cloud,
    }),
  });

/** The code to switch the account to a new email, sent to that email. */
export const emailChangeCodeEmail = (to: Recipient, code: string, origin: RequestOrigin, sender: Sender) =>
  accountEmail([to.email], sender, {
    subject: `${code} es tu código de cuentalibre`,
    text: `Hola, ${to.name}:

Para usar este email en tu cuenta de cuentalibre, escribe este código:

${code}

${originText(origin)}
Caduca en una hora. Hasta que lo escribas, tu cuenta sigue con el email de antes.

${textEnding(sender)}
Te llega porque alguien quiere usar este email en su cuenta de cuentalibre. Si no has sido tú, ignóralo.
`,
    html: layout({
      topic: "Código",
      title: "Confirma tu nuevo email",
      preheader: `Escribe ${code} en cuentalibre para que tu cuenta use este email.`,
      body: [
        greeting(to),
        paragraph("Para usar este email en tu cuenta de cuentalibre, escribe este código:"),
        codeBlock(code),
        details(originRows(origin)),
        note("Caduca en una hora. Hasta que lo escribas, tu cuenta sigue con el email de antes."),
      ].join("\n"),
      reason:
        "Te llega porque alguien quiere usar este email en su cuenta de cuentalibre. Si no has sido tú, ignóralo.",
      cloud: sender.cloud,
    }),
  });

export const passwordResetEmail = (to: Recipient, url: string, origin: RequestOrigin, sender: Sender) =>
  accountEmail([to.email], sender, {
    subject: "Cambia tu contraseña de cuentalibre",
    text: `Hola, ${to.name}:

Para elegir una contraseña nueva, abre este enlace. Al cambiarla se cerrarán todas tus sesiones.

${url}

${originText(origin)}
Caduca en una hora.

${textEnding(sender)}
Te llega porque alguien ha pedido cambiar la contraseña de tu cuenta. Si no has sido tú, ignóralo: tu contraseña no cambia.
`,
    html: layout({
      topic: "Contraseña",
      title: "Elige una contraseña nueva",
      preheader: "El enlace para cambiar tu contraseña de cuentalibre caduca en una hora.",
      body: [
        greeting(to),
        paragraph("Para elegir una contraseña nueva, pulsa el botón. Al cambiarla se cerrarán todas tus sesiones."),
        details([...originRows(origin), ["Caduca", "En una hora"]]),
        button(url, "Elegir contraseña"),
        // The reset page is reached only through this link
        buttonFallback(url),
      ].join("\n"),
      reason:
        "Te llega porque alguien ha pedido cambiar la contraseña de tu cuenta. Si no has sido tú, ignóralo: tu contraseña no cambia.",
      cloud: sender.cloud,
    }),
  });

/** Only Cloud charges, so only Cloud sends the emails about trials, subscriptions and deletion. */
const CLOUD: Sender = { cloud: true };

const ownerReason = (name: string) => `Te llega porque eres propietario de «${escapeHtml(name)}» en cuentalibre.`;
const ownerReasonText = (name: string) => `Te llega porque eres propietario de «${name}» en cuentalibre.`;

/** Whether two moments fall on the same day in Spain. */
const sameSpanishDay = (a: Date, b: Date) => spanishDate(a) === spanishDate(b);

/**
 * Welcomes the user who just created an organization: what to do first and, on Cloud,
 * until when the trial lasts. `trialEnd` is null where nothing is charged.
 */
export function welcomeEmail(
  to: Recipient,
  organization: { name: string; trialEnd: Date | null },
  webOrigin: string,
  sender: Sender,
): OutgoingEmail {
  const name = organization.name;
  const trialEnd = organization.trialEnd && spanishDate(organization.trialEnd);
  // Each step names, in its words, the screen that does it: «[text](path)»
  const firstSteps = [
    "Revisa los [datos fiscales de tu negocio](/configuracion/empresa): salen en cada factura.",
    "Emite tu [primera factura](/ventas/facturas/nueva) o [importa tus clientes](/importar).",
    "Registra tus [gastos](/compras/gastos/nuevo) con su ticket o factura para deducirlos.",
  ];
  const linked = /\[([^\]]+)\]\(([^)]+)\)/g;
  const stepText = (step: string) => step.replace(linked, "$1");
  const stepHtml = (step: string) =>
    escapeHtml(step).replace(linked, (_, label: string, path: string) => linkHtml(`${webOrigin}${path}`, label));
  const trial = trialEnd ? `Tienes la prueba gratuita hasta el ${trialEnd}, con todo incluido y sin tarjeta.` : null;
  const help = "En la ayuda tienes guías paso a paso de cada pantalla.";
  return accountEmail([to.email], sender, {
    subject: `Te damos la bienvenida a cuentalibre`,
    text: `Hola, ${to.name}:

«${name}» ya está lista en cuentalibre. Para empezar:

${firstSteps.map((step, i) => `${i + 1}. ${stepText(step)}`).join("\n")}
${trial ? `\n${trial}\n` : ""}
Abre cuentalibre:
${webOrigin}
${sender.cloud ? `\n${help}\nhttps://cuentalibre.es/docs\n` : ""}
${textEnding(sender)}
${ownerReasonText(name)}
`,
    html: layout({
      topic: "Bienvenida",
      title: "Te damos la bienvenida",
      preheader: `«${name}» ya está lista. Tres pasos para empezar con buen pie.`,
      hero: {
        src: `${SITE}/email/bienvenida.gif`,
        width: 468,
        height: 176,
        href: webOrigin,
        label: "Abrir cuentalibre",
      },
      body: [
        greeting(to),
        paragraph(`«${escapeHtml(name)}» ya está lista en cuentalibre. Para empezar:`),
        steps(firstSteps.map(stepHtml)),
        ...(trial ? [paragraph(trial)] : []),
        button(webOrigin, "Abrir cuentalibre"),
        ...(sender.cloud
          ? [note(`En la ${link("https://cuentalibre.es/docs", "ayuda")} tienes guías paso a paso de cada pantalla.`)]
          : []),
      ].join("\n"),
      reason: ownerReason(name),
      cloud: sender.cloud,
    }),
  });
}

/** What each trial notice is called, by how close the end is. */
function trialTitle(notice: "7d" | "1d", trialEnd: Date, now: Date) {
  if (notice === "7d") return "Tu prueba termina pronto";
  return sameSpanishDay(trialEnd, now) ? "Tu prueba acaba hoy" : "Tu prueba acaba mañana";
}

/**
 * Tells an organization's owners, in one email, when its free trial ends, what read-only
 * means and how to subscribe. `chargesAtTrialEnd`: subscribing now first charges when the
 * trial ends, so it loses none of the days left (`firstChargeOf`).
 */
export function trialEndingEmail(
  owners: string[],
  organization: { name: string; trialEnd: Date; chargesAtTrialEnd: boolean },
  notice: "7d" | "1d",
  webOrigin: string,
  now = new Date(),
): OutgoingEmail {
  const name = organization.name;
  const date = spanishDate(organization.trialEnd);
  const subscribeUrl = `${webOrigin}/configuracion/plan`;
  const title = trialTitle(notice, organization.trialEnd, now);
  const readOnly =
    "Desde ese día pasará a modo lectura: no perderás nada y podrás ver y exportar tus datos, pero para emitir facturas y registrar gastos tendrás que suscribirte.";
  const keepDays =
    "Si te suscribes ahora no pierdes los días que te quedan: el primer cobro llega cuando acaba la prueba.";
  return accountEmail(owners, CLOUD, {
    subject: `La prueba de «${name}» acaba el ${date}`,
    text: `Hola:

La prueba gratuita de «${name}» en cuentalibre acaba el ${date}.

${readOnly}
${organization.chargesAtTrialEnd ? `\n${keepDays}\n` : ""}
Para suscribirte:
${subscribeUrl}

${textEnding(CLOUD)}
${ownerReasonText(name)}
`,
    html: layout({
      topic: "Prueba",
      title,
      preheader: `Suscríbete antes del ${date} para seguir usando «${name}» sin cortes.`,
      body: [
        paragraph("Hola:"),
        paragraph(
          notice === "7d"
            ? `A la prueba gratuita de «${escapeHtml(name)}» en cuentalibre le queda una semana.`
            : `La prueba gratuita de «${escapeHtml(name)}» en cuentalibre está a punto de acabar.`,
        ),
        details([
          ["Empresa", escapeHtml(name)],
          ["Fin de la prueba", date],
          ["Después", "Modo lectura"],
        ]),
        paragraph(readOnly),
        ...(organization.chargesAtTrialEnd ? [paragraph(keepDays)] : []),
        button(subscribeUrl, "Suscribirme"),
      ].join("\n"),
      reason: ownerReason(name),
      cloud: true,
    }),
  });
}

/**
 * Tells an organization's owners, the day its trial ends without a subscription, that it
 * is now read-only, what that allows and until when it is kept.
 */
export function trialEndedEmail(
  owners: string[],
  organization: { name: string; trialEnd: Date; deleteAt: Date },
  webOrigin: string,
): OutgoingEmail {
  const name = organization.name;
  const since = spanishDate(organization.trialEnd);
  const deleteAt = spanishDate(organization.deleteAt);
  const subscribeUrl = `${webOrigin}/configuracion/plan`;
  const exportUrl = `${webOrigin}/exportar`;
  const readOnly =
    "No has perdido nada: puedes entrar, ver y exportar tus datos. Para volver a emitir facturas y registrar gastos, suscríbete.";
  const kept = `Si no te suscribes, guardaremos los datos hasta el ${deleteAt} y te avisaremos antes de borrarlos.`;
  return accountEmail(owners, CLOUD, {
    subject: `La prueba de «${name}» ha terminado`,
    text: `Hola:

La prueba gratuita de «${name}» en cuentalibre terminó el ${since} y la empresa está en modo lectura.

${readOnly}

${kept}

Para suscribirte:
${subscribeUrl}

Para llevarte los datos:
${exportUrl}

${textEnding(CLOUD)}
${ownerReasonText(name)}
`,
    html: layout({
      topic: "Prueba",
      title: "Tu prueba ha terminado",
      preheader: `«${name}» está en modo lectura. Suscríbete para seguir facturando.`,
      body: [
        paragraph("Hola:"),
        paragraph(`La prueba gratuita de «${escapeHtml(name)}» ha terminado y la empresa está en modo lectura.`),
        details([
          ["Empresa", escapeHtml(name)],
          ["En modo lectura desde", since],
          ["Datos guardados hasta", deleteAt],
        ]),
        paragraph(readOnly),
        button(subscribeUrl, "Suscribirme"),
        note(`${escapeHtml(kept)} Para llevártelos, ${link(exportUrl, "expórtalos")}.`),
      ].join("\n"),
      reason: ownerReason(name),
      cloud: true,
    }),
  });
}

const PERIODS: Record<BillingPeriod, string> = { monthly: "Mensual", quarterly: "Trimestral", yearly: "Anual" };

/**
 * Confirms to an organization's owners that its subscription started: the plan, and when
 * it first or next charges. Stripe sends the receipts.
 */
export function subscriptionStartedEmail(
  owners: string[],
  organization: { name: string; period: BillingPeriod | null; nextCharge: Date | null; trialing: boolean },
  webOrigin: string,
): OutgoingEmail {
  const name = organization.name;
  const planUrl = `${webOrigin}/configuracion/plan`;
  const nextCharge = organization.nextCharge && spanishDate(organization.nextCharge);
  const chargeLabel = organization.trialing ? "Primer cobro" : "Próximo cobro";
  const rows: [string, string][] = [
    ["Empresa", name],
    ...(organization.period ? [["Plan", PERIODS[organization.period]] as [string, string]] : []),
    ...(nextCharge ? [[chargeLabel, nextCharge] as [string, string]] : []),
  ];
  const receipts =
    "Te enviaremos el recibo de cada cobro. Puedes cambiar de plan, actualizar la tarjeta o cancelar cuando quieras desde Configuración → Plan.";
  return accountEmail(owners, CLOUD, {
    subject: `Tu suscripción a cuentalibre está activa`,
    text: `Hola:

Gracias por suscribirte: «${name}» ya tiene cuentalibre sin límites.

${rows.map(([label, value]) => `${label}: ${value}`).join("\n")}

${receipts}
${planUrl}

${textEnding(CLOUD)}
${ownerReasonText(name)}
`,
    html: layout({
      topic: "Suscripción",
      title: "Tu suscripción está activa",
      preheader: `Gracias por suscribirte. «${name}» ya tiene cuentalibre sin límites.`,
      body: [
        paragraph("Hola:"),
        paragraph(`Gracias por suscribirte: «${escapeHtml(name)}» ya tiene cuentalibre sin límites.`),
        details(rows.map(([label, value]) => [label, escapeHtml(value)])),
        paragraph(receipts),
        button(planUrl, "Ver mi plan"),
      ].join("\n"),
      reason: ownerReason(name),
      cloud: true,
    }),
  });
}

/** What each deletion notice is called, by how far the deletion is. */
const DELETION_TITLES: Record<DeletionNotice, string> = {
  "6m": "Tu empresa sigue en modo lectura",
  "1m": "Tu empresa se borrará pronto",
  "1w": "Tu empresa se borrará en una semana",
};

/**
 * Warns an organization's owners, in one email, that it will be deleted for being
 * read-only too long, with the way to keep it (subscribing) and to take the data away.
 */
export function deletionNoticeEmail(
  owners: string[],
  organization: { name: string; readOnlySince: Date; deleteAt: Date },
  notice: DeletionNotice,
  webOrigin: string,
): OutgoingEmail {
  const name = organization.name;
  const since = spanishDate(organization.readOnlySince);
  const date = spanishDate(organization.deleteAt);
  const subscribeUrl = `${webOrigin}/configuracion/plan`;
  const exportUrl = `${webOrigin}/exportar`;
  return accountEmail(owners, CLOUD, {
    subject: `«${name}» se borrará el ${date}`,
    text: `Hola:

«${name}» no tiene suscripción desde el ${since}, así que está en modo lectura: puedes ver y exportar sus datos, pero no cambiarlos.

Si sigue así, el ${date} borraremos la empresa con todas sus facturas, gastos y archivos, y no podremos recuperarlos.

Para conservarla, suscríbete:
${subscribeUrl}

Para llevarte los datos, expórtalos antes de esa fecha:
${exportUrl}

${textEnding(CLOUD)}
${ownerReasonText(name)}
`,
    html: layout({
      topic: "Aviso",
      title: DELETION_TITLES[notice],
      preheader: `Suscríbete antes del ${date} para conservar «${name}», o exporta sus datos.`,
      body: [
        paragraph("Hola:"),
        paragraph(
          `«${escapeHtml(name)}» está en modo lectura porque no tiene suscripción: puedes ver y exportar sus datos, pero no cambiarlos. Si sigue así, la borraremos y no podremos recuperarla.`,
        ),
        details([
          ["Empresa", escapeHtml(name)],
          ["Sin suscripción desde", since],
          ["Se borra el", date],
          ["Qué se borra", "Facturas, gastos y archivos"],
        ]),
        button(subscribeUrl, "Suscribirme"),
        paragraph(`Para llevarte los datos, ${link(exportUrl, "expórtalos")} antes de esa fecha.`),
      ].join("\n"),
      reason: ownerReason(name),
      cloud: true,
    }),
  });
}

/** Confirms to its former owners that an organization left read-only too long was deleted. */
export function organizationDeletedEmail(owners: string[], organization: { name: string }): OutgoingEmail {
  const name = organization.name;
  const body =
    "Como llevaba un año en modo lectura sin suscripción, la hemos borrado con todas sus facturas, gastos y archivos, tal como te avisamos. Ya no podemos recuperarla.";
  const again = "Tu usuario sigue activo: si vuelves, puedes crear una empresa nueva cuando quieras.";
  return accountEmail(owners, CLOUD, {
    subject: `Hemos borrado «${name}»`,
    text: `Hola:

Hemos borrado «${name}» de cuentalibre.

${body}

${again}

${textEnding(CLOUD)}
Te llega porque eras propietario de «${name}» en cuentalibre.
`,
    html: layout({
      topic: "Borrado",
      title: "Hemos borrado tu empresa",
      preheader: `«${name}» y todos sus datos se han borrado de cuentalibre.`,
      body: [
        paragraph("Hola:"),
        paragraph(`Hemos borrado «${escapeHtml(name)}» de cuentalibre.`),
        paragraph(body),
        paragraph(again),
      ].join("\n"),
      reason: `Te llega porque eras propietario de «${escapeHtml(name)}» en cuentalibre.`,
      cloud: true,
    }),
  });
}

/**
 * Confirms to a user that their account is gone, with the organizations that went with it
 * and whether a subscription was cancelled, so someone who didn't do it can say so.
 */
export function accountDeletedEmail(
  to: Recipient,
  deleted: { organizations: string[]; subscriptionCancelled: boolean },
  sender: Sender,
): OutgoingEmail {
  const organizations = deleted.organizations.map((name) => `«${name}»`).join(", ");
  const rows: [string, string][] = [
    ["Cuenta", to.email],
    ...(organizations ? [["Empresas borradas", organizations] as [string, string]] : []),
    ...(deleted.subscriptionCancelled ? [["Suscripción", "Cancelada, sin más cobros"] as [string, string]] : []),
  ];
  const gone =
    "Hemos borrado tu cuenta de cuentalibre y, con ella, los datos de las empresas que solo eran tuyas: facturas, gastos y archivos. Ya no podemos recuperarlos.";
  const again = "Si algún día vuelves, puedes crear una cuenta nueva con este mismo email.";
  const notYou = sender.cloud
    ? `Si no has sido tú, escríbenos cuanto antes a ${SUPPORT_EMAIL}.`
    : "Si no has sido tú, avisa cuanto antes a quien gestiona este servidor de cuentalibre.";
  return accountEmail([to.email], sender, {
    subject: "Hemos borrado tu cuenta de cuentalibre",
    text: `Hola, ${to.name}:

${gone}

${rows.map(([label, value]) => `${label}: ${value}`).join("\n")}

${again}

${notYou}

${SIGN_OFF}

Te llega porque se ha borrado la cuenta de cuentalibre de este email.
`,
    html: layout({
      topic: "Borrado",
      title: "Hemos borrado tu cuenta",
      preheader: "Tu cuenta y sus datos se han borrado de cuentalibre.",
      body: [
        greeting(to),
        paragraph(escapeHtml(gone)),
        details(rows.map(([label, value]) => [label, escapeHtml(value)])),
        paragraph(escapeHtml(again)),
        note(escapeHtml(notYou)),
      ].join("\n"),
      reason: "Te llega porque se ha borrado la cuenta de cuentalibre de este email.",
      cloud: sender.cloud,
    }),
  });
}

/**
 * Sends an email about the user's account without waiting for it, so how long
 * the request takes doesn't reveal whether the account exists. People can ask
 * for it again if it doesn't arrive.
 */
export function sendInBackground(mailer: Mailer, email: OutgoingEmail) {
  mailer.send(email).catch((error: unknown) => {
    // Not the subject: it may carry a sign-in code
    console.warn("Account email failed:", error instanceof Error ? error.message : error);
  });
}
