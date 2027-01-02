import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { t } from "@/i18n";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { eurosToCents, statedTotal } from "@cuentalibre/core";
import type { Contact, Expense, PurchaseInvoice, SalesDocument } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { toDraft } from "@/features/contacts/contact-draft";
import { ExpenseForm } from "@/features/purchases/expense-form-page";
import { EXPENSE_TYPE_GROUPS, PURCHASE_OPERATION_TYPES } from "@/features/purchases/purchases-model";
import { PurchaseForm } from "@/features/purchases/purchase-form-page";
import { SalesForm } from "@/features/sales/sales-form-page";
import { INCOME_TYPE_GROUPS, OPERATION_TYPES, type OptionGroup } from "@/features/sales/sales-model";
import { scrollPageTo } from "@/lib/page-scroll";
import type { FormReview } from "./form-review";
import type { ImportedDocument, SavedDocument } from "./import-model";
import {
  doubtField,
  foreignOperation,
  nextPending,
  sharedAnswer,
  type DocumentAnswer,
  type Review,
  type ReviewDocument,
  type SharedAnswer,
} from "./import-review";
import { restoreImport, updateReview, useImportSession, type StoredReview } from "./import-session";
import { IMPORT_PATH, importDocumentPath } from "./transfer-model";
import { useReview } from "./use-review";

/** A document of the file under review, in the form that would create it. Saving only settles it: it's imported later. */
export function ImportDocumentPage() {
  const { status, review } = useImportSession();
  useEffect(() => void restoreImport(), []);
  if (status === "restoring") return null;
  return review ? <StoredDocument stored={review} /> : <Navigate to={IMPORT_PATH} replace />;
}

function StoredDocument({ stored }: { stored: StoredReview }) {
  const [params] = useSearchParams();
  const review = useReview(stored);
  const document = review.documents.find((d) => d.key === params.get("fila"));
  if (!document || (document.status !== "pending" && document.status !== "ready"))
    return <Navigate to={IMPORT_PATH} replace />;
  return <DocumentForm key={document.key} document={document} review={review} stored={stored} />;
}

const operationLabel = (kind: ReviewDocument["kind"], document: ImportedDocument) =>
  (kind === "sales" ? OPERATION_TYPES : PURCHASE_OPERATION_TYPES).find(
    (o) => "operationType" in document && o.value === document.operationType,
  )?.label;

/** The fields a doubt can be about, as the form's notice names them. */
const fieldLabel = (kind: ReviewDocument["kind"], field: string) => {
  const labels: Record<string, string> = {
    clientId: t("formErrors.fields.client"),
    supplierId: t("formErrors.fields.supplier"),
    number: t("formErrors.fields.number"),
    issuedOn: kind === "sales" ? t("formErrors.fields.date") : t("formErrors.fields.issuedOn"),
    date: t("formErrors.fields.date"),
    dueOn: t("formErrors.fields.dueOn"),
    operationOn: t("formErrors.fields.operationOn"),
    operationType: t("formErrors.fields.operationType"),
    incomeType: t("formErrors.fields.incomeType"),
    expenseType: t("formErrors.fields.expenseType"),
    imputation: t("formErrors.fields.imputation"),
    vatImputation: t("formErrors.fields.vatImputation"),
    withholding: t("formErrors.fields.withholding"),
    concept: t("formErrors.fields.concept"),
    amount: t("formErrors.fields.amount"),
    payments: kind === "sales" ? t("formErrors.fields.collection") : t("formErrors.fields.payments"),
    lines: t("formErrors.fields.lines"),
  };
  return labels[field]!;
};

/** The document as its form takes it: with the operation a foreign contact most likely needs, and its doubts. */
function formReview(
  { key, kind, file, item, doubts }: ReviewDocument,
  { previews }: Review,
  { workbook }: StoredReview,
  place: string,
): Omit<FormReview<ImportedDocument>, "remaining" | "onSave"> {
  const has = (code: string) => doubts.some((d) => d.code === code);
  const { contact } = item;
  let document = item.document;
  if (has("foreign") && contact)
    document = { ...document, operationType: foreignOperation(kind, contact) } as typeof document;
  // Without a valid tax ID the contact can't be created, so the form asks for one
  if (has("taxId")) document = { ...document, [kind === "sales" ? "clientId" : "supplierId"]: "" };
  const stated = kind === "expenses" ? null : statedTotal(file.rows.map((r) => r.cells));
  const own = workbook.files[kind].findIndex((f) => f.key === key);
  return {
    document,
    contact: has("taxId") ? undefined : contact,
    newContact: has("taxId") && contact ? toDraft(contact) : undefined,
    doubts: doubts
      .filter((d) => d.code !== "locked")
      .map((d) => ({
        field: doubtField(d),
        label: fieldLabel(kind, doubtField(d)),
        message:
          d.code === "foreign"
            ? `${d.message} ${t("importReview.form.foreign", { operation: operationLabel(kind, document) })}`
            : d.message,
      })),
    asksLines: doubts.some((d) => d.code === "cell" && doubtField(d) === "lines"),
    statedTotal: stated === null ? null : eurosToCents(stated),
    others: previews[kind].items.filter((o, i) => i !== own && o.errors.length === 0).map((o) => o.document),
    place,
  };
}

function DocumentForm({
  document,
  review,
  stored,
}: {
  document: ReviewDocument;
  review: Review;
  stored: StoredReview;
}) {
  useTranslation();
  const navigate = useNavigate();
  const { kind } = document;
  // As it was when opened: reading the file again gives new IDs to what isn't saved yet
  const [opened] = useState(() => ({
    document,
    form: formReview(
      document,
      review,
      stored,
      t("importReview.form.place", {
        line: document.file.rows[0]!.line,
        sheet: stored.workbook.sheets[document.file.sheet]!.name,
      }),
    ),
  }));
  const [asking, setAsking] = useState<{ saved: SavedDocument; shared: SharedAnswer } | null>(null);

  const settle = (saved: SavedDocument, others: ReadonlyMap<string, DocumentAnswer>) => {
    updateReview((r) => ({ answers: new Map([...r.answers, ...others, [document.key, { saved }]]) }));
    const next = nextPending(review.documents, document.key, new Set(others.keys()));
    // One document takes the place of the last, so going back leads to the list
    void navigate(next ? importDocumentPath(next.key) : IMPORT_PATH, { replace: true });
    scrollPageTo(0);
  };
  const onSave = (saved: ImportedDocument, contact?: Contact) => {
    const answer = { document: saved, contact };
    const shared = sharedAnswer(opened.document, answer, review.documents, stored.answers);
    if (shared.answers.size > 0) setAsking({ saved: answer, shared });
    else settle(answer, new Map());
  };
  const form = {
    ...opened.form,
    remaining: review.documents.filter((d) => d.status === "pending" && d.key !== document.key).length,
    onSave,
  };

  return (
    <>
      {kind === "sales" ? (
        <SalesForm kind="invoice" rectify={false} review={form as FormReview<SalesDocument>} />
      ) : kind === "purchases" ? (
        <PurchaseForm
          kind="invoice"
          creditNote={false}
          presetSupplierId={null}
          handoffId={null}
          review={form as FormReview<PurchaseInvoice>}
        />
      ) : (
        <ExpenseForm presetSupplierId={null} handoffId={null} review={form as FormReview<Expense>} />
      )}
      {asking && (
        <ShareDialog
          kind={kind}
          saved={asking.saved}
          shared={asking.shared}
          onClose={() => setAsking(null)}
          onAnswer={(all) => settle(asking.saved, all ? asking.shared.answers : new Map())}
        />
      )}
    </>
  );
}

/** Offers the answer to the other documents with the same doubts, naming what would change in them. */
function ShareDialog({
  kind,
  saved: { document, contact },
  shared: { answers, codes },
  onClose,
  onAnswer,
}: {
  kind: ReviewDocument["kind"];
  saved: SavedDocument;
  shared: SharedAnswer;
  onClose: () => void;
  onAnswer: (all: boolean) => void;
}) {
  const count = answers.size;
  const type = "incomeType" in document ? document.incomeType : document.expenseType;
  const groups: OptionGroup[] = kind === "sales" ? INCOME_TYPE_GROUPS : EXPENSE_TYPE_GROUPS;
  const account = groups.flatMap((g) => g.options).find((o) => o.value === type)?.label;
  const changes = [
    codes.includes("taxId") && [t("common.taxId"), contact?.taxId],
    (codes.includes("foreign") || codes.includes("operation")) && [
      t("importReview.share.operation"),
      operationLabel(kind, document),
    ],
    codes.includes("account") && [t("importReview.share.account"), account],
  ].filter((change) => change !== false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogTitle>
          {t("importReview.share.title", { documents: t(`importReview.documents.${kind}`, { count }) })}
        </DialogTitle>
        <DialogDescription>{t("importReview.share.text", { count })}</DialogDescription>
        <dl className="m-0 flex flex-col gap-2 rounded-xl bg-muted px-4 py-3">
          {changes.map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="m-0 font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onAnswer(false)}>
            {t("importReview.share.one")}
          </Button>
          <Button onClick={() => onAnswer(true)}>{t("importReview.share.all")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
