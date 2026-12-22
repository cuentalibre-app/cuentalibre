import { useContext, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ActivationStatus } from "@cuentalibre/contracts";
import { HelpTip } from "@/components/page";
import { currentBackend } from "@/data/backend";
import { Section } from "@/features/sales/form-fields";
import { ActivationPanel } from "./activation-panel";
import { CertificatePanel } from "./certificate-panel";
import { CertificateContext } from "./certificate-status";
import { useSettings } from "./settings-store";
import logoDark from "./logos/verifactu-dark.webp";
import logo from "./logos/verifactu.webp";

/** Everything about VERI*FACTU in one place: its activation and the certificate it needs. */
export function VerifactuSection({ revision, dirty }: { revision: number; dirty: boolean }) {
  const { t } = useTranslation();
  const api = currentBackend().activation;
  const { profile, tax } = useSettings();
  const certificate = useContext(CertificateContext)?.status;
  const [activation, setActivation] = useState<ActivationStatus>();
  useEffect(() => {
    if (!api) return;
    let alive = true;
    async function refresh() {
      const result = await api!().catch(() => undefined);
      if (alive) setActivation(result);
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
    };
  }, [api, profile, tax, certificate, revision]);
  if (!activation && !certificate) return null;
  return (
    <Section
      index={3}
      // The logo's blue is too dark for the dark theme: there a copy with a lighter blue replaces it
      title={
        <>
          <img src={logo} alt="" width={360} height={85} className="h-7 w-auto dark:hidden" />
          <img src={logoDark} alt="" width={360} height={85} className="hidden h-7 w-auto dark:block" />
          <span className="sr-only">{t("activation.title")}</span>
        </>
      }
      action={<HelpTip>{t("activation.help")}</HelpTip>}
    >
      {activation && <ActivationPanel data={activation} set={setActivation} dirty={dirty} />}
      {activation && certificate && <hr className="m-0 w-full border-0 border-t border-divider" />}
      {certificate && <CertificatePanel dirty={dirty} />}
    </Section>
  );
}
