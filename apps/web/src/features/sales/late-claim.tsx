import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@cuentalibre/ui/components/button";
import { Input } from "@cuentalibre/ui/components/input";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import type { LateClaim, SalesDocument } from "@cuentalibre/contracts";
import { claimBalance, claimRevision, lateInterest, cents, newId, toIsoDate, type Cents } from "@cuentalibre/core";
import { HelpTip } from "@/components/page";
import { formatDate, formatEurosInput, parseEuros } from "@/lib/format";
import { defaultPaymentMethodId, paymentMethodOptions, paymentMethodName } from "@/features/settings/settings-model";
import { useSettings } from "@/features/settings/settings-store";
import { salesStore } from "./sales-store";
import { documentTotals, outstandingOf, withPayments } from "./sales-model";
import { GroupedSelect } from "./form-fields";

type Kind = LateClaim["entries"][number]["kind"];
type Props = { doc: SalesDocument; claim: LateClaim };

export function ClaimPanel({ doc, claim, unsupported }: Props & { unsupported: boolean }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Kind | null>(null);
  const { profile } = useSettings();
  const latest = claim.revisions.at(-1)!;
  const b = claimBalance(claim);
  const principal = outstandingOf(doc);
  const estimate = lateInterest({
    ...doc,
    total: documentTotals(doc).total,
    today: new Date(),
    confirmedBusiness: true,
    singleDeadline: true,
    agreedRate: claim.agreedRate,
    includeRecovery: !!latest.recovery,
  });
  const revision = claimRevision(estimate);
  const row = (name: string, amount: Cents) => (
    <div className="flex justify-between gap-2">
      <span>{name}</span>
      <span className="amount whitespace-nowrap">{formatEUR(amount)}</span>
    </div>
  );
  const remove = (id?: string) => {
    if (!window.confirm(t("claim.removeConfirm"))) return;
    salesStore.update(doc.id, {
      lateClaim: id ? { ...claim, entries: claim.entries.filter((e) => e.id !== id) } : undefined,
    });
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
        <div className="flex flex-wrap justify-between gap-1 font-semibold">
          <span>{t(`claim.${b.status}`)}</span>
          {formatDate(latest.asOf)}
        </div>
        {row(t("claim.invoice"), principal)}
        {row(t("claim.interest"), b.interest)}
        {row(t("sales.lateInterest.recovery"), b.recovery)}
        <div className="border-t border-border pt-2 font-semibold">
          {row(t("claim.pending"), cents(principal + b.total))}
        </div>
      </div>
      {unsupported ? (
        <p>{t("sales.lateInterest.unsupported")}</p>
      ) : estimate.error ? (
        <p>{t(`sales.lateInterest.${estimate.error}`, { date: estimate.date && formatDate(estimate.date) })}</p>
      ) : (
        revision &&
        revision.asOf > latest.asOf &&
        revision.interest > latest.interest && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="amount">
              {t("claim.extra", { amount: formatEUR(cents(revision.interest - latest.interest)) })}
            </span>
            <Button
              type="button"
              variant="secondary"
              onClick={() =>
                salesStore.update(doc.id, { lateClaim: { ...claim, revisions: [...claim.revisions, revision] } })
              }
            >
              {t("claim.update")}
            </Button>
          </div>
        )
      )}
      <div className="flex flex-wrap gap-2">
        {!!b.total && (
          <>
            <Button type="button" onClick={() => setMode("collection")}>
              {t("claim.collect")}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setMode("waiver")}>
              {t("claim.waive")}
            </Button>
          </>
        )}
        <Button
          type="button"
          variant="secondary"
          onClick={() => void import("./late-claim-pdf").then((m) => m.downloadClaim(doc, latest))}
        >
          {t("claim.pdf")}
        </Button>
        {profile.kind === "selfEmployed" && (b.unrecognizedInterest > 0 || b.unrecognizedRecovery > 0) && (
          <Button type="button" variant="secondary" onClick={() => setMode("tax")}>
            {t("claim.taxAction")}
          </Button>
        )}
      </div>
      {mode && <EntryEditor key={mode} doc={doc} claim={claim} mode={mode} close={() => setMode(null)} />}
      <details>
        <summary className="cursor-pointer font-medium text-primary">{t("claim.history")}</summary>
        {claim.revisions.map((r) => (
          <div key={r.asOf} className="my-3">
            {row(t("claim.assessment", { date: formatDate(r.asOf) }), cents(r.interest + r.recovery))}
            {r.segments.map((s) => (
              <div className="amount text-xs text-muted-foreground" key={s.start}>
                {formatDate(s.start)} – {formatDate(s.end)} · {formatEUR(s.principal)} ×{" "}
                {(s.bps / 100).toLocaleString("es-ES")} % × {s.days}/{s.yearDays} = {formatEUR(s.interest)}
              </div>
            ))}
            {row(t("sales.lateInterest.recovery"), r.recovery)}
          </div>
        ))}
        {!claim.entries.length && (
          <Button type="button" variant="secondary" onClick={() => remove()}>
            {t("claim.removeClaim")}
          </Button>
        )}
      </details>
      {claim.entries.map((e) => (
        <div key={e.id} className="border-t border-border pt-2">
          <div className="flex flex-wrap items-center justify-between">
            <strong>
              {t(`claim.${e.kind}`)} · {formatDate(e.date)}
            </strong>
            <Button type="button" variant="ghost" size="sm" onClick={() => remove(e.id)}>
              {t("claim.remove")}
            </Button>
          </div>
          {e.kind === "collection" && paymentMethodName(e.paymentMethodId)}
          {!!e.interest && row(t("claim.interest"), e.interest)}
          {!!e.recovery && row(t("sales.lateInterest.recovery"), e.recovery)}
        </div>
      ))}
    </div>
  );
}

function EntryEditor({ doc, claim, mode, close }: Props & { mode: Kind; close: () => void }) {
  const { t } = useTranslation();
  const today = toIsoDate(new Date());
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState(defaultPaymentMethodId);
  const b = claimBalance(claim);
  const tax = mode === "tax";
  const limits = {
    principal: mode === "collection" ? outstandingOf(doc) : cents(0),
    interest: tax ? b.unrecognizedInterest : b.interest,
    recovery: tax ? b.unrecognizedRecovery : b.recovery,
  };
  const [values, setValues] = useState({
    principal: "0",
    interest: tax ? "0" : formatEurosInput(limits.interest),
    recovery: tax ? "0" : formatEurosInput(limits.recovery),
  });
  const principal = parseEuros(values.principal),
    interest = parseEuros(values.interest),
    recovery = parseEuros(values.recovery);
  const valid = (v: Cents | null, max: Cents) => v !== null && v >= 0 && v <= max;
  const ready =
    valid(principal, limits.principal) &&
    valid(interest, limits.interest) &&
    valid(recovery, limits.recovery) &&
    !!(interest || recovery) &&
    date > doc.dueOn! &&
    date <= today &&
    (mode !== "collection" || !!method);
  const save = () => {
    if (!ready || principal === null || interest === null || recovery === null) return;
    const entry = { id: newId(), date, interest, recovery };
    const next: LateClaim["entries"][number] =
      mode === "collection" ? { ...entry, kind: mode, paymentMethodId: method } : { ...entry, kind: mode };
    salesStore.update(doc.id, {
      lateClaim: { ...claim, entries: [...claim.entries, next] },
      ...(principal
        ? withPayments(doc, [
            ...(doc.payments ?? []),
            { id: newId(), amount: principal, date, paymentMethodId: method },
          ])
        : {}),
    });
    close();
  };
  const field = (key: keyof typeof limits, label: string) =>
    limits[key] > 0 && (
      <label className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {label}
          {tax && (
            <span className="block amount text-xs text-muted-foreground">
              {t("claim.limit", { amount: formatEUR(limits[key]) })}
            </span>
          )}
        </span>
        <Input
          inputMode="decimal"
          className="w-28 text-right amount"
          value={values[key]}
          onChange={(e) => setValues({ ...values, [key]: e.target.value })}
        />
      </label>
    );
  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-border p-3"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <strong>
        {t(`claim.${mode}`)} {tax && <HelpTip>{t("claim.taxHelp")}</HelpTip>}
      </strong>
      {tax && <div>{t("claim.taxNotice")}</div>}
      <label className="flex flex-wrap items-center justify-between gap-2">
        {t("common.date")}
        <Input type="date" className="w-auto" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      </label>
      {field("principal", t("claim.invoice"))}
      {field("interest", t("claim.interest"))}
      {field("recovery", t("sales.lateInterest.recovery"))}
      {mode === "collection" && (
        <GroupedSelect
          id="claim-method"
          aria-label={t("sales.salesForm.methodCollection")}
          value={method}
          onChange={setMethod}
          groups={[{ options: paymentMethodOptions(method) }]}
        />
      )}
      {ready ? (
        <strong className="amount">
          {t("claim.sum", { amount: formatEUR(cents((principal ?? 0) + (interest ?? 0) + (recovery ?? 0))) })}
        </strong>
      ) : tax && values.interest === "0" && values.recovery === "0" ? null : (
        <span role="alert">{t("claim.invalid")}</span>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!ready} onClick={save}>
          {t("claim.save")}
        </Button>
        <Button type="button" variant="secondary" onClick={close}>
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}
