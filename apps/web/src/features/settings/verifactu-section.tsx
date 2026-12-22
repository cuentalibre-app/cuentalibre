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
import { VerifactuLogo } from "./verifactu-logo";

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
      title={<VerifactuLogo label={t("activation.title")} className="h-7" />}
      action={<HelpTip>{t("activation.help")}</HelpTip>}
    >
      {activation && <ActivationPanel data={activation} set={setActivation} dirty={dirty} />}
      {activation && certificate && <hr className="m-0 w-full border-0 border-t border-divider" />}
      {certificate && <CertificatePanel dirty={dirty} />}
    </Section>
  );
}
