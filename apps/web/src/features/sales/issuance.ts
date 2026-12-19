import { useEffect, useState } from "react";
import { currentBackend } from "@/data/backend";

export async function checkIssuance() {
  const check = currentBackend().canIssue;
  return check ? check().catch(() => false) : true;
}

/** Prefetch while editing. The API repeats the check under the numbering lock. */
export function useIssuance() {
  const [allowed, set] = useState(!currentBackend().canIssue);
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
  return allowed;
}
