import { SITE_URL } from "@/components/legal-links";

export const SUPPORT_EMAIL = "soporte@cuentalibre.es";
export const REPO_URL = "https://github.com/cuentalibre-app/cuentalibre";
export const NEW_ISSUE_URL = `${REPO_URL}/issues/new`;

/** Cloud writes to support. Self-hosted opens a public issue, so `title` must not
 * carry business data; `lines` only go in the email. */
export function supportLink(title: string, lines: string[]) {
  const subject = encodeURIComponent(title);
  // RFC 6068 uses CRLF for line breaks in the prefilled body.
  return SITE_URL
    ? `mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${encodeURIComponent(`\r\n\r\n${lines.join("\r\n")}`)}`
    : `${NEW_ISSUE_URL}?title=${subject}`;
}
