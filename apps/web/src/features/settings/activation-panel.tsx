import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { checkSpanishTaxId, verifactuExit, verifactuToday } from "@cuentalibre/core";
import type { ActivationAction, ActivationStatus } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { currentBackend } from "@/data/backend";
import { ApiError } from "@/data/api";
import { sessionState } from "@/features/auth/session";
import { formatDate } from "@/lib/format";
import { INVOICE_SETTINGS_PATH, regionLabel } from "./settings-model";
import { useSettings } from "./settings-store";

/** Whether the business sends its records to the AEAT, inside the VERI*FACTU section. */
export function ActivationPanel({
  data,
  set,
  dirty,
}: {
  data: ActivationStatus;
  set: (data: ActivationStatus) => void;
  dirty: boolean;
}) {
  const { t } = useTranslation();
  const api = currentBackend().activation;
  const { tax } = useSettings();
  // Tied to the status it was asked for: a newer one closes the confirmation
  const [asked, setAsked] = useState<{ action: ActivationAction["action"]; data: ActivationStatus } | null>(null);
  const confirm = asked?.data === data ? asked.action : null;
  const ask = (action: ActivationAction["action"] | null) => setAsked(action && { action, data });
  const [busy, wait] = useState(false);
  const [error, fail] = useState("");
  const demo = sessionState() === "demo";
  if (!api) return null;
  const { organizationId, issuer, state, region, revision, ready } = data;
  const today = verifactuToday(new Date());
  const valid = checkSpanishTaxId(issuer.taxId).valid && issuer.name && region === "peninsula";
  const canExit = state === "active" || (state === "scheduled" && !data.notified && !!data.exit && data.exit < today);
  const setup = state !== "scheduled" && state !== "active";
  async function act(action?: ActivationAction["action"]) {
    if (busy || dirty) return;
    wait(true);
    fail("");
    try {
      set(await api!(action ? { organizationId, issuer, region, revision, action } : undefined));
      ask(null);
    } catch (e) {
      const code = (
        ["certificate_rejected", "issuer_unidentified", "verifactu_pending", "census_unavailable"] as const
      ).find((c) => e instanceof ApiError && e.code === c);
      fail(t(`activation.${code ?? "failed"}`));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="flex min-w-0 flex-col gap-4 text-sm">
      <div role="status" className="flex flex-wrap items-center justify-between gap-2">
        <strong>{t(`activation.${state}`)}</strong>
        {data.test && <span className="text-muted-foreground">{t(demo ? "activation.demo" : "activation.test")}</span>}
      </div>
      <dl className="m-0">
        <div>
          <dt className="text-muted-foreground">{t("activation.issuer")}</dt>
          <dd className="m-0 font-medium wrap-anywhere">{issuer.name}</dd>
          <dd className="m-0">
            {issuer.taxId} · {regionLabel(tax.region)}
          </dd>
        </div>
      </dl>
      {dirty ? (
        <div>{t("activation.dirty")}</div>
      ) : !valid ? (
        <div>{t("activation.unavailable")}</div>
      ) : (
        <>
          {state === "suspended" && <div>{t("activation.denied")}</div>}
          {setup && !ready && <div>{t(data.declared ? "activation.credential" : "activation.declaration")}</div>}
          {state === "scheduled" && data.exit && (
            <div>
              {t("activation.scheduledInfo", { date: formatDate(data.exit) })}{" "}
              {!data.notified && t("activation.unconfirmed")}
            </div>
          )}
          {confirm ? (
            <div className="flex flex-col gap-3 rounded-lg bg-muted p-4">
              <div>
                {t(
                  confirm === "activate"
                    ? "activation.consent"
                    : verifactuExit(today)
                      ? "activation.annual"
                      : "activation.trial",
                )}
              </div>
              {confirm === "activate" && (
                <>
                  <div>{t("activation.limits")}</div>
                  <div>
                    {t("activation.series")}{" "}
                    <Link
                      to={`${INVOICE_SETTINGS_PATH}#series`}
                      className="font-medium text-primary no-underline hover:text-primary-hover"
                    >
                      {t("activation.seriesLink")}
                    </Link>
                  </div>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <Button disabled={busy} onClick={() => void act(confirm)}>
                  {t("activation.confirm")}
                </Button>
                <Button disabled={busy} variant="secondary" onClick={() => ask(null)}>
                  {t("activation.cancel")}
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {setup && !ready && state !== "inactive" && (
                <Button variant="secondary" disabled={busy} onClick={() => void act()}>
                  {t("activation.refresh")}
                </Button>
              )}
              {setup && ready && (
                <Button disabled={busy} onClick={() => ask("activate")}>
                  {t("activation.activate")}
                </Button>
              )}
              {canExit && (
                <Button disabled={busy} variant="secondary" onClick={() => ask("exit")}>
                  {t("activation.exit")}
                </Button>
              )}
            </div>
          )}
        </>
      )}
      {error && (
        <div role="alert" className="text-destructive">
          {error}
        </div>
      )}
    </div>
  );
}
