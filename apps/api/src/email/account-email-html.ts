/**
 * The HTML of the emails about people's accounts, in the brand's colors and type.
 * Email clients only render tables and inline styles reliably, so that is all
 * it uses; even the logo is drawn with cells, as many clients block images.
 * The sheet is white, headed like an invoice (`letterhead`), with no card around it.
 */

/** The app's tokens (`packages/ui/src/styles`), resolved to hex: emails can't read CSS variables. */
const INK = "#111214"; // --foreground
const PRIMARY = "#1d2024"; // --primary: the app's ink buttons
const MARK = "#2d5fb4"; // --brand-mark: the logo's cobalt head
const MUTED = "#4f5257"; // --muted-foreground
const PANEL = "#efefec"; // --muted
const BORDER = "#d3d3ce"; // --border

const SANS = "'Geist', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const SERIF = "'Source Serif 4', Georgia, 'Times New Roman', serif";
const MONO = "'Geist Mono', 'SF Mono', Menlo, Consolas, monospace";
const BRAND = "'JetBrains Mono', 'SF Mono', Menlo, Consolas, monospace";

/** Where people reach the team behind cuentalibre Cloud. */
export const SUPPORT_EMAIL = "soporte@cuentalibre.es";
export const SITE = "https://cuentalibre.es";

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * `LogoMark` at 24 px beside the wordmark: three ink columns and the cobalt head over the
 * last one, standing on the wordmark's baseline. Drawn with table cells and `bgcolor`,
 * which every client paints, because many block images and Gmail drops empty divs.
 */
function logo() {
  const cell = (width: number, height: number, color: string, radius: string) =>
    `<td width="${width}" height="${height}" bgcolor="${color}" style="width:${width}px;height:${height}px;background:${color};border-radius:${radius};font-size:1px;line-height:1px">&nbsp;</td>`;
  const space = (height: number) =>
    `<tr><td height="${height}" style="height:${height}px;font-size:1px;line-height:1px">&nbsp;</td></tr>`;
  const column = (height: number, head = false) =>
    `<td valign="bottom"><table role="presentation" cellpadding="0" cellspacing="0" border="0">${
      head ? `<tr>${cell(6, 6, MARK, "50%")}</tr>${space(2)}` : ""
    }<tr>${cell(6, height, INK, "2px")}</tr></table></td>`;
  const gap = `<td width="2" style="width:2px;font-size:1px;line-height:1px">&nbsp;</td>`;
  return `<a href="${SITE}" target="_blank" rel="noopener" style="text-decoration:none"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
${column(9)}${gap}${column(14)}${gap}${column(16, true)}
<td width="10" style="width:10px;font-size:1px;line-height:1px">&nbsp;</td>
<td valign="bottom" style="font-family:${BRAND};font-size:19px;font-weight:600;letter-spacing:-0.01em;line-height:15px;color:${INK}">cuentalibre</td>
</tr></table></a>`;
}

/** A paragraph of body text; `html` is already escaped. */
export const paragraph = (html: string) =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:16px;line-height:1.55;color:${INK}">${html}</p>`;

/** Secondary text, such as when something expires. */
export const note = (html: string) =>
  `<p style="margin:0 0 16px;font-family:${SANS};font-size:14px;line-height:1.5;color:${MUTED}">${html}</p>`;

/** A link inside text: ink, underlined, as on the site. Its label is already escaped with `linkHtml`. */
export const linkHtml = (url: string, labelHtml: string) =>
  `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="color:${INK};font-weight:600;text-decoration:underline;text-underline-offset:3px">${labelHtml}</a>`;

/** A link inside text: ink, underlined, as on the site. */
export const link = (url: string, label: string) =>
  `<a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="color:${INK};font-weight:600;text-decoration:underline;text-underline-offset:3px">${escapeHtml(label)}</a>`;

/** The code to type, large, on the app's muted panel. */
export function codeBlock(code: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px">
<tr><td align="center" style="background:${PANEL};border-radius:12px;padding:24px 16px 26px">
<div style="font-family:${MONO};font-size:38px;font-weight:600;letter-spacing:0.28em;padding-left:0.28em;line-height:1;color:${INK}">${escapeHtml(code)}</div>
</td></tr></table>`;
}

/**
 * The facts the email is about, as label and value rows on the muted panel, so they
 * read at a glance instead of hiding in sentences. Values are already escaped.
 */
export function details(rows: [label: string, valueHtml: string][]) {
  const row = ([label, value]: [string, string], i: number) => {
    const rule = i > 0 ? `border-top:1px solid ${BORDER};` : "";
    return `<tr>
<td class="dl-label" valign="top" style="${rule}padding:11px 12px 11px 0;font-family:${SANS};font-size:14px;line-height:1.4;color:${MUTED}">${escapeHtml(label)}</td>
<td class="dl-value" valign="top" align="right" style="${rule}padding:11px 0;font-family:${SANS};font-size:14px;line-height:1.4;font-weight:600;color:${INK}">${value}</td>
</tr>`;
  };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px">
<tr><td style="background:${PANEL};border-radius:12px;padding:5px 18px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.map(row).join("")}</table>
</td></tr></table>`;
}

/** Steps to follow in order, each with its number in a small ink circle. Items are already escaped. */
export function steps(items: string[]) {
  const row = (html: string, i: number) => `<tr>
<td valign="top" width="34" style="width:34px;padding:0 0 14px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" valign="middle" width="24" height="24" bgcolor="${PRIMARY}" style="width:24px;height:24px;border-radius:999px;background:${PRIMARY};font-family:${SANS};font-size:13px;font-weight:600;line-height:24px;color:#ffffff">${i + 1}</td></tr></table></td>
<td valign="top" style="padding:2px 0 14px;font-family:${SANS};font-size:16px;line-height:1.45;color:${INK}">${html}</td>
</tr>`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 12px">${items.map(row).join("")}</table>`;
}

/**
 * The main action: the app's ink pill, flat. A gradient would look closer to the app, but
 * mail apps that darken emails (Gmail on phones) leave gradients alone and invert only the
 * plain color, so the button would vanish into the dark background.
 */
export function button(url: string, label: string) {
  const href = escapeHtml(url);
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr>
<td bgcolor="${PRIMARY}" style="border-radius:999px;background:${PRIMARY}">
<a href="${href}" target="_blank" rel="noopener" style="display:inline-block;padding:14px 28px;font-family:${SANS};font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:999px">${escapeHtml(label)}</a>
</td></tr></table>`;
}

/** The same link as a button, for a mail client or filter that breaks it, where nothing else leads there. */
export const buttonFallback = (url: string) =>
  `<p style="margin:-12px 0 24px;font-family:${SANS};font-size:13px;line-height:1.5;color:${MUTED}">¿No funciona el botón? Usa <a href="${escapeHtml(url)}" target="_blank" rel="noopener" style="color:${MUTED};text-decoration:underline">este enlace</a>.</p>`;

interface Layout {
  /** What the email is about in a word or two, such as «Bienvenida», for the letterhead. */
  topic: string;
  /** The headline, and the page's title. Short enough for one line on a phone. */
  title: string;
  /** Shown by inboxes next to the subject. */
  preheader: string;
  /** The message, built from the pieces above. */
  body: string;
  /** Why the person got this email. */
  reason: string;
  /** Sent by cuentalibre Cloud, whose team answers and whose legal pages apply; not a self-hosted server. */
  cloud: boolean;
  /** An image over the title, at the card's width, linking to `href`; clients that block images show `label`. */
  hero?: { src: string; width: number; height: number; href: string; label: string };
}

/** The footer's links, quiet and in a row. */
function footerLinks() {
  const links: [string, string][] = [
    ["Ayuda", `${SITE}/docs`],
    ["Privacidad", `${SITE}/privacidad`],
    ["Aviso legal", `${SITE}/aviso-legal`],
    ["Términos", `${SITE}/terminos`],
  ];
  return links
    .map(
      ([label, url]) =>
        `<a href="${url}" target="_blank" rel="noopener" style="color:${MUTED};text-decoration:underline">${label}</a>`,
    )
    .join(`<span style="color:${BORDER}">&nbsp;&nbsp;|&nbsp;&nbsp;</span>`);
}

/** The day an email is sent, as on an invoice: «30/11/2026», in Spain's time. */
const sentDate = () =>
  new Intl.DateTimeFormat("es-ES", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Madrid" }).format(
    new Date(),
  );

/**
 * The top of the sheet, like an invoice's: the logo on the left and, on the right, what the
 * email is about and the day it was sent («BIENVENIDA · 30/11/2026»), closed by an ink rule.
 * Where the line doesn't fit beside the logo (phone mail apps with wider fonts), the date
 * drops below the topic instead of crowding the wordmark, whose cell keeps the logo's width.
 */
function letterhead(topic: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 30px"><tr>
<td valign="bottom" width="170" style="width:170px;padding:0 0 14px;border-bottom:1.5px solid ${INK};white-space:nowrap">${logo()}</td>
<td valign="bottom" align="right" style="padding:0 0 14px 16px;border-bottom:1.5px solid ${INK};font-family:${BRAND};font-size:11px;line-height:15px;letter-spacing:0.06em;color:${MUTED}"><span style="white-space:nowrap"><span style="color:${INK};font-weight:600;text-transform:uppercase">${escapeHtml(topic)}</span>&nbsp;·</span> <span style="white-space:nowrap">${sentDate()}</span></td>
</tr></table>`;
}

export function layout({ topic, title, preheader, body, reason, cloud, hero }: Layout) {
  const heroImage = hero
    ? `<a href="${escapeHtml(hero.href)}" target="_blank" rel="noopener" style="display:block;margin:0 0 26px;text-decoration:none"><img src="${escapeHtml(hero.src)}" width="${hero.width}" alt="${escapeHtml(hero.label)}" style="display:block;width:100%;max-width:${hero.width}px;height:auto;border:0;border-radius:12px;background:${PANEL};font-family:${SANS};font-size:14px;color:${MUTED}"></a>`
    : "";
  const footerText = `font-family:${SANS};font-size:13px;line-height:1.55;color:${MUTED}`;
  const help = cloud
    ? `<tr><td style="padding:24px 4px 0;${footerText}">¿Dudas? Responde a este email o escríbenos a <a href="mailto:${SUPPORT_EMAIL}" style="color:${INK};font-weight:600;text-decoration:underline">${SUPPORT_EMAIL}</a>.</td></tr>`
    : "";
  const links = cloud
    ? `<tr><td class="links" style="padding:16px 4px 0;${footerText}">${footerLinks()}</td></tr>`
    : "";
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600&family=Geist+Mono:wght@600&family=JetBrains+Mono:wght@600&family=Source+Serif+4:opsz,wght@8..60,700&display=swap" rel="stylesheet">
<style>
@media (max-width: 480px) {
  .outer { padding: 20px 12px !important; }
  .title { font-size: 25px !important; }
  .dl-label, .dl-value { display: block !important; width: 100% !important; text-align: left !important; }
  .dl-label { padding-bottom: 2px !important; }
  .dl-value { border-top: 0 !important; padding-top: 0 !important; }
}
</style>
</head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff">
<tr><td class="outer" align="center" style="padding:36px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:540px">
<tr><td class="sheet" style="padding:0 4px">
${letterhead(topic)}
${heroImage}
<h1 class="title" style="margin:0 0 22px;font-family:${SERIF};font-size:28px;font-weight:700;line-height:1.15;letter-spacing:-0.02em;color:${INK}">${escapeHtml(title)}</h1>
${body}
<p style="margin:8px 0 6px;font-family:${SANS};font-size:16px;line-height:1.55;color:${INK}">Un saludo,<br>El equipo de cuentalibre</p>
</td></tr>
<tr><td style="padding:16px 4px 0"><div style="border-top:1px solid ${BORDER};font-size:1px;line-height:1px">&nbsp;</div></td></tr>
${help}
<tr><td style="padding:${cloud ? 12 : 24}px 4px 0;${footerText}">${reason}</td></tr>
${links}
<tr><td style="padding:16px 4px 0;${footerText}">cuentalibre: facturas e impuestos para autónomos, con código abierto.</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
