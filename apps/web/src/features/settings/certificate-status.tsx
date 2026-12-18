import { createContext, useEffect, useState, useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { CertificateStatus } from "@cuentalibre/contracts";
import { currentBackend } from "@/data/backend";
import { signInMethods } from "@/features/auth/auth-api";
import { BUSINESS_PATH } from "./settings-model";

export const CertificateContext = createContext<{
  status: CertificateStatus | null;
  update: (status: CertificateStatus) => void;
} | null>(null);
export function CertificateProvider({ children }: { children: ReactNode }) {
  const [status, update] = useState<CertificateStatus | null>(null);
  const api = currentBackend().certificate;
  useEffect(() => {
    if (!api) return;
    let active = true;
    async function refresh() {
      const methods = await signInMethods();
      if (!active || methods.billing || !methods.localCertificates) return;
      const result = await api!.status().catch(() => null);
      if (active) update(result);
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [api]);
  return <CertificateContext.Provider value={{ status, update }}>{children}</CertificateContext.Provider>;
}
export function CertificateBanner() {
  const { t } = useTranslation();
  const warning = useContext(CertificateContext)?.status?.certificate?.warning;
  if (!warning) return null;
  return (
    <div className="bg-warning-soft px-4 py-2 text-center text-sm text-foreground" role="status">
      {t(`certificate.${warning}`)}{" "}
      <Link className="font-semibold underline" to={BUSINESS_PATH + "#certificado"}>
        {t("certificate.renew")}
      </Link>
    </div>
  );
}
