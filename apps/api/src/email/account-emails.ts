import {
  button,
  buttonFallback,
  codeBlock,
  details,
  escapeHtml,
  layout,
  link,
  note,
  paragraph,
  SUPPORT_EMAIL,
} from "./account-email-html";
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

/** Only Cloud charges, so only Cloud sends the emails about trials and deletion. */
const CLOUD: Sender = { cloud: true };

/**
 * Warns an organization's owners, in one email, that it will be deleted for being
 * read-only too long, with the way to keep it (subscribing) and to take the data away.
 */
export function deletionNoticeEmail(
  owners: string[],
  organization: { name: string; readOnlySince: Date; deleteAt: Date },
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
Te llega porque eres propietario de «${name}» en cuentalibre.
`,
    html: layout({
      title: "Tu empresa se borrará pronto",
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
      reason: `Te llega porque eres propietario de «${escapeHtml(name)}» en cuentalibre.`,
      cloud: true,
    }),
  });
}

/**
 * Tells an organization's owners, in one email, when its free trial ends, what read-only
 * means and how to subscribe. `chargesAtTrialEnd`: subscribing now first charges when the
 * trial ends, so it loses none of the days left (`firstChargeOf`).
 */
export function trialEndingEmail(
  owners: string[],
  organization: { name: string; trialEnd: Date; chargesAtTrialEnd: boolean },
  webOrigin: string,
): OutgoingEmail {
  const name = organization.name;
  const date = spanishDate(organization.trialEnd);
  const subscribeUrl = `${webOrigin}/configuracion/plan`;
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
Te llega porque eres propietario de «${name}» en cuentalibre.
`,
    html: layout({
      title: "Tu prueba termina pronto",
      preheader: `Suscríbete antes del ${date} para seguir usando «${name}» sin cortes.`,
      body: [
        paragraph("Hola:"),
        paragraph(`La prueba gratuita de «${escapeHtml(name)}» en cuentalibre está a punto de acabar.`),
        details([
          ["Empresa", escapeHtml(name)],
          ["Fin de la prueba", date],
          ["Después", "Modo lectura"],
        ]),
        paragraph(readOnly),
        ...(organization.chargesAtTrialEnd ? [paragraph(keepDays)] : []),
        button(subscribeUrl, "Suscribirme"),
      ].join("\n"),
      reason: `Te llega porque eres propietario de «${escapeHtml(name)}» en cuentalibre.`,
      cloud: true,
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
