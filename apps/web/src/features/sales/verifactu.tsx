import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Ban, CircleCheck, CircleX, Clock3, ExternalLink, LifeBuoy, RefreshCw, TriangleAlert } from "lucide-react";
import { normalizeTaxId, validVerifactuName, verifactuRecipientTaxId } from "@cuentalibre/core";
import type { SalesDocument, VerifactuState } from "@cuentalibre/contracts";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { cn } from "@cuentalibre/ui/lib/cn";
import { APP_VERSION } from "@/lib/app-version";
import { SUPPORT_EMAIL, supportLink } from "@/lib/support";
import { sessionState } from "@/features/auth/session";
import { editContactPath } from "@/features/contacts/contacts-model";
import { useSettings } from "@/features/settings/settings-store";
import { VerifactuLogo } from "@/features/settings/verifactu-logo";
import { useVerifactuOff } from "./issuance";
import { KINDS } from "./sales-model";
import { salesStore } from "./sales-store";
import { Field } from "./form-fields";

// The QR library loads with the invoice detail, not with the app
const VerifactuQrCode = lazy(() => import("./verifactu-qr-code"));

const styles = {
  pending: [Clock3, "text-muted-foreground"],
  accepted: [CircleCheck, "text-success"],
  warnings: [TriangleAlert, "text-warning"],
  rejected: [CircleX, "text-destructive"],
  voided: [Ban, "text-muted-foreground"],
} as const;

export function RecordStatus({ record, compact = false }: { record: VerifactuState; compact?: boolean }) {
  const { t } = useTranslation();
  const stopped = record.pause === "authorization" || record.pause === "fault";
  const [Icon, color] = styles[stopped ? "warnings" : record.status];
  const label = compact && record.status === "warnings" ? "warningsShort" : record.status;
  return (
    <span
      className={cn("flex items-center gap-1 font-medium whitespace-nowrap", compact ? "text-xs" : "text-sm", color)}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {compact && <span>{t("verifactu.aeat")}</span>}
      {stopped ? t("verifactu.paused") : t(`verifactu.status.${label}`)}
    </span>
  );
}

export function RecordDetail({ doc }: { doc: SalesDocument }) {
  const { t } = useTranslation();
  const record = doc.verifactu;
  if (!record) return null;
  const { code, description, correction, pause, revision, csv } = record;
  const failed = record.status === "warnings" || record.status === "rejected" ? record.status : undefined;
  const voided = doc.status === "voided";
  const message = pause
    ? t(`verifactu.pause.${pause}`, { email: SUPPORT_EMAIL })
    : correction?.target === "resend"
      ? t(`verifactu.fix.resend.${failed ?? "warnings"}`)
      : correction && correction.target !== "void"
        ? t(`verifactu.fix.${correction.target === "recipient" && correction.other ? "foreign" : correction.target}`)
        : failed
          ? t(`verifactu.review.${voided ? "voided" : correction ? "duplicate" : failed}`, {
              email: SUPPORT_EMAIL,
            })
          : record.status === "pending"
            ? t(voided ? "verifactu.void.sending" : "verifactu.sending")
            : record.status === "voided"
              ? t("verifactu.void.done")
              : null;
  const needsSupport = pause === "fault" || (!pause && failed && !correction);
  return (
    <section className="flex min-w-0 gap-4 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="m-0">
          <VerifactuLogo label={t("verifactu.title")} className="h-6" />
        </h3>
        <RecordStatus record={record} />
        {message && <p className="m-0">{message}</p>}
        {record.status !== "voided" && (description || code) && (
          <p className="m-0 break-words text-muted-foreground">
            {t("verifactu.aeat")} {code} {description}
          </p>
        )}
        {correction && <Remedy key={revision} doc={doc} correction={correction} />}
        {needsSupport && (
          <a
            className={cn(buttonVariants({ variant: "primary", size: "sm" }), "self-start")}
            href={supportLink(["VERI*FACTU", code].filter(Boolean).join(" "), [
              t("verifactu.support.invoice", { number: doc.number }),
              ...(code ? [`${t("verifactu.aeat")} ${code} ${description ?? ""}`.trim()] : []),
              ...(csv ? [t("verifactu.support.csv", { csv })] : []),
              ...(APP_VERSION ? [t("help.version", { version: APP_VERSION })] : []),
            ])}
          >
            <LifeBuoy aria-hidden />
            {t("verifactu.support.contact")}
          </a>
        )}
        {/* The AEAT would answer for the other invoice with this number, and knows none of the demo's */}
        {!voided && sessionState() !== "demo" && (
          <a
            className={cn(buttonVariants({ variant: "link", size: "sm" }), "mt-auto inline-flex self-start px-0")}
            href={record.qrUrl}
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink aria-hidden />
            {t("verifactu.qr.check")}
          </a>
        )}
      </div>
      {!voided && (
        <Suspense fallback={<div className="size-24 shrink-0" />}>
          <VerifactuQrCode url={record.qrUrl} label={t("verifactu.qr.label")} />
        </Suspense>
      )}
    </section>
  );
}

/** What the user can do about the AEAT's error. All of it sends a record, so VERI*FACTU has to be on. */
function Remedy({ doc, correction }: { doc: SalesDocument; correction: NonNullable<VerifactuState["correction"]> }) {
  const { t } = useTranslation();
  const off = useVerifactuOff();
  return (
    <>
      {correction.target === "resend" ? (
        <Button
          type="button"
          className="self-start"
          size="sm"
          disabled={off}
          onClick={() => salesStore.correct(doc, { resend: true })}
        >
          <RefreshCw aria-hidden />
          {t("verifactu.resend")}
        </Button>
      ) : correction.target === "void" ? (
        <VoidInvoice doc={doc} off={off} />
      ) : (
        <Correction doc={doc} target={correction} off={off} />
      )}
      {off && <p className="m-0 text-muted-foreground">{t("verifactu.activateFirst")}</p>}
    </>
  );
}

/**
 * The AEAT holds another invoice with this number and date. Either it is the same sale, issued
 * with another program, or this one has to be issued again with a number of its own.
 */
function VoidInvoice({ doc, off }: { doc: SalesDocument; off: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [asking, setAsking] = useState<"sameSale" | "otherSale" | null>(null);
  const [busy, setBusy] = useState(false);
  const collected = !!doc.payments?.length || !!doc.lateClaim?.entries.length;
  const confirm = async () => {
    setBusy(true);
    const voided = await salesStore.voidInvoice(doc);
    setBusy(false);
    setAsking(null);
    if (voided && asking === "otherSale") navigate(`${KINDS.invoice.newPath}?desde=${doc.id}`);
  };
  return (
    <>
      <p className="m-0 font-medium">{t("verifactu.void.question")}</p>
      {collected && <p className="m-0 text-muted-foreground">{t("verifactu.void.collected")}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={collected || off} onClick={() => setAsking("otherSale")}>
          {t("verifactu.void.reissue")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={collected || off}
          onClick={() => setAsking("sameSale")}
        >
          {t("verifactu.void.void")}
        </Button>
      </div>
      {asking && (
        <Dialog open onOpenChange={(open) => !open && !busy && setAsking(null)}>
          <DialogContent className="max-w-md">
            <DialogTitle>{t("verifactu.void.title", { number: doc.number })}</DialogTitle>
            <DialogDescription>{t(`verifactu.void.${asking}`)}</DialogDescription>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="secondary" disabled={busy}>
                  {t("common.cancel")}
                </Button>
              </DialogClose>
              <Button variant="destructive" disabled={busy} onClick={() => void confirm()}>
                {t("verifactu.void.confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

type Identity = Exclude<NonNullable<VerifactuState["correction"]>, { target: "resend" | "void" }>;

function Correction({ doc, target, off }: { doc: SalesDocument; target: Identity; off: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(target.name);
  const [taxId, setTaxId] = useState(target.target === "recipient" ? target.taxId : "");
  const { profile } = useSettings();
  // The API refuses an invoice addressed to the issuer itself
  const ownTaxId = target.target === "recipient" && !!taxId && normalizeTaxId(taxId) === normalizeTaxId(profile.taxId);
  const other = target.target === "recipient" ? target.other : undefined;
  const recipientId = verifactuRecipientTaxId(taxId, other);
  const invalid = !validVerifactuName(name.trim()) || (target.target === "recipient" && (!recipientId || ownTaxId));
  const unchanged = name.trim() === target.name && (target.target === "issuer" || recipientId === target.taxId);
  if (!open)
    return (
      <Button type="button" className="self-start" size="sm" disabled={off} onClick={() => setOpen(true)}>
        {t("verifactu.correct")}
      </Button>
    );
  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-3">
      <p className="m-0">{t(`verifactu.explain.${target.target}`)}</p>
      {target.target === "recipient" && (
        // In a new tab, to keep what is already typed here
        <Link
          to={editContactPath("client", doc.clientId)}
          target="_blank"
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "self-start")}
        >
          <ExternalLink aria-hidden />
          {t("verifactu.editClient")}
        </Link>
      )}
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field label={t(`verifactu.name.${target.target}`)}>
          {(p) => <Input {...p} maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        {target.target === "recipient" && (
          <Field
            label={t(other ? "verifactu.foreignId" : "common.taxId")}
            error={ownTaxId ? t("verifactu.ownTaxId") : undefined}
          >
            {(p) => (
              <Input
                {...p}
                value={taxId}
                maxLength={other ? 20 : 9}
                onChange={(e) => setTaxId(e.target.value.toUpperCase())}
              />
            )}
          </Field>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          disabled={invalid || unchanged || off}
          onClick={() =>
            salesStore.correct(
              doc,
              target.target === "issuer"
                ? { issuerName: name.trim() }
                : { recipient: { name: name.trim(), taxId: recipientId ?? taxId } },
            )
          }
        >
          {t("verifactu.submit")}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={() => setOpen(false)}>
          {t("common.cancel")}
        </Button>
      </div>
    </div>
  );
}
