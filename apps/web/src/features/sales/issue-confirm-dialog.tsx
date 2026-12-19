import { useTranslation } from "react-i18next";
import type { Cents } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { Notice } from "@/components/page";
import { formatDate } from "@/lib/format";

export type IssueSummary = {
  number: string;
  issuedOn: string;
  total: Cents;
  client?: { name: string; taxId?: string | null };
};

/** Shown before issuing an invoice whose record goes to the AEAT: it can only be rectified afterwards. */
export function IssueConfirmDialog({
  summary,
  onConfirm,
  onOpenChange,
}: {
  summary: IssueSummary;
  onConfirm: () => void;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { client } = summary;
  const rows: [string, string][] = [
    [t("verifactu.confirm.client"), client?.name ?? "—"],
    [t("verifactu.confirm.taxId"), client?.taxId || "—"],
    [t("verifactu.confirm.date"), formatDate(summary.issuedOn)],
    [t("verifactu.confirm.total"), formatEUR(summary.total)],
  ];
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t("verifactu.confirm.title", { number: summary.number })}</DialogTitle>
        <DialogDescription asChild className="mt-0 text-foreground">
          <Notice tone="danger">{t("verifactu.confirm.description")}</Notice>
        </DialogDescription>
        <dl className="m-0 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 rounded-lg bg-muted p-4 text-sm">
          {rows.map(([label, value], i) => (
            <div key={label} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className={i === 3 ? "m-0 amount font-semibold" : "m-0 break-words"}>{value}</dd>
            </div>
          ))}
        </dl>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("verifactu.confirm.back")}</Button>
          </DialogClose>
          <Button
            onClick={() => {
              onOpenChange(false);
              onConfirm();
            }}
          >
            {t("verifactu.confirm.issue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
