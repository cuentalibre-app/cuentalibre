import { useTranslation } from "react-i18next";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useBlocker, useLocation, type LinkProps } from "react-router";
import { Check } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { BackLink, HelpTip, PageHeader } from "@/components/page";
import { sameValue } from "@/lib/same-value";
import { SETTINGS_PATH } from "./settings-model";

/* Building blocks shared by the settings pages. */

/** The page a settings page was opened from: its back button returns there. */
interface Origin {
  path: string;
  /** Where the back button goes, as in "Volver a Bancos". */
  label: string;
}

/** A link into a settings page from elsewhere in the app. That page's back button comes back here. */
export function SettingsLink({ from, ...props }: LinkProps & { from: string }) {
  const { pathname, search } = useLocation();
  const origin: Origin = { path: pathname + search, label: from };
  return <Link {...props} state={{ from: origin }} />;
}

export function SettingsHeader({
  title,
  description,
  back = SETTINGS_PATH,
  children,
}: {
  title: string;
  description?: string;
  back?: string;
  /** Actions at the end of the header, such as the save button. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const origin = (useLocation().state as { from?: Origin } | null)?.from;
  return (
    <PageHeader
      title={title}
      inline={
        description && (
          <TooltipProvider delayDuration={300}>
            <HelpTip side="bottom">{description}</HelpTip>
          </TooltipProvider>
        )
      }
      back={
        <BackLink
          to={origin?.path ?? back}
          label={t("settings.settingsParts.settingsHeader.back", { value: origin?.label ?? t("settings.backLabel") })}
          // Wide screens list the settings in a menu beside the page; a link from elsewhere still leads back there
          className={cn(!origin && back === SETTINGS_PATH && "min-[90rem]:hidden")}
        />
      }
      actions={children}
    />
  );
}

/**
 * A copy of saved settings to edit, applied on save. `dirty` compares by value so undoing a
 * change disables the button again.
 */
export function useDraft<T>(saved: T) {
  const [draft, setDraft] = useState<T>(saved);
  const [justSaved, setJustSaved] = useState(false);
  const set = <K extends keyof T>(key: K, value: T[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setJustSaved(false);
  };
  return {
    draft,
    setDraft,
    set,
    dirty: !sameValue(draft, saved),
    justSaved,
    markSaved: () => setJustSaved(true),
  };
}

interface SaveProps {
  dirty: boolean;
  justSaved: boolean;
  onSave: () => void;
}

/**
 * The page's one save action, where the forms put theirs: in the header on desktop, full width at
 * the end of the page on phones. Render it in the header and again with `bottom` where the
 * saved fields end.
 */
export function SaveButton({ dirty, justSaved, onSave, bottom }: SaveProps & { bottom?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className={cn("items-center gap-x-3 gap-y-2", bottom ? "flex flex-wrap lg:hidden" : "hidden lg:flex")}>
      {justSaved && !dirty && (
        <span role="status" className="flex items-center gap-1.5 text-sm text-success">
          <Check className="size-4" aria-hidden="true" />
          {t("settings.settingsParts.saveButton.message")}
        </span>
      )}
      <Button onClick={onSave} disabled={!dirty} className={cn(bottom && "flex-1")}>
        {t("common.saveChanges")}
      </Button>
    </div>
  );
}

/** Asks before leaving the page, or closing the tab, while there are unsaved changes. */
export function UnsavedChangesGuard({ dirty }: { dirty: boolean }) {
  const { t } = useTranslation();
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname,
  );
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return (
    <ConfirmDialog
      open={blocker.state === "blocked"}
      onOpenChange={(open) => !open && blocker.state === "blocked" && blocker.reset()}
      title={t("settings.settingsParts.unsavedChangesGuard.withoutSave")}
      confirmLabel={t("settings.settingsParts.unsavedChangesGuard.withoutSave2")}
      danger
      onConfirm={() => blocker.proceed?.()}
    >
      <p className="m-0">{t("settings.settingsParts.unsavedChangesGuard.withoutSave3")}</p>
    </ConfirmDialog>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  danger,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription asChild>
          <div className="flex flex-col gap-2">{children}</div>
        </DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button
            variant={danger ? "destructive" : "primary"}
            onClick={() => {
              onConfirm();
              onOpenChange(false);
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
