import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router";
import { Loader2 } from "lucide-react";
import type { Attachment, PurchaseExtraction } from "@cuentalibre/contracts";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { focusField } from "@cuentalibre/ui/components/error-summary";
import { Tooltip, TooltipContent, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { DemoNotice } from "@/components/demo-notice";
import { Notice } from "@/components/page";
import { currentBackend } from "@/data/backend";
import { canRetryReading, readAttachment, readingError } from "@/data/extraction";
import { signInMethods } from "@/features/auth/auth-api";
import { sessionState } from "@/features/auth/session";
import { AiIcon } from "./ai-icon";
import { BULK_PATHS } from "./bulk-reading";
import type { BulkKind, BulkProblem } from "./bulk-reading-model";

/*
 * Reading a received invoice or receipt with AI in the purchase forms: the
 * reading's state, the notice that reports it, and the hand-off of a file
 * between pages (from a list's button, or to the form that suits it better).
 */

/**
 * Whether this server reads documents with AI. False until it says so. The demo
 * offers it as the app does, and says it needs an account when a file is picked.
 */
export function useCanReadDocuments(): boolean {
  const demo = sessionState() === "demo";
  const [can, setCan] = useState(demo);
  useEffect(() => {
    if (demo || !currentBackend().extractPurchase) return;
    let live = true;
    void signInMethods().then((methods) => live && setCan(methods.ai));
    return () => {
      live = false;
    };
  }, [demo]);
  return can;
}

export type ReadingState =
  | { status: "idle" }
  | { status: "reading"; attachment: Attachment }
  | { status: "failed"; attachment: Attachment; message: string; retry: boolean }
  | { status: "done"; attachment: Attachment; extraction: PurchaseExtraction };

/**
 * Reads attachments and hands each result to `apply`. A reading started later
 * wins over an earlier one still on its way, and none lands after the form is gone.
 * An attachment already read on this page isn't sent again.
 */
export function useReading(apply: (extraction: PurchaseExtraction, attachment: Attachment) => void) {
  const available = useCanReadDocuments();
  const [state, setState] = useState<ReadingState>({ status: "idle" });
  const latest = useRef(0);
  const mounted = useRef(false);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const results = useRef(new Map<string, PurchaseExtraction>());
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const done = useCallback((attachment: Attachment, extraction: PurchaseExtraction) => {
    results.current.set(attachment.id, extraction);
    setState({ status: "done", attachment, extraction });
    applyRef.current(extraction, attachment);
  }, []);

  const read = useCallback(
    async (attachment: Attachment) => {
      const token = ++latest.current;
      const known = results.current.get(attachment.id);
      if (known) return done(attachment, known);
      setState({ status: "reading", attachment });
      try {
        const extraction = await readAttachment(attachment);
        if (token === latest.current && mounted.current) done(attachment, extraction);
      } catch (error) {
        if (token === latest.current && mounted.current)
          setState({ status: "failed", attachment, message: readingError(error), retry: canRetryReading(error) });
      }
    },
    [done],
  );

  return { available, state, read, done };
}

/** How the last reading went, above the form. `children` sums up a finished one. */
export function ReadingNotice({
  state,
  onRetry,
  tone,
  children,
}: {
  state: ReadingState;
  onRetry: () => void;
  tone: "success" | "warning";
  children: ReactNode;
}) {
  const { t } = useTranslation();
  if (state.status === "reading")
    return (
      <Notice role="status" tone="muted" icon={Loader2} className="[&>svg]:animate-spin">
        {t("purchases.reading.readingNotice.message", { name: state.attachment.name })}
      </Notice>
    );
  if (state.status === "failed" && sessionState() === "demo")
    return <DemoNotice>{t("purchases.reading.readingNotice.documents")}</DemoNotice>;
  if (state.status === "failed")
    return (
      <Notice role="alert" tone="danger">
        {state.message}
        {state.retry && (
          <>
            {" "}
            <Button variant="link" onClick={onRetry}>
              {t("purchases.reading.readingNotice.back")}
            </Button>
          </>
        )}
      </Notice>
    );
  if (state.status === "done")
    return (
      <Notice role="status" tone={tone}>
        {children}
      </Notice>
    );
  return null;
}

/**
 * What a reading left to check: the fields it marked, each a link to its field, or a plain reminder to check what
 * was read when it marked none.
 */
export function ReadSummary({ name, fields }: { name: string; fields: { field: string; label: string }[] }) {
  const { t } = useTranslation();
  if (fields.length === 0) return <>{t("purchases.reading.readSummary.detailsRecord", { name })}</>;
  return (
    <>
      {t("purchases.reading.readSummary.detailsFields", { name })}
      <ul className="m-0 mt-1 list-disc pl-5">
        {fields.map(({ field, label }) => (
          <li key={field}>
            <Button variant="link" onClick={() => focusField(field)}>
              {label}
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}

interface Handoff {
  attachment: Attachment;
  /** Already read: the form takes the result instead of reading again. */
  extraction?: PurchaseExtraction;
  /** Opened from the import page to fix this: the form says what and leads to the field. */
  problem?: BulkProblem;
}

/** The last file handed to a form, by the attachment's ID in the `leer` parameter. */
let handoff: Handoff | null = null;

/** Opens a form with this file, read or to be read. */
export function handOff(next: Handoff) {
  handoff = next;
}

/** The file handed to the form with this ID, if it is still the last one. */
export const handedOff = (id: string | null) => (id && handoff?.attachment.id === id ? handoff : null);

/**
 * Takes the file handed to a new form once: attaches it and reads it, or applies
 * the reading it came with. Run from an effect, so the attachment isn't discarded
 * by the development build's extra unmount.
 */
export function useHandoff(
  id: string | null,
  attach: (attachment: Attachment) => void,
  reading: ReturnType<typeof useReading>,
) {
  const taken = useRef(false);
  useEffect(() => {
    const given = handedOff(id);
    if (taken.current || !given) return;
    taken.current = true;
    attach(given.attachment);
    if (given.extraction) reading.done(given.attachment, given.extraction);
    else void reading.read(given.attachment);
    // Only on arrival
  }, []);
}

/**
 * A list's button that opens the import page, where PDFs or photos are dropped or
 * picked to be read with AI. Disabled, with the reason, where the server can't read
 * documents.
 */
export function ImportWithAiButton({ kind }: { kind: BulkKind }) {
  const { t } = useTranslation();
  const available = useCanReadDocuments();
  const label = t("bulkReading.button");
  const className = "max-lg:size-10 max-lg:px-0";
  const content = (
    <>
      <AiIcon />
      <span className="max-lg:sr-only">{label}</span>
    </>
  );
  if (!available)
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {/* aria-disabled keeps the tooltip reachable, unlike disabled */}
          <Button variant="secondary" aria-disabled className={cn(className, "cursor-not-allowed opacity-50")}>
            {content}
          </Button>
        </TooltipTrigger>
        <TooltipContent className="max-w-64">
          {currentBackend().extractPurchase ? t("bulkReading.buttonUnavailable") : t("bulkReading.buttonNeedsAccount")}
        </TooltipContent>
      </Tooltip>
    );
  return (
    <Link to={BULK_PATHS[kind]} className={cn(buttonVariants({ variant: "secondary" }), className)}>
      {content}
    </Link>
  );
}

/**
 * Sends a file already read to the other purchase form. It was stored to be read, so
 * the new form opens the stored copy: this form's own one goes when it is left.
 */
export function useSendToForm() {
  const navigate = useNavigate();
  return (formPath: string, attachment: Attachment, extraction: PurchaseExtraction) => {
    const stored = { ...attachment, url: undefined };
    handOff({ attachment: stored, extraction });
    navigate(`${formPath}?leer=${stored.id}`);
  };
}
