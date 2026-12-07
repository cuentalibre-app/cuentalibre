import { useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from "react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { CircleAlert, CircleCheck, Clock, Loader2, Plus, Sparkles, TriangleAlert, Upload, X } from "lucide-react";
import type { Attachment, PurchaseExtraction } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { DemoNotice } from "@/components/demo-notice";
import { BackLink, HelpTip, Page, PageHeader } from "@/components/page";
import { ApiError } from "@/data/api";
import { canRetryReading, readAttachment, readingError } from "@/data/extraction";
import { attachFile, discardAttachments, filesAreStored } from "@/data/files";
import { createStore } from "@/data/store";
import { sessionState } from "@/features/auth/session";
import { quarterName } from "@/features/closing/closing-model";
import { useLockedQuarter } from "@/features/closing/closing-store";
import { contactsStore, useContacts } from "@/features/contacts/contacts-store";
import { defaultPaymentMethodId } from "@/features/settings/settings-model";
import { formatDate } from "@/lib/format";
import { planBatch, problemField, type BulkKind, type BulkPlan, type BulkProblem } from "./bulk-reading-model";
import { EXPENSES_PATH, NEW_EXPENSE_PATH, expensePath } from "./expenses-model";
import { expensesStore, useExpenses } from "./expenses-store";
import { NEW_PURCHASE_PATH, PURCHASES_PATH } from "./purchases-model";
import { purchasesStore, usePurchaseInvoices } from "./purchases-store";
import { draftTotal, isReadable } from "./reading-model";
import { handOff } from "./reading";
import { ReadingUsageGauge, useReadingUsage } from "./reading-usage";

/*
 * Importing many received invoices or receipts with AI. The browser reads the
 * files a few at a time with the single-document reading (the server keeps no
 * queue), then shows what each one would save. Nothing is saved until the user
 * confirms; a reading that needs a second look opens in the usual form.
 */

export const BULK_PATHS: Record<BulkKind, string> = {
  invoice: `${PURCHASES_PATH}/importar`,
  expense: `${EXPENSES_PATH}/importar`,
};
/** The batch named by the forms' `lote` parameter, if it names one. */
export const batchOf = (value: string | null): BulkKind | null =>
  value === "invoice" || value === "expense" ? value : null;

const LIST_PATHS: Record<BulkKind, string> = { invoice: PURCHASES_PATH, expense: EXPENSES_PATH };
const FORM_PATHS: Record<BulkKind, string> = { invoice: NEW_PURCHASE_PATH, expense: NEW_EXPENSE_PATH };

/** Readings sent to the server at once: enough to move along, few enough not to hit its rate limits. */
const AT_ONCE = 3;

interface Row {
  kind: BulkKind;
  attachment: Attachment;
  status: "waiting" | "reading" | "done" | "failed";
  extraction?: PurchaseExtraction;
  error?: { message: string; retry: boolean; demo: boolean };
}

/** The batch, kept while the tab is open so a row reviewed in the form comes back to it. */
const rows = createStore<Row[]>([]);
let reading = 0;
/** Until when the server asked to wait: readings and uploads share its per-minute limit. */
let pausedUntil = 0;

const change = (id: string, changes: Partial<Row>) =>
  rows.set(rows.get().map((r) => (r.attachment.id === id ? { ...r, ...changes } : r)));

function failure(error: unknown): Row["error"] {
  return {
    message: readingError(error),
    retry: canRetryReading(error),
    demo: sessionState() === "demo",
  };
}

/** Reads waiting rows, a few at a time, until none is left. */
function pump() {
  if (Date.now() < pausedUntil) return;
  while (reading < AT_ONCE) {
    const next = rows.get().find((r) => r.status === "waiting");
    if (!next) return;
    reading++;
    const { attachment } = next;
    change(attachment.id, { status: "reading" });
    readAttachment(attachment)
      .then((extraction) => {
        // Reading stored the file: records name the stored copy, and this tab's one can go
        const stored = filesAreStored() ? { ...attachment, url: undefined } : attachment;
        if (stored !== attachment) discardAttachments([attachment]);
        change(attachment.id, { status: "done", extraction, attachment: stored });
      })
      .catch((error: unknown) => {
        // Over the server's limit: back in line, and the queue waits as long as it says
        if (error instanceof ApiError && error.code === "rate_limited") {
          change(attachment.id, { status: "waiting" });
          const until = Date.now() + (error.retryAfter ?? 60) * 1000;
          if (until > pausedUntil) {
            pausedUntil = until;
            setTimeout(pump, until - Date.now());
          }
          return;
        }
        // Only this row: the server may still answer the others from its cache, or free what a failed reading took
        change(attachment.id, { status: "failed", error: failure(error) });
      })
      .finally(() => {
        reading--;
        pump();
      });
  }
}

/** Adds files to the batch and starts reading them. Files the model can't read are left out. */
export function addToBatch(kind: BulkKind, files: File[]) {
  // Rows saved in an earlier import have done their job
  pruneBatch(savedAttachments());
  const added = files
    .filter((f) => isReadable(f.name))
    .map((file): Row => ({ kind, attachment: attachFile(file), status: "waiting" }));
  rows.set([...rows.get(), ...added]);
  pump();
}

function retry(id: string) {
  change(id, { status: "waiting", error: undefined });
  pump();
}

function remove(row: Row) {
  rows.set(rows.get().filter((r) => r.attachment.id !== row.attachment.id));
  if (row.status !== "reading") discardAttachments([row.attachment]);
}

/** Attachments whose record is still on its way to the server: a rejection would bring their row back. */
const saving = new Set<string>();

/** Keeps the rows of a record being saved, here or in its form, until the server answers. */
export function trackSave(attachments: Attachment[] | undefined, sent: Promise<void>): Promise<void> {
  const ids = (attachments ?? []).map((a) => a.id);
  ids.forEach((id) => saving.add(id));
  return sent.then(() => ids.forEach((id) => saving.delete(id)));
}

/** Drops the rows already saved, so a new import starts with what is still to do. */
function pruneBatch(saved: { has: (id: string) => boolean }) {
  rows.set(rows.get().filter((r) => !saved.has(r.attachment.id) || saving.has(r.attachment.id)));
}

interface Saved {
  kind: BulkKind;
  path: string;
}

/** Where each attachment was saved: a received invoice or an expense, by the attachment's ID. */
function savedAttachments(): Map<string, Saved> {
  const saved = new Map<string, Saved>();
  for (const p of purchasesStore.all())
    for (const a of p.attachments ?? []) saved.set(a.id, { kind: "invoice", path: `${PURCHASES_PATH}/${p.id}` });
  for (const e of expensesStore.all())
    for (const a of e.attachments ?? []) saved.set(a.id, { kind: "expense", path: expensePath(e) });
  return saved;
}

export function BulkReadingPage({ kind }: { kind: BulkKind }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const all = rows.use();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const suppliers = useContacts("supplier");
  const lockedQuarterOf = useLockedQuarter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const saved = useMemo(savedAttachments, [purchases, expenses]);
  const batch = all.filter((r) => r.kind === kind);
  const read = batch.filter((r) => r.status === "done" && !saved.has(r.attachment.id));
  const plans = useMemo(() => {
    const items = read.map((r) => ({ attachment: r.attachment, extraction: r.extraction! }));
    const ctx = { purchases, expenses, suppliers, lockedQuarterOf, paymentMethodId: defaultPaymentMethodId() };
    const list = planBatch(kind, items, ctx);
    return new Map(read.map((r, i) => [r.attachment.id, list[i]!]));
  }, [all, saved, kind, purchases, expenses, suppliers, lockedQuarterOf]);
  const ready = [...plans.values()].filter((p) => p.ready);
  const toReview = [...plans.values()].filter((p) => !p.ready).length;
  const busy = batch.some((r) => r.status === "waiting" || r.status === "reading");
  const demo = sessionState() === "demo";
  // Read again as readings come back, so the count follows the batch
  const usage = useReadingUsage(all.filter((r) => r.status === "done" || r.status === "failed").length);

  const pick = (files: FileList | null) => {
    if (files?.length) addToBatch(kind, Array.from(files));
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    pick(e.dataTransfer.files);
  };

  const save = () => {
    const sent = ready.map((plan) => {
      if (plan.newSupplier) void contactsStore.add("supplier", plan.newSupplier);
      return plan.invoice
        ? trackSave(plan.invoice.attachments, purchasesStore.add(plan.invoice))
        : trackSave(plan.expense!.attachments, expensesStore.add(plan.expense!));
    });
    if (toReview === 0 && !busy) {
      // A rejected save takes its record back: its row stays, to try again from here
      void Promise.all(sent).then(() => pruneBatch(savedAttachments()));
      navigate(LIST_PATHS[kind]);
    }
  };

  /** Opens a reading in the form that suits it, to fix it there and come back. */
  const review = (row: Row, plan: BulkPlan) => {
    const other = kind === "invoice" ? "expense" : "invoice";
    const formKind = !plan.ready && plan.problem.code === "otherKind" ? other : kind;
    // Sent to the other form, the problem was being in this one: nothing left to point at there
    const problem = !plan.ready && formKind === kind ? plan.problem : undefined;
    handOff({ attachment: row.attachment, extraction: row.extraction, problem });
    navigate(`${FORM_PATHS[formKind]}?leer=${row.attachment.id}&lote=${kind}`);
  };

  const input = (
    <input
      ref={inputRef}
      type="file"
      multiple
      accept="application/pdf,image/*"
      className="sr-only"
      tabIndex={-1}
      onChange={(e) => {
        pick(e.target.files);
        e.target.value = "";
      }}
    />
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          back={<BackLink to={LIST_PATHS[kind]} label={t(`bulkReading.back.${kind}`)} />}
          title={t(`bulkReading.title.${kind}`)}
          inline={<HelpTip side="bottom">{t(`bulkReading.help.${kind}`)}</HelpTip>}
          // On phones the month's count gets a row of its own under the title, with the add button at its end
          actionsClassName="max-lg:w-full"
          actions={
            (usage || batch.length > 0) && (
              <>
                {usage && <ReadingUsageGauge usage={usage} />}
                {batch.length > 0 && (
                  <Button
                    variant="secondary"
                    className="max-lg:ml-auto max-lg:size-10 max-lg:px-0"
                    onClick={() => inputRef.current?.click()}
                  >
                    <Plus strokeWidth={2} aria-hidden="true" />
                    <span className="max-lg:sr-only">{t("bulkReading.addFiles")}</span>
                  </Button>
                )}
              </>
            )
          }
        />
        {input}

        {demo && <DemoNotice>{t("bulkReading.demo")}</DemoNotice>}

        {batch.length === 0 ? (
          <section
            aria-label={t("bulkReading.dropLabel")}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            className={cn(
              "flex animate-rise-in flex-col items-center gap-3 rounded-xl border border-dashed border-border px-5 py-12 text-center transition-colors duration-150",
              over && "border-primary bg-primary-soft",
            )}
          >
            <Upload className="size-6 text-muted-foreground" strokeWidth={1.8} aria-hidden="true" />
            <p className="m-0 font-medium max-sm:hidden pointer-coarse:hidden">{t(`bulkReading.drop.${kind}`)}</p>
            <Button onClick={() => inputRef.current?.click()}>
              <Sparkles strokeWidth={1.8} aria-hidden="true" />
              {t("bulkReading.pick")}
            </Button>
            <p className="m-0 text-xs text-muted-foreground">{t("bulkReading.formats")}</p>
          </section>
        ) : (
          <section
            aria-label={t(`bulkReading.listLabel.${kind}`)}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={onDrop}
            className={cn(
              "flex animate-rise-in flex-col overflow-hidden surface transition-shadow duration-150",
              over && "ring-2 ring-primary",
            )}
            style={{ "--i": 0 } as CSSProperties}
          >
            <ul className="m-0 flex list-none flex-col p-0">
              {batch.map((row) => (
                <BulkRow
                  key={row.attachment.id}
                  row={row}
                  plan={plans.get(row.attachment.id)}
                  saved={saved.get(row.attachment.id)}
                  onReview={review}
                />
              ))}
            </ul>
            <footer className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-border px-4 py-3">
              <p className="m-0 flex-1 text-sm text-muted-foreground" aria-live="polite">
                {busy
                  ? t("bulkReading.progress", {
                      done: batch.filter((r) => r.status === "done" || r.status === "failed").length,
                      count: batch.length,
                    })
                  : toReview > 0
                    ? t("bulkReading.toReview", { count: toReview })
                    : ready.length === 0 && t("bulkReading.nothingToSave")}
              </p>
              <Button className="max-sm:w-full" disabled={ready.length === 0} onClick={save}>
                {t(`bulkReading.save.${kind}`, { count: ready.length })}
              </Button>
            </footer>
          </section>
        )}
      </Page>
    </TooltipProvider>
  );
}

function BulkRow({
  row,
  plan,
  saved,
  onReview,
}: {
  row: Row;
  plan: BulkPlan | undefined;
  saved: Saved | undefined;
  onReview: (row: Row, plan: BulkPlan) => void;
}) {
  const { t } = useTranslation();
  const draft = row.extraction?.draft;
  const total = draft ? draftTotal(draft) : null;
  const name = draft?.supplier.name.trim() || row.attachment.name;
  const details =
    draft && [draft.number.trim(), draft.issuedOn && formatDate(draft.issuedOn)].filter(Boolean).join(" · ");

  const status = saved ? (
    <Status icon={CircleCheck} tone="text-success">
      <Link to={saved.path}>{t(`bulkReading.status.saved.${saved.kind}`)}</Link>
    </Status>
  ) : row.status === "waiting" ? (
    <Status icon={Clock} tone="text-muted-foreground">
      {t("bulkReading.status.waiting")}
    </Status>
  ) : row.status === "reading" ? (
    <Status icon={Loader2} tone="text-muted-foreground [&>svg]:animate-spin">
      {t("bulkReading.status.reading")}
    </Status>
  ) : row.status === "failed" ? (
    <Status icon={CircleAlert} tone="text-destructive">
      {row.error?.demo ? t("bulkReading.status.demo") : row.error?.message}
      {row.error?.retry && !row.error.demo && (
        <>
          {" "}
          <Button variant="link" onClick={() => retry(row.attachment.id)}>
            {t("bulkReading.retry")}
          </Button>
        </>
      )}
    </Status>
  ) : plan?.ready ? (
    <Status icon={CircleCheck} tone="text-success">
      {plan.newSupplier ? t("bulkReading.status.readyNewSupplier") : t(`bulkReading.status.ready.${row.kind}`)}
    </Status>
  ) : plan ? (
    <Status icon={TriangleAlert} tone="text-warning">
      <ProblemText problem={plan.problem} kind={row.kind} />
    </Status>
  ) : null;

  return (
    <li className="flex items-start gap-3 border-divider px-4 py-3 [&+&]:border-t">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline gap-3">
          <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
          {total !== null && <span className="shrink-0 amount font-semibold">{formatEUR(total)}</span>}
        </div>
        {draft && (
          <span className="min-w-0 truncate text-sm text-muted-foreground">
            {details ? `${details} · ${row.attachment.name}` : row.attachment.name}
          </span>
        )}
        {status}
        {plan && !plan.ready && !saved && (
          <Button variant="secondary" size="sm" className="mt-1 self-start" onClick={() => onReview(row, plan)}>
            {t("bulkReading.review")}
          </Button>
        )}
      </div>
      {/* Kept when empty, so the amounts line up */}
      <div className="flex size-8 shrink-0 items-center justify-center">
        {!saved && (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t("bulkReading.remove", { name: row.attachment.name })}
            onClick={() => remove(row)}
          >
            <X aria-hidden="true" />
          </Button>
        )}
      </div>
    </li>
  );
}

function Status({ icon: Icon, tone, children }: { icon: typeof CircleCheck; tone: string; children: ReactNode }) {
  return (
    <span className={cn("flex items-start gap-1.5 text-sm", tone)}>
      <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0 text-foreground">{children}</span>
    </span>
  );
}

/** Why a reading can't be saved as it is, in words. */
export function problemMessage(t: TFunction, problem: BulkProblem, kind: BulkKind): string {
  switch (problem.code) {
    case "flag":
      return problem.message;
    case "currency":
      return t("bulkReading.problems.currency", { currency: problem.currency });
    case "locked":
      return t("bulkReading.problems.locked", { quarter: quarterName(problem.period) });
    case "otherKind":
    case "duplicate":
      return t(`bulkReading.problems.${problem.code}.${kind}`);
    default:
      return t(`bulkReading.problems.${problem.code}`);
  }
}

/** The import page's problem as a mark on the field that fixes it, like the reading's own marks. */
export function problemWarnings(t: TFunction, problem: BulkProblem | undefined, kind: BulkKind) {
  const field = problem && problemField(problem, kind);
  return field ? { [field]: problemMessage(t, problem, kind) } : {};
}

function ProblemText({ problem, kind }: { problem: BulkProblem; kind: BulkKind }) {
  const { t } = useTranslation();
  return problemMessage(t, problem, kind);
}
