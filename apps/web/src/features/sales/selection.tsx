import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Loader2, Plus, X } from "lucide-react";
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
import { MethodDialog } from "@/features/settings/method-dialog";
import { defaultPaymentMethodId, paymentMethodOptions } from "@/features/settings/settings-model";
import { settingsStore } from "@/features/settings/settings-store";
import { userStore, useEmailVerified, useUserSettings } from "@/features/settings/user-store";
import { sendErrorMessage } from "./document-dialogs";
import { TagsField } from "./document-editor";
import { defaultTemplateId, writeEmail } from "./email-templates";
import { useEmailTemplates } from "./email-templates-store";
import { Field, GroupedSelect } from "./form-fields";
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

/**
 * Settles every marked document by one method; each gets what it still owes. One date goes to
 * all of them, and each row can take its own: the rows not changed by hand follow the common one.
 */
export function BulkPaymentDialog({
  title,
  description,
  dateLabel,
  items,
  onConfirm,
  onOpenChange,
}: {
  title: string;
  description: string;
  /** «Fecha de cobro» or «Fecha de pago»: the common date and each row's. */
  dateLabel: string;
  items: PaymentItem[];
  onConfirm: (dates: Record<string, string>, paymentMethodId: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [own, setOwn] = useState<Record<string, string>>({});
  const [methodId, setMethodId] = useState(defaultPaymentMethodId());
  const [creatingMethod, setCreatingMethod] = useState(false);
  const dateOf = (id: string) => own[id] ?? date;
  const complete = !!methodId && items.every((item) => dateOf(item.id));
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        <form
          id="bulk-payment"
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!complete) return;
            onConfirm(Object.fromEntries(items.map((item) => [item.id, dateOf(item.id)])), methodId);
            onOpenChange(false);
          }}
        >
          <div className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-4">
            <Field label={dateLabel} required>
              {(p) => (
                <Input
                  {...p}
                  type="date"
                  required
                  value={date}
                  onChange={(e) => {
                    const next = e.target.value;
                    // Rows set to the old common date by hand follow the new one too
                    setOwn((rows) => Object.fromEntries(Object.entries(rows).filter(([, d]) => d !== date)));
                    setDate(next);
                  }}
                />
              )}
            </Field>
            <Field label={t("sales.selection.payment.method")} required>
              {(p) => (
                <div className="flex items-center gap-2.5">
                  <div className="min-w-0 flex-1 [&>*]:w-full">
                    <GroupedSelect
                      {...p}
                      value={methodId}
                      onChange={setMethodId}
                      groups={[{ options: paymentMethodOptions(methodId) }]}
                    />
                  </div>
                  <Button type="button" variant="secondary" onClick={() => setCreatingMethod(true)}>
                    <Plus aria-hidden="true" />
                    {t("common.newPaymentMethod")}
                  </Button>
                </div>
              )}
            </Field>
          </div>
          <div className="max-h-72 overflow-y-auto rounded-md border border-border">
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
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id} className="border-b border-divider last:border-b-0">
                    <td className={cn(table.td, "w-full max-w-0 py-1.5")}>
                      <span className="block truncate font-medium">{item.label}</span>
                      {item.party && <span className="block truncate text-xs text-muted-foreground">{item.party}</span>}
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
                        value={dateOf(item.id)}
                        aria-label={`${dateLabel} · ${item.label}`}
                        aria-invalid={!dateOf(item.id) || undefined}
                        onChange={(e) => setOwn((rows) => ({ ...rows, [item.id]: e.target.value }))}
                        className="w-40"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </form>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button type="submit" form="bulk-payment" disabled={!complete}>
            {title}
          </Button>
        </DialogFooter>
        {creatingMethod && <MethodDialog open onOpenChange={setCreatingMethod} method={null} onCreated={setMethodId} />}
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
  const [sent, setSent] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const withEmail = docs.filter((d) => clientOf(d).email);
  const withoutEmail = docs.filter((d) => !clientOf(d).email);
  const name = (d: SalesDocument) => `${d.number ?? ""} · ${clientOf(d).name}`;

  const send = async () => {
    setSending(true);
    setError(null);
    const { documentPdfFile } = await import("./sales-pdf");
    const { profile } = settingsStore.get();
    // One after another, from where a failed run stopped, so nothing goes twice
    for (const doc of withEmail.slice(sent)) {
      const current = salesStore.get(doc.id) ?? doc;
      const { subject, body } = writeEmail(templates, defaultTemplateId(templates, current.kind), current, profile);
      try {
        await sendEmail(
          { documentId: current.id, to: [clientOf(current).email!], cc: [], bccMe, subject: subject.trim(), body },
          [documentPdfFile(current)],
        );
        setSent((n) => n + 1);
      } catch (e) {
        setError(t("sales.selection.send.failed", { name: name(current), reason: sendErrorMessage(e) }));
        setSending(false);
        return;
      }
    }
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
