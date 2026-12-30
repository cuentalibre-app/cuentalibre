export const SUPPORT_EMAIL = "soporte@cuentalibre.es";
export const REPO_URL = "https://github.com/cuentalibre-app/cuentalibre";
export const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;

/** An email to support with `lines` already written below the user's message. */
export function supportLink(title: string, lines: string[]) {
  // RFC 6068 uses CRLF for line breaks in the prefilled body.
  const body = encodeURIComponent(`\r\n\r\n${lines.join("\r\n")}`);
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(title)}&body=${body}`;
}
