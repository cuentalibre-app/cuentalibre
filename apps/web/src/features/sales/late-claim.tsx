import { Undo2 } from "lucide-react";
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
type Props = { doc: SalesDocument; claim: LateClaim };

export function ClaimPanel({ doc, claim, unsupported }: Props & { unsupported: boolean }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState<Kind | null>(null);
  const b = claimBalance(claim);
  const principal = outstandingOf(doc);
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
      {mode && <EntryEditor key={mode} doc={doc} claim={claim} mode={mode} close={() => setMode(null)} />}

      {claim.entries.map((e) => (
        <div key={e.id} className="border-t border-border pt-2">
          <div className="flex flex-wrap items-center justify-between">
            <strong>
              {t(`claim.${e.kind}`)} · {formatDate(e.date)}
            </strong>
            <UndoClaimEntry doc={doc} entry={e} />
          </div>
          {e.kind === "collection" && paymentMethodName(e.paymentMethodId)}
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
export function UndoClaimEntry({ doc, entry, compact }: { doc: SalesDocument; entry: Entry; compact?: boolean }) {
  const { t } = useTranslation();
  const payment = entry.kind === "collection" && doc.payments?.find((p) => p.id === entry.id);
  const charges = cents(entry.interest + entry.recovery);
  const undo = (includeInvoice: boolean) => {
    const claim = doc.lateClaim;
    if (!claim) return;
    const entries = claim.entries.filter((e) => e.id !== entry.id);
    salesStore.update(doc.id, {
      lateClaim: entries.length ? { ...claim, entries } : undefined,
      ...(includeInvoice && payment
        ? withPayments(
            doc,
            doc.payments!.filter((p) => p.id !== payment.id),
          )
        : {}),
    });
  };
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={compact ? "ghost" : "secondary"}
          size={compact ? "icon-sm" : "sm"}
          aria-label={t("claim.undo")}
        >
          {compact ? <Undo2 aria-hidden="true" /> : t("claim.undo")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogTitle>{t(entry.kind === "collection" ? "claim.undoCollection" : "claim.undoWaiver")}</DialogTitle>
        <DialogDescription>
          {payment
            ? t("claim.split", {
                invoice: formatEUR(payment.amount),
                charges: formatEUR(charges),
                date: formatDate(entry.date),
              })
            : t("claim.undoSingle", { amount: formatEUR(charges), date: formatDate(entry.date) })}
        </DialogDescription>
        <div className="flex flex-col gap-2">
          {payment && (
            <Button type="button" variant="secondary" onClick={() => undo(true)}>
              {t("claim.undoAll", { amount: formatEUR(cents(payment.amount + charges)) })}
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => undo(false)}>
            {t(payment ? "claim.undoCharges" : "claim.undoAmount", { amount: formatEUR(charges) })}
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

function EntryEditor({ doc, claim, mode, close }: Props & { mode: Kind; close: () => void }) {
  const { t } = useTranslation();
  const today = toIsoDate(new Date());
  const [date, setDate] = useState(today);
  const [method, setMethod] = useState(defaultPaymentMethodId);
  const [agreedOn, setAgreedOn] = useState("");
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
  const b = claimBalance({ revisions: [assessment ?? latest], entries: claim.entries });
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
  const ready =
    !!assessment &&
    (!agreedOn || (!!interest && agreedOn > doc.dueOn! && agreedOn <= date)) &&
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
        ? { ...entry, kind: mode, paymentMethodId: method, ...(agreedOn ? { agreedOn } : {}) }
        : { ...entry, kind: mode };
    salesStore.update(doc.id, {
      lateClaim: {
        ...claim,
        revisions:
          prior && stored
            ? assessment.interest > prior.interest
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
      <label className="flex flex-wrap items-center justify-between gap-2">
        <span>{label}</span>
        <Input
          inputMode="decimal"
          className="w-28 text-right amount"
          value={values[key]}
          onChange={(e) => setOverrides({ ...overrides, [key]: e.target.value })}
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
      <strong>{t(`claim.${mode}`)}</strong>

      <label className="flex flex-wrap items-center justify-between gap-2">
        {t("common.date")}
        <Input
          type="date"
          className="w-auto"
          min={stored?.entries.at(-1)?.date ?? addDays(doc.dueOn!, 1)}
          value={date}
          max={today}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      {field("principal", t("claim.invoice"))}
      {field("interest", t("claim.interest"))}
      {field("recovery", t("sales.lateInterest.recovery"))}
      {mode === "collection" && limits.interest > 0 && (
        <details>
          <summary className="cursor-pointer text-sm">{t("claim.agreement")}</summary>
          <Input
            aria-label={t("claim.agreedOn")}
            type="date"
            value={agreedOn}
            min={addDays(doc.dueOn!, 1)}
            max={date}
            onChange={(e) => setAgreedOn(e.target.value)}
          />
        </details>
      )}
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
      ) : (
        <span role="alert">{t(assessment ? "claim.invalid" : "claim.invalidDate")}</span>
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
