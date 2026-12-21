import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogClose,
} from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import type { LateClaim, SalesDocument } from "@cuentalibre/contracts";
import {
  addDays,
  claimBalance,
  assessmentAt,
  isSupportedDate,
  cents,
  newId,
  toIsoDate,
  type Cents,
} from "@cuentalibre/core";
import { formatDate, formatEurosInput, parseEuros } from "@/lib/format";
import { defaultPaymentMethodId, paymentMethodOptions, paymentMethodName } from "@/features/settings/settings-model";
import { salesStore } from "./sales-store";
import { documentTotals, outstandingOf, withPayments } from "./sales-model";
import { GroupedSelect } from "./form-fields";

type Kind = LateClaim["entries"][number]["kind"];
type Props = { doc: SalesDocument; claim: LateClaim; rectified?: boolean };

export function ClaimPanel({
  doc,
  claim,
  unsupported,
  rectified,
  collectionsInTable,
}: Props & { unsupported: boolean; collectionsInTable?: boolean }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Kind | null>(null);
  const b = claimBalance(claim);
  const principal = outstandingOf(doc);
  const payments = new Map(doc.payments?.map((payment) => [payment.id, payment.amount]));
  const row = (name: string, amount: Cents) => (
    <div className="flex justify-between gap-2">
      <span>{name}</span>
      <span className="amount whitespace-nowrap">{formatEUR(amount)}</span>
    </div>
  );
  return (
    <div className="flex flex-col gap-3">
      {!!claim.entries.length && (
        <div className="flex flex-col gap-2 rounded-lg bg-muted p-4">
          <div className="flex flex-wrap justify-between gap-1 font-semibold">
            <span>{t(`claim.${b.status}`)}</span>
          </div>
          {row(t("claim.invoice"), principal)}
          {row(t("claim.interest"), b.interest)}
          {row(t("sales.lateInterest.recovery"), b.recovery)}
          <div className="border-t border-border pt-2 font-semibold">
            {row(t("claim.pending"), cents(principal + b.total))}
          </div>
        </div>
      )}
      {unsupported ? (
        <p>{t("sales.lateInterest.unsupported")}</p>
      ) : (
        !mode &&
        !!b.total && (
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={() => setMode("collection")}>
              {t("claim.collect")}
            </Button>
            <Button type="button" variant="secondary" onClick={() => setMode("waiver")}>
              {t("claim.waive")}
            </Button>
          </div>
        )
      )}
      {mode && (
        <EntryEditor key={mode} doc={doc} claim={claim} rectified={rectified} mode={mode} close={() => setMode(null)} />
      )}

      {claim.entries
        .filter((e) => !collectionsInTable || e.kind === "waiver")
        .map((e) => (
          <div key={e.id} className="border-t border-border pt-2">
            <div className="flex flex-wrap items-center justify-between">
              <strong>
                {t(`claim.${e.kind}`)} · {formatDate(e.date)}
              </strong>
              <UndoClaimEntry doc={doc} entry={e} />
            </div>
            {e.kind === "collection" && paymentMethodName(e.paymentMethodId)}
            {e.kind === "collection" && payments.has(e.id) && row(t("claim.invoice"), payments.get(e.id)!)}
            {!!e.interest && row(t("claim.interest"), e.interest)}
            {!!e.recovery && row(t("sales.lateInterest.recovery"), e.recovery)}
          </div>
        ))}
    </div>
  );
}

type Entry = LateClaim["entries"][number];

// A single collection shares its ID across the invoice and late charges.
// Never match independent payments by date, amount or method.
export function removeClaimEntry(doc: SalesDocument, entry: Entry) {
  const claim = doc.lateClaim;
  if (!claim) return;
  const entries = claim.entries.filter((e) => e.id !== entry.id);
  const payments = doc.payments ?? [];
  const remaining = payments.filter((p) => p.id !== entry.id);
  salesStore.update(doc.id, {
    lateClaim: entries.length ? { ...claim, entries } : undefined,
    ...(entry.kind === "collection" && remaining.length !== payments.length ? withPayments(doc, remaining) : {}),
  });
}

function UndoClaimEntry({ doc, entry }: { doc: SalesDocument; entry: Entry }) {
  const { t } = useTranslation();
  if (entry.kind === "collection") {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="hover:text-destructive"
        aria-label={t("sales.paymentsDialog.remove", {
          noun: t("sales.paymentsDialog.words.collectionNoun"),
          date: formatDate(entry.date),
        })}
        onClick={() => removeClaimEntry(doc, entry)}
      >
        <Trash2 strokeWidth={1.8} aria-hidden="true" />
      </Button>
    );
  }
  const charges = cents(entry.interest + entry.recovery);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button type="button" variant="secondary" size="sm">
          {t("claim.undo")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogTitle>{t("claim.undoWaiver")}</DialogTitle>
        <DialogDescription>
          {t("claim.undoSingle", { amount: formatEUR(charges), date: formatDate(entry.date) })}
        </DialogDescription>
        <div className="flex flex-col gap-2">
          <Button type="button" variant="secondary" onClick={() => removeClaimEntry(doc, entry)}>
            {t("claim.undoAmount", { amount: formatEUR(charges) })}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              {t("common.cancel")}
            </Button>
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// One width for every control; phones stack the label above a full-width control
const row = "flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2";
const control = "w-full sm:w-36";

function EntryEditor({ doc, claim, rectified, mode, close }: Props & { mode: Kind; close: () => void }) {
  const { t } = useTranslation();
  const today = toIsoDate(new Date());
  const [date, setDate] = useState(today);
  const [agreedOn, setAgreedOn] = useState("");
  const [method, setMethod] = useState(defaultPaymentMethodId);
  const latest = claim.revisions.at(-1)!;
  const stored = doc.lateClaim;
  const prior = stored?.revisions.at(-1);
  const assessment =
    isSupportedDate(date) && date <= today && date >= (stored?.entries.at(-1)?.date ?? "")
      ? assessmentAt({
          ...doc,
          total: documentTotals(doc).total,
          today: new Date(date + "T12:00:00"),
          confirmedBusiness: true,
          singleDeadline: true,
          agreedRate: claim.agreedRate,
          includeRecovery: !!latest.recovery,
        })
      : null;
  const capped = rectified && assessment && assessment.interest > latest.interest;
  const b = claimBalance({ revisions: [capped ? latest : (assessment ?? latest)], entries: claim.entries });
  const limits = {
    principal: mode === "collection" ? outstandingOf(doc) : cents(0),
    interest: b.interest,
    recovery: b.recovery,
  };
  const [overrides, setOverrides] = useState<Partial<Record<keyof typeof limits, string>>>({});
  const values = {
    principal: formatEurosInput(limits.principal),
    interest: formatEurosInput(limits.interest),
    recovery: formatEurosInput(limits.recovery),
    ...overrides,
  };
  const principal = parseEuros(values.principal),
    interest = parseEuros(values.interest),
    recovery = parseEuros(values.recovery);
  const valid = (v: Cents | null, max: Cents) => v !== null && v >= 0 && v <= max;
  const showAgreement = mode === "collection" && interest !== null && interest > 0;
  const invalidAgreement =
    showAgreement && !!agreedOn && (!isSupportedDate(agreedOn) || agreedOn <= doc.dueOn! || agreedOn > date);
  const ready =
    !invalidAgreement &&
    !!assessment &&
    valid(principal, limits.principal) &&
    valid(interest, limits.interest) &&
    valid(recovery, limits.recovery) &&
    !!(interest || recovery) &&
    date > doc.dueOn! &&
    date <= today &&
    (mode !== "collection" || !!method);
  const save = () => {
    if (!ready || !assessment || principal === null || interest === null || recovery === null) return;
    const entry = { id: newId(), date, interest, recovery };
    const next: LateClaim["entries"][number] =
      mode === "collection"
        ? { ...entry, kind: mode, paymentMethodId: method, ...(showAgreement && agreedOn ? { agreedOn } : {}) }
        : { ...entry, kind: mode };
    salesStore.update(doc.id, {
      lateClaim: {
        ...claim,
        revisions:
          prior && stored
            ? !rectified && assessment.interest > prior.interest
              ? [...stored.revisions, assessment]
              : stored.revisions
            : [assessment],
        entries: [...claim.entries, next],
      },
      ...(principal
        ? withPayments(doc, [
            ...(doc.payments ?? []),
            { id: entry.id, amount: principal, date, paymentMethodId: method },
          ])
        : {}),
    });
    close();
  };
  const field = (key: keyof typeof limits, label: string) =>
    limits[key] > 0 && (
      <label className={row}>
        <span>{label}</span>
        <Input
          inputMode="decimal"
          className={cn(control, "text-right amount")}
          value={values[key]}
          onChange={(e) => setOverrides({ ...overrides, [key]: e.target.value })}
        />
      </label>
    );
  return (
    <div
      className="flex flex-col gap-3 reveal rounded-lg border border-border p-3"
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <strong>{t(`claim.${mode}`)}</strong>

      <label className={row}>
        {t("common.date")}
        <Input
          type="date"
          className={control}
          min={stored?.entries.at(-1)?.date ?? addDays(doc.dueOn!, 1)}
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {field("principal", t("claim.invoice"))}
      {field("interest", t("claim.interest"))}
      {showAgreement && (
        <label className={row}>
          {t("claim.agreedOn")}
          <Input
            type="date"
            className={control}
            min={addDays(doc.dueOn!, 1)}
            max={date}
            value={agreedOn}
            onChange={(e) => setAgreedOn(e.target.value)}
          />
        </label>
      )}
      {field("recovery", t("sales.lateInterest.recovery"))}
      {mode === "collection" && (
        <div className={row}>
          <label htmlFor="claim-method">{t("sales.salesForm.methodCollection")}</label>
          <GroupedSelect
            id="claim-method"
            className={control}
            value={method}
            onChange={setMethod}
            groups={[{ options: paymentMethodOptions(method) }]}
          />
        </div>
      )}
      {ready ? (
        <strong className="amount">
          {t("claim.sum", { amount: formatEUR(cents((principal ?? 0) + (interest ?? 0) + (recovery ?? 0))) })}
        </strong>
      ) : (
        <span role="alert">
          {t(invalidAgreement ? "claim.invalidAgreement" : assessment ? "claim.invalid" : "claim.invalidDate")}
        </span>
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
