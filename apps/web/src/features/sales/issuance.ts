import { useEffect, useState } from "react";
import { currentBackend } from "@/data/backend";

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
