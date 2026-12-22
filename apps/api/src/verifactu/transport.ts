import { createPrivateKey, X509Certificate } from "node:crypto";
import { request } from "node:https";
import { checkSpanishTaxId, type VerifactuEnvironment } from "@cuentalibre/core";
import { AuthorityError, type Credential } from "./authority";

const endpoint = {
  test: "https://prewww1.aeat.es/wlpl/TIKE-CONT/ws/SistemaFacturacion/VerifactuSOAP",
  production: "https://www1.agenciatributaria.gob.es/wlpl/TIKE-CONT/ws/SistemaFacturacion/VerifactuSOAP",
};

/** The AEAT sends a certificate it doesn't accept to a page such as `/Sede/errores/erro4011.html`. */
export function rejectsCertificate(status?: number, location = "") {
  return status === 401 || status === 403 || (status === 302 && /\/errores\/erro40[13]\d*\.html/.test(location));
}

/** Read the current certificate and key from restricted server storage on every attempt.
 * The verified fingerprint pins the enrolled credential across rotation. */
export function certificateCredential(
  environment: VerifactuEnvironment,
  cert: Buffer,
  key: Buffer,
  fingerprint: string,
): Credential {
  const leaf = new X509Certificate(cert);
  const subject = leaf.toLegacyObject().subject;
  const id = subject.organizationIdentifier ?? subject["2.5.4.97"] ?? subject.serialNumber;
  const holder = typeof id === "string" ? id.replace(/^(IDCES-|VATES-)/, "") : "";
  if (
    !checkSpanishTaxId(holder).valid ||
    leaf.fingerprint256 !== fingerprint ||
    !leaf.checkPrivateKey(createPrivateKey(key))
  )
    throw new Error("Invalid VERI*FACTU credential");
  return {
    holder,
    environment,
    validFrom: leaf.validFromDate,
    validUntil: leaf.validToDate,
    send: (xml) => post(endpoint[environment], xml),
    // The census WSDL publishes production ports only. Never send test data there.
    ...(environment === "production" && {
      census: (xml: string) => post("https://www1.agenciatributaria.gob.es/wlpl/BURT-JDIT/ws/VNifV2SOAP", xml),
    }),
  };

  function post(url: string, xml: string) {
    return new Promise<string>((resolve, reject) => {
      const req = request(
        url,
        {
          method: "POST",
          cert,
          key,
          agent: false,
          signal: AbortSignal.timeout(30_000),
          headers: {
            "Content-Type": "text/xml; charset=utf-8",
            SOAPAction: '""',
            "Content-Length": Buffer.byteLength(xml),
          },
        },
        (res) => {
          // A SOAP fault can arrive with HTTP 500. Never redirect a client certificate.
          if (res.statusCode !== 200 && res.statusCode !== 500) {
            res.destroy();
            reject(
              rejectsCertificate(res.statusCode, res.headers.location)
                ? new AuthorityError()
                : new Error("AEAT unavailable"),
            );
            return;
          }
          let size = 0;
          const parts: Buffer[] = [];
          res.on("data", (part: Buffer) => {
            size += part.length;
            if (size > 12 * 1024 * 1024) res.destroy(new Error("Excessive AEAT response"));
            else parts.push(part);
          });
          res.on("error", reject);
          res.on("end", () => resolve(Buffer.concat(parts).toString("utf8")));
        },
      );
      req.on("error", (error) =>
        reject(/certificate|unknown ca|bad cert/i.test(error.message) ? new AuthorityError() : error),
      );
      req.end(xml);
    });
  }
}
