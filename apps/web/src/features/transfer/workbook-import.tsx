import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { SAMPLE_MAX_SHEETS, newId } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { DemoNotice } from "@/components/demo-notice";
import { Notice } from "@/components/page";
import { sessionState } from "@/features/auth/session";
import { useClosedQuarters, useLockedQuarter } from "@/features/closing/closing-store";
import { useContacts } from "@/features/contacts/contacts-store";
import { useExpenses } from "@/features/purchases/expenses-store";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { IssuerDialog } from "@/features/sales/issuer-dialog";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { missingIssuerData } from "@/features/settings/settings-model";
import { settingsStore } from "@/features/settings/settings-store";
import { commitItems } from "./import-model";
import {
  REVIEW_KINDS,
  checkQuarters,
  leaveDecision,
  quartersToFile,
  reviewDocuments,
  type Decision,
  type ReviewDocument,
  type Settled,
} from "./import-review";
import {
  closeImport,
  pickImport,
  restoreImport,
  trackSaves,
  updateReview,
  useImportSession,
  type StoredReview,
} from "./import-session";
import { DecisionDialog } from "./review-decision-dialog";
import { DecisionList, DocumentList, FiledQuarters, ImportBar, QuarterChecks, SheetsRead } from "./review-parts";
import { DropZone } from "./transfer-parts";

/** Importing the spreadsheet of another app, whatever it holds: pick it, review it, import it. */
export function WorkbookImport() {
  const { t } = useTranslation();
  const { status, file, error, review } = useImportSession();
  const demo = sessionState() === "demo";
  useEffect(() => void restoreImport(), []);

  // A moment, before knowing whether a review was left halfway
  if (status === "restoring") return null;
  if (review) return <WorkbookReview stored={review} />;
  return (
    <section className="flex animate-rise-in flex-col gap-4 surface p-5">
      {demo && <DemoNotice>{t("importReview.demo")}</DemoNotice>}
      {status === "reading" ? (
        <p role="status" className="m-0 flex min-h-28 items-center justify-center gap-2.5 font-medium">
          <Loader2 className="size-5 animate-spin text-primary" strokeWidth={1.8} aria-hidden="true" />
          {t("importReview.reading")}
        </p>
      ) : (
        <DropZone
          file={file}
          onPick={(picked) => void pickImport(picked)}
          prompt={t("importReview.drop.prompt")}
          pickLabel={t("importReview.drop.pick")}
        />
      )}
      {error && (
        <Notice tone="danger" role="alert">
          {error}
        </Notice>
      )}
    </section>
  );
}

function WorkbookReview({ stored }: { stored: StoredReview }) {
  const { workbook, settled, unchecked, sent } = stored;
  const { saving } = useImportSession();
  const { t } = useTranslation();
  const isLocked = useLockedQuarter();
  const closed = useClosedQuarters();
  const sales = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const clients = useContacts("client");
  const suppliers = useContacts("supplier");
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [visible, setVisible] = useState<ReviewDocument[] | null>(null);
  const [asksIssuer, setAsksIssuer] = useState<ReviewDocument[] | null>(null);

  const context = useMemo(() => {
    const stored = new Set([...sales, ...purchases, ...expenses].map((d) => d.id));
    return { isLocked, saving, imported: new Map([...sent].filter(([, id]) => stored.has(id))) };
  }, [isLocked, saving, sent, sales, purchases, expenses]);
  // Contacts are read from their stores: a new one may own a tax ID of the file
  const review = useMemo(
    () => reviewDocuments(workbook.files, settled, context),
    [workbook, settled, context, clients, suppliers],
  );
  const { documents, decisions } = review;
  const checked = (list: ReviewDocument[]) => list.filter((d) => d.status === "ready" && !unchecked.has(d.key));
  const ready = checked(documents);
  const finished =
    documents.length > 0 &&
    ready.length === 0 &&
    decisions.length === 0 &&
    saving.size === 0 &&
    documents.some((d) => d.status === "imported" || d.status === "owned");

  const send = (list: ReviewDocument[]) => {
    updateReview((r) => ({ sent: new Map([...r.sent, ...list.map((d) => [d.key, d.item.id] as const)]) }));
    for (const kind of REVIEW_KINDS) {
      const own = list.filter((d) => d.kind === kind);
      const saves = commitItems(
        review.previews[kind],
        own.map((d) => d.item),
      );
      trackSaves(saves.map((saved, i) => ({ key: own[i]!.key, saved })));
    }
  };
  const importDocuments = (list: ReviewDocument[]) => {
    // Every invoice names its issuer, and the server refuses them without one
    if (list.some((d) => d.kind === "sales") && missingIssuerData(settingsStore.get().profile)) setAsksIssuer(list);
    else send(list);
  };

  const settle = (decision: Settled) => updateReview((r) => ({ settled: [...r.settled, decision] }));
  const canUndo = ({ documents: keys }: Settled) =>
    !documents.some((d) => keys.includes(d.key) && (d.status === "imported" || d.status === "saving"));

  const sheets = <SheetsRead sheets={workbook.sheets} structure={workbook.structure} />;
  const unread = workbook.sheets.slice(SAMPLE_MAX_SHEETS);
  const unreadNotice = unread.length > 0 && (
    <Notice tone="warning">
      {t("importReview.sheets.tooMany", { max: SAMPLE_MAX_SHEETS, names: unread.map((s) => s.name).join(", ") })}
    </Notice>
  );
  if (documents.length === 0)
    return (
      <>
        <Notice tone="warning">{t("importReview.nothing")}</Notice>
        {unreadNotice}
        {sheets}
        <DropAnother name={workbook.name} />
      </>
    );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("importReview.title")}</h2>
        {saving.size === 0 && <DropAnother name={workbook.name} />}
      </div>
      {unreadNotice}
      {finished && (
        <>
          <QuarterChecks checks={checkQuarters(documents, { sales, purchases, expenses })} />
          <FiledQuarters quarters={quartersToFile(documents, new Set(closed.map((c) => c.period)), new Date())} />
        </>
      )}
      {(decisions.length > 0 || settled.length > 0) && (
        <DecisionList
          decisions={decisions}
          settled={settled}
          canUndo={canUndo}
          onFix={setDeciding}
          onLeave={(decision) => settle(leaveDecision(decision, newId()))}
          onUndo={(id) => updateReview((r) => ({ settled: r.settled.filter((s) => s.id !== id) }))}
        />
      )}
      <DocumentList
        documents={documents}
        unchecked={unchecked}
        onCheck={(keys, check) =>
          updateReview((r) => {
            const after = new Set(r.unchecked);
            for (const key of keys)
              if (check) after.delete(key);
              else after.add(key);
            return { unchecked: after };
          })
        }
        onFilter={setVisible}
      />
      {sheets}
      {!finished && (
        <ImportBar
          ready={ready.length}
          // The filter's documents as they are now
          visible={visible && checked(documents.filter((d) => visible.some((v) => v.key === d.key))).length}
          waiting={documents.filter((d) => d.status === "pending").length}
          saving={saving.size}
          sent={sent.size}
          onImport={() => importDocuments(ready)}
          onImportVisible={() => importDocuments(ready.filter((d) => visible!.some((v) => v.key === d.key)))}
        />
      )}
      {deciding && (
        <DecisionDialog
          decision={deciding}
          // What would still be wrong with the answers given
          remaining={(answer) => reviewDocuments(workbook.files, [...settled, answer], context).documents}
          onSettle={(answer) => {
            settle(answer);
            setDeciding(null);
          }}
          onClose={() => setDeciding(null)}
        />
      )}
      <IssuerDialog
        open={asksIssuer !== null}
        issues={false}
        onOpenChange={(open) => !open && setAsksIssuer(null)}
        onSaved={() => asksIssuer && send(asksIssuer)}
      />
    </>
  );
}

function DropAnother({ name }: { name: string }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-3 text-sm">
      <span className="min-w-0 truncate text-muted-foreground">{name}</span>
      <Button variant="link" className="shrink-0" onClick={closeImport}>
        {t("importReview.otherFile")}
      </Button>
    </span>
  );
}
