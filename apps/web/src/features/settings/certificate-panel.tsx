import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { CalendarClock, FileKey } from "lucide-react";
import { verifactuDeadline, verifactuToday } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { Input } from "@cuentalibre/ui/components/input";
import { HelpTip } from "@/components/page";
import { ApiError } from "@/data/api";
import { currentBackend } from "@/data/backend";
import { sessionState } from "@/features/auth/session";
import { Field } from "@/features/sales/form-fields";
import { DropZone } from "@/features/transfer/transfer-parts";
import { formatDate, formatLongDate } from "@/lib/format";
import { CertificateContext } from "./certificate-status";
import { CertificateGuide } from "./certificate-guide";

const failures = [
  "certificate_holder",
  "certificate_password",
  "certificate_key",
  "certificate_future",
  "certificate_expired",
  "certificate_file",
  "certificate_service",
] as const;
/** The certificate that signs the business's records, inside the VERI*FACTU section. `optional`: it is not sending any. */
export function CertificatePanel({ dirty, optional }: { dirty: boolean; optional: boolean }) {
  const { t } = useTranslation();
  const state = useContext(CertificateContext);
  const api = currentBackend().certificate;
  const [mode, setMode] = useState<"save" | "remove" | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const demo = sessionState() === "demo";
  if (!state?.status || !api) return null;
  const { certificate, organizationId } = state.status;
  function change(next: typeof mode) {
    setMode(next);
    setFile(null);
    setError("");
  }
  async function submit(data?: FormData) {
    if (!api || !state || busy) return;
    setBusy(true);
    setError("");
    try {
      data?.set("organizationId", organizationId);
      state.update(await (data ? api.save(data) : api.remove(organizationId)));
      change(null);
    } catch (e) {
      const reason = failures.find((code) => e instanceof ApiError && e.code === code);
      setError(reason ? t(`certificate.${reason}`) : t("certificate.failed"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div id="certificado" className="flex min-w-0 scroll-mt-24 flex-col gap-4">
      <div className="flex items-center gap-1.5">
        <h3 className="m-0 text-base font-semibold">{t("certificate.title")}</h3>
        <HelpTip>{t("certificate.help")}</HelpTip>
      </div>
      {!certificate && optional && verifactuToday(new Date()) < verifactuDeadline && <NotRequiredYet />}
      {certificate && (
        <dl className="m-0 grid min-w-0 gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-6">
          {[
            [t("certificate.holder"), certificate.holder],
            [t("certificate.nif"), certificate.taxId],
            [t("certificate.expires"), formatDate(verifactuToday(new Date(certificate.expires)))],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="m-0 font-medium wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!mode && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => change("save")}>
            {certificate ? t("certificate.replace") : t("certificate.add")}
          </Button>
          {certificate && (
            <Button variant="secondary" onClick={() => change("remove")}>
              {t("certificate.remove")}
            </Button>
          )}
        </div>
      )}
      {mode === "save" && (
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            if (file) data.set("file", file);
            void submit(data);
          }}
        >
          {demo ? (
            <p className="m-0 text-sm">{t("certificate.demo")}</p>
          ) : (
            <>
              <DropZone
                file={file}
                onPick={(picked) => {
                  setFile(picked);
                  setError("");
                }}
                accept=".p12,.pfx"
                icon={FileKey}
                prompt={t("certificate.drop")}
                pickLabel={t("certificate.pick")}
                formats={t("certificate.file")}
              />
              <Field label={t("certificate.password")}>
                {(p) => <Input {...p} type="password" autoComplete="new-password" name="password" />}
              </Field>
            </>
          )}
          {dirty && (
            <div role="alert" className="text-sm">
              {t("certificate.dirty")}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={dirty || busy || (!demo && !file)}>
              {t("certificate.install")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => change(null)}>
              {t("certificate.cancel")}
            </Button>
          </div>
        </form>
      )}
      {mode === "remove" && (
        <>
          <p className="m-0 text-sm">{t("certificate.confirm")}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" disabled={busy} onClick={() => void submit()}>
              {t("certificate.remove")}
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => change(null)}>
              {t("certificate.cancel")}
            </Button>
          </div>
        </>
      )}
      {error && (
        <div role="alert" className="text-sm text-destructive">
          {error}
        </div>
      )}
      {(!certificate || mode === "save") && <CertificateGuide />}
    </div>
  );
}

/** Before the deadline most businesses need neither VERI*FACTU nor its certificate. */
function NotRequiredYet() {
  const { t } = useTranslation();
  return (
    <div className="flex items-start gap-3 rounded-xl bg-primary-soft px-3.5 py-3 text-primary-soft-foreground">
      <CalendarClock className="mt-0.5 size-5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <strong className="font-semibold">
          {t("certificate.optional.title", { date: formatLongDate(verifactuDeadline) })}
        </strong>
        <p className="m-0 text-sm">{t("certificate.optional.text")}</p>
      </div>
    </div>
  );
}
