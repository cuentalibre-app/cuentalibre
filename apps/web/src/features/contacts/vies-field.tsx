import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { countryOf, normalizeTaxId, viesCheckApplies } from "@cuentalibre/core";
import type { Contact, ContactRole, ViesCheck } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { currentBackend } from "@/data/backend";
import { CheckField } from "@/features/sales/form-fields";
import { formatDate } from "@/lib/format";
import type { ContactDraft } from "./contact-draft";
import { canCheckVies, checkContactVies, checkVies, viesChanges } from "./vies";

/** Where a check stands: none running, running, or the last one got no answer. */
type CheckState = "idle" | "checking" | "unavailable" | "noServer";

/** "2026-12-10": the day of a check in this device's time zone. */
function dayOf(check: ViesCheck) {
  const at = new Date(check.checkedAt);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/** The answer of the last check, or why there is none. */
function ViesBadge({ state, check }: { state: CheckState; check: ViesCheck | undefined }) {
  const { t } = useTranslation();
  if (state === "checking")
    return (
      <Badge tone="neutral" role="status">
        <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        {t("vies.checking")}
      </Badge>
    );
  if (state === "unavailable") return <Badge tone="warning">{t("vies.unavailable")}</Badge>;
  if (state === "noServer") return <Badge tone="neutral">{t("vies.noServer")}</Badge>;
  if (!check) return null;
  const date = formatDate(dayOf(check));
  return check.valid ? (
    <Badge tone="success">{t("vies.valid", { date })}</Badge>
  ) : (
    <Badge tone="danger">{t("vies.invalid", { date })}</Badge>
  );
}

/**
 * "Inscrito en el VIES" on the contact form, checked against VIES once a VAT
 * number is typed: the answer ticks the box and fills the name and address
 * where empty. The box stays editable for when VIES doesn't answer.
 */
export function ViesField({
  role,
  draft,
  set,
}: {
  role: ContactRole;
  draft: ContactDraft;
  set: <K extends keyof ContactDraft>(key: K, value: ContactDraft[K]) => void;
}) {
  const { t } = useTranslation();
  const [state, setState] = useState<CheckState>("idle");
  // The answer arrives later: it goes into the draft as it is then
  const latest = useRef({ draft, set });
  latest.current = { draft, set };

  const checkable = canCheckVies(draft.taxId, draft.country);
  const check = draft.viesCheck && viesCheckApplies(draft.viesCheck, draft) ? draft.viesCheck : undefined;
  const number = `${draft.country}:${normalizeTaxId(draft.taxId)}`;
  // A number is checked by itself once; the button checks it again
  const tried = useRef<string | null>(check ? number : null);
  // Each check's turn, so only the latest one's answer counts, even for the same number
  const turn = useRef(0);

  const run = async () => {
    const { taxId, country } = latest.current.draft;
    const asked = `${country}:${normalizeTaxId(taxId)}`;
    tried.current = asked;
    const mine = ++turn.current;
    setState("checking");
    const result = await checkVies(taxId, country);
    // A later check took over: its answer is the one that counts
    if (turn.current !== mine) return;
    const { draft: now, set: setNow } = latest.current;
    // Typed on meanwhile: the new number gets its own check
    if (`${now.country}:${normalizeTaxId(now.taxId)}` !== asked) return setState("idle");
    if (result.status !== "checked") return setState(result.status);
    setState("idle");
    const changes = viesChanges(now, result.check);
    setNow("vies", changes.vies);
    setNow("viesCheck", changes.viesCheck);
    if (changes.name) setNow("name", changes.name);
    if (changes.address) setNow("address", changes.address);
  };

  useEffect(() => {
    if (!checkable || check || tried.current === number || !currentBackend().checkVies) return;
    setState("idle");
    const timer = setTimeout(() => void run(), 700);
    return () => clearTimeout(timer);
    // `run` reads the latest draft through a ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [number, checkable, check]);

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <CheckField
        label={t("vies.registered")}
        help={t("vies.registeredHelp", { who: t(`vies.who.${role}`) })}
        checked={draft.vies}
        onChange={(v) => set("vies", v)}
      />
      <ViesBadge state={state} check={check} />
      {checkable && state !== "checking" && (
        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => void run()}>
          {t("vies.check")}
        </Button>
      )}
    </div>
  );
}

/** A saved contact's standing in VIES on its sheet, with the button that checks it again. */
export function ViesStatus({ role, contact }: { role: ContactRole; contact: Contact }) {
  const { t } = useTranslation();
  const [state, setState] = useState<CheckState>("idle");
  const check = contact.viesCheck && viesCheckApplies(contact.viesCheck, contact) ? contact.viesCheck : undefined;
  const run = async () => {
    setState("checking");
    const result = await checkContactVies(role, contact);
    setState(result.status === "checked" ? "idle" : result.status);
  };
  return (
    <span className="flex flex-col items-start gap-1.5">
      <span>{contact.vies ? t("vies.registered") : t("vies.notRegistered")}</span>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <ViesBadge state={state} check={check} />
        {state !== "checking" && canCheckVies(contact.taxId, countryOf(contact)) && (
          <Button variant="link" size="sm" className="h-auto p-0" onClick={() => void run()}>
            {t("vies.check")}
          </Button>
        )}
      </span>
      {check?.consultationNumber && (
        <span className="text-sm text-muted-foreground">
          {t("vies.consultation")} <span className="tabular-nums">{check.consultationNumber}</span>
        </span>
      )}
    </span>
  );
}
