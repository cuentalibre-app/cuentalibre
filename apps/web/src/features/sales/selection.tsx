import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, X } from "lucide-react";
import { toIsoDate, type Cents } from "@cuentalibre/core";
import type { SalesDocument } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Checkbox, Input } from "@cuentalibre/ui/components/input";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { Notice } from "@/components/page";
import { sendEmail } from "@/data/email";
import { formatDate } from "@/lib/format";
import { VerifyEmailDialog } from "@/features/auth/email-code";
import { defaultPaymentMethodId, paymentMethodOptions } from "@/features/settings/settings-model";
import { settingsStore } from "@/features/settings/settings-store";
import { userStore, useEmailVerified, useUserSettings } from "@/features/settings/user-store";
import { sendErrorMessage } from "./document-dialogs";
import { TagsField } from "./document-editor";
import { defaultTemplateId, writeEmail } from "./email-templates";
import { useEmailTemplates } from "./email-templates-store";
import { GroupedSelect } from "./form-fields";
import { clientOf } from "./sales-model";
import { salesStore } from "./sales-store";

/* Marking rows of a document list (desktop tables) to act on them together. */

export interface Selection {
  /** The marked rows that are still shown, in the list's order. */
  ids: string[];
  has: (id: string) => boolean;
  toggle: (id: string) => void;
  toggleAll: () => void;
  clear: () => void;
  all: boolean;
}

/**
 * The marked rows among `visible`. Changing `resetKey` (the period, the filters) unmarks them all,
 * so nothing hidden by the new view stays marked by surprise.
 */
export function useSelection(visible: string[], resetKey: string): Selection {
  const [state, setState] = useState({ key: resetKey, ids: new Set<string>() });
  let marked = state.ids;
  if (state.key !== resetKey) {
    marked = new Set();
    setState({ key: resetKey, ids: marked });
  }
  const ids = visible.filter((id) => marked.has(id));
  const all = visible.length > 0 && ids.length === visible.length;
  const set = (next: Set<string>) => setState({ key: resetKey, ids: next });
  return {
    ids,
    has: (id) => marked.has(id),
    toggle: (id) => {
      const next = new Set(marked);
      if (!next.delete(id)) next.add(id);
      set(next);
    },
    toggleAll: () => set(new Set(all ? [] : visible)),
    clear: () => set(new Set()),
    all,
  };
}

const cell = "w-px pr-0 first:pl-3.5";

/** The header cell that marks or unmarks every row shown. */
export function SelectAllHeader({ selection }: { selection: Selection }) {
  const { t } = useTranslation();
  const box = useRef<HTMLInputElement>(null);
  const some = selection.ids.length > 0 && !selection.all;
  useEffect(() => {
    if (box.current) box.current.indeterminate = some;
  }, [some]);
  return (
    <th scope="col" className={cn(table.th, cell)}>
      <Checkbox
        ref={box}
        checked={selection.all}
        onChange={selection.toggleAll}
        aria-label={t("sales.selection.selectAll")}
        className="align-middle"
      />
    </th>
  );
}

export function SelectCell({ selection, id, label }: { selection: Selection; id: string; label: string }) {
  const { t } = useTranslation();
  return (
    <td className={cn(table.td, cell)}>
      <Checkbox
        checked={selection.has(id)}
        onChange={() => selection.toggle(id)}
        aria-label={t("sales.selection.select", { label })}
        className="align-middle"
      />
    </td>
  );
}

/** Takes the toolbar's place while rows are marked: how many, and what can be done with them. */
export function SelectionBar({
  label,
  onClear,
  children,
}: {
  /** How many rows are marked, in words. */
  label: string;
  onClear: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      role="toolbar"
      aria-label={t("sales.selection.toolbar")}
      className="flex flex-wrap items-center gap-2.5 bg-primary-soft/40 px-4 py-3"
    >
      <Button variant="ghost" size="icon" onClick={onClear} aria-label={t("sales.selection.clear")}>
        <X strokeWidth={1.8} aria-hidden="true" />
      </Button>
      <span className="text-sm font-medium" role="status">
        {label}
      </span>
      <div className="ml-auto flex flex-wrap items-center gap-2.5">{children}</div>
    </div>
  );
}

/** Adds tags to every marked document; the tags each already had stay. */
export function BulkTagsDialog({
  onSave,
  onOpenChange,
}: {
  onSave: (tags: string[]) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [tags, setTags] = useState<string[]>([]);
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t("sales.selection.tags.title")}</DialogTitle>
        <DialogDescription>{t("sales.selection.tags.description")}</DialogDescription>
        <TagsField tags={tags} onChange={setTags} />
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button
            disabled={tags.length === 0}
            onClick={() => {
              onSave(tags);
              onOpenChange(false);
            }}
          >
            {t("sales.selection.tags.add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Merges new tags into a document's own. */
export const withTags = (current: string[] | undefined, added: string[]) => [
  ...new Set([...(current ?? []), ...added]),
];

/** A marked document to settle, as the payment dialog lists it. */
export interface PaymentItem {
  id: string;
  /** Its number, or its concept when it has none. */
  label: string;
  /** The client, supplier or payee, if any. */
  party?: string;
  /** Its own date (issue date, or the expense's date). */
  date: string;
  /** What it still owes. */
  amount: Cents;
}

/** The date and method a marked document is settled on. */
export interface Settlement {
  date: string;
  paymentMethodId: string;
}

/** Settles every marked document, each on its own date and by its own method, for what it still owes. */
export function BulkPaymentDialog({
  title,
  description,
  dateLabel,
  items: current,
  onConfirm,
  onOpenChange,
}: {
  title: string;
  description: string;
  /** «Fecha de cobro» or «Fecha de pago». */
  dateLabel: string;
  items: PaymentItem[];
  onConfirm: (settlements: Record<string, Settlement>) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  // The documents it opened with, as they are now: one that falls due again meanwhile (from another
  // tab) isn't added, one settled meanwhile drops out, and amounts show what will be recorded
  const [settlements, setSettlements] = useState<Record<string, Settlement>>(() => {
    const first = { date: toIsoDate(new Date()), paymentMethodId: defaultPaymentMethodId() };
    return Object.fromEntries(current.map((item) => [item.id, first]));
  });
  const items = current.filter((item) => item.id in settlements);
  const change = (id: string, patch: Partial<Settlement>) =>
    setSettlements((all) => ({ ...all, [id]: { ...all[id]!, ...patch } }));
  const complete = items.length > 0 && items.every((item) => settlements[item.id]!.date && settlements[item.id]!.paymentMethodId);
  const methodLabel = t("sales.selection.payment.method");
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[54rem]">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form
          id="bulk-payment"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!complete) return;
            onConfirm(settlements);
            onOpenChange(false);
          }}
          className="max-h-96 overflow-y-auto rounded-md border border-border"
        >
          <table className="w-full border-collapse text-sm">
            <thead className="sticky top-0 z-10">
              <tr className={table.headRow}>
                <th scope="col" className={table.th}>
                  {t("sales.selection.payment.document")}
                </th>
                <th scope="col" className={table.th}>
                  {t("common.date")}
                </th>
                <th scope="col" className={cn(table.th, "text-right")}>
                  {t("sales.selection.payment.pending")}
                </th>
                <th scope="col" className={table.th}>
                  {dateLabel}
                </th>
                <th scope="col" className={table.th}>
                  {methodLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const { date, paymentMethodId } = settlements[item.id]!;
                return (
                  <tr key={item.id} className="border-b border-divider last:border-b-0">
                    <td className={cn(table.td, "w-full max-w-0 py-1.5")}>
                      <span className="block truncate font-medium" title={item.label}>
                        {item.label}
                      </span>
                      {item.party && (
                        <span className="block truncate text-xs text-muted-foreground" title={item.party}>
                          {item.party}
                        </span>
                      )}
                    </td>
                    <td className={cn(table.td, "py-1.5 whitespace-nowrap text-muted-foreground tabular-nums")}>
                      {formatDate(item.date)}
                    </td>
                    <td className={cn(table.td, "py-1.5 text-right amount whitespace-nowrap")}>
                      {formatEUR(item.amount)}
                    </td>
                    <td className={cn(table.td, "py-1.5")}>
                      <Input
                        type="date"
                        required
                        value={date}
                        aria-label={`${dateLabel} · ${item.label}`}
                        aria-invalid={!date || undefined}
                        onChange={(e) => change(item.id, { date: e.target.value })}
                        className="w-40"
                      />
                    </td>
                    <td className={cn(table.td, "py-1.5")}>
                      <GroupedSelect
                        id={`bulk-method-${item.id}`}
                        aria-label={`${methodLabel} · ${item.label}`}
                        value={paymentMethodId}
                        onChange={(id) => change(item.id, { paymentMethodId: id })}
                        groups={[{ options: paymentMethodOptions(paymentMethodId) }]}
                        className="w-52"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="bulk-payment" disabled={!complete}>
            {title}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Emails each marked document to its client, with its PDF and the default template of its kind.
 * Documents whose client has no email are left out, and listed.
 */
export function BulkSendDialog({
  docs,
  onDone,
  onOpenChange,
}: {
  docs: SalesDocument[];
  onDone: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const templates = useEmailTemplates();
  const verified = useEmailVerified();
  const { profile: account } = useUserSettings();
  const [verifying, setVerifying] = useState(false);
  const [bccMe, setBccMe] = useState(true);
  const [sending, setSending] = useState(false);
  // The batch is fixed when the dialog opens, and what went out is kept by ID, so a retry
  // after a failure sends exactly what's left even if the list changed meanwhile
  const [batch] = useState(docs);
  const [sentIds, setSentIds] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  // The list can take the dialog away mid-run (a resize to phone, a sync that filters the rows
  // out): stop there rather than keep sending where no one sees progress or errors
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
    };
  }, []);
  const withEmail = batch.filter((d) => clientOf(d).email);
  const withoutEmail = batch.filter((d) => !clientOf(d).email);
  const sent = withEmail.filter((d) => sentIds.has(d.id)).length;
  const name = (d: SalesDocument) => `${d.number ?? ""} · ${clientOf(d).name}`;

  const send = async () => {
    setSending(true);
    setError(null);
    let documentPdfFile: typeof import("./sales-pdf").documentPdfFile;
    try {
      ({ documentPdfFile } = await import("./sales-pdf"));
    } catch (e) {
      setError(sendErrorMessage(e));
      setSending(false);
      return;
    }
    const { profile } = settingsStore.get();
    // One after another, from where a failed run stopped, so nothing goes twice
    for (const doc of withEmail.filter((d) => !sentIds.has(d.id))) {
      if (gone.current) return;
      const current = salesStore.get(doc.id) ?? doc;
      const { subject, body } = writeEmail(templates, defaultTemplateId(templates, current.kind), current, profile);
      try {
        await sendEmail(
          { documentId: current.id, to: [clientOf(current).email!], cc: [], bccMe, subject: subject.trim(), body },
          [documentPdfFile(current)],
        );
        setSentIds((ids) => new Set(ids).add(doc.id));
      } catch (e) {
        if (gone.current) return;
        setError(t("sales.selection.send.failed", { name: name(current), reason: sendErrorMessage(e) }));
        setSending(false);
        return;
      }
    }
    // Gone meanwhile: the list may hold a new selection by now, which onDone would clear
    if (gone.current) return;
    setSending(false);
    onDone();
    onOpenChange(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !sending && onOpenChange(open)}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{t("sales.selection.send.title", { count: withEmail.length })}</DialogTitle>
        <DialogDescription>{t("sales.selection.send.description")}</DialogDescription>
        {!verified && (
          <Notice role="status" tone="warning">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <p className="m-0 flex-1">{t("sales.documentDialogs.sendDialog.sendDocuments")}</p>
              <Button size="sm" variant="secondary" onClick={() => setVerifying(true)}>
                {t("sales.documentDialogs.sendDialog.action")}
              </Button>
            </div>
          </Notice>
        )}
        {withoutEmail.length > 0 && (
          <Notice tone="warning">
            <p className="m-0">{t("sales.selection.send.withoutEmail", { count: withoutEmail.length })}</p>
            <ul className="m-0 mt-1 pl-5">
              {withoutEmail.map((d) => (
                <li key={d.id}>{name(d)}</li>
              ))}
            </ul>
          </Notice>
        )}
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox className="mt-px" checked={bccMe} onChange={(e) => setBccMe(e.target.checked)} />
          <span className="min-w-0">
            {t("sales.documentDialogs.sendDialog.message3")}
            {account.email && (
              <span className="text-muted-foreground">
                {t("sales.documentDialogs.sendDialog.message4", { email: account.email })}
              </span>
            )}
          </span>
        </label>
        {sent > 0 && (
          <p className="m-0 text-sm text-muted-foreground" role="status">
            {t("sales.selection.send.progress", { sent, count: withEmail.length })}
          </p>
        )}
        {error && (
          <Notice role="alert" tone="danger">
            {error}
          </Notice>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary" disabled={sending}>
              {t("common.cancel")}
            </Button>
          </DialogClose>
          <Button disabled={!verified || sending || withEmail.length === 0} onClick={() => void send()}>
            {sending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {t("sales.selection.send.action", { count: withEmail.length - sent })}
          </Button>
        </DialogFooter>
        <VerifyEmailDialog
          email={account.email}
          open={verifying}
          onOpenChange={setVerifying}
          onVerified={(verifiedEmail) => userStore.emailVerified(verifiedEmail)}
        />
      </DialogContent>
    </Dialog>
  );
}
