import { useEffect, useState } from "react";
import type { Contact, SalesDocument } from "@cuentalibre/contracts";
import { prepareVerifactuInvoice, verifactuToday } from "@cuentalibre/core";
import { t } from "@/i18n";
import { currentBackend } from "@/data/backend";
import { settingsStore } from "@/features/settings/settings-store";
import { documentTotals } from "./sales-model";

/** Whether a new invoice can be issued, and whether its record goes to the AEAT. */
export type Issuance = { allowed: boolean; verifactu: boolean };

export async function checkIssuance(): Promise<Issuance> {
  const check = currentBackend().canIssue;
  return check ? check().catch(() => ({ allowed: false, verifactu: false })) : { allowed: true, verifactu: false };
}

/** Prefetch while editing. The API repeats the check under the numbering lock. */
export function useIssuance() {
  const [issuance, set] = useState<Issuance>({ allowed: !currentBackend().canIssue, verifactu: false });
  useEffect(() => {
    let alive = true;
    function refresh() {
      void checkIssuance().then((ok) => {
        if (alive) set(ok);
      });
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return issuance;
}

/**
 * Whether the API would refuse to correct or void a record because VERI*FACTU is off. False until
 * it answers. Checked again on focus: the user may activate it in another tab.
 */
export function useVerifactuOff() {
  const [off, set] = useState(false);
  useEffect(() => {
    let alive = true;
    function refresh() {
      currentBackend()
        .canIssue?.()
        .then(({ verifactu }) => {
          if (alive) set(!verifactu);
        })
        .catch(() => undefined);
    }
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return off;
}

type Registrable = Omit<Parameters<typeof prepareVerifactuInvoice>[0], "lines"> & Pick<SalesDocument, "lines">;

/** Why the AEAT record of an invoice can't be made, as the API checks before numbering it. */
export function registrationProblem(invoice: Registrable, client: Contact, original?: SalesDocument) {
  const { profile, tax } = settingsStore.get();
  const { problem } = prepareVerifactuInvoice(
    invoice,
    { businessProfile: profile, taxSetup: tax },
    client,
    verifactuToday(new Date()),
    original && {
      number: original.number!,
      issuedOn: original.issuedOn,
      lineCount: original.lines.length,
      ...documentTotals(original),
    },
  );
  return problem && t("verifactu.problem.message", { reason: t(`verifactu.problem.${problem}`) });
}
