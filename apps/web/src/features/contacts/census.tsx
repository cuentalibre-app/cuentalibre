import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CensusPair, CensusResult } from "@cuentalibre/contracts";
import { checkSpanishTaxId, filerTaxId, SPAIN, validVerifactuName } from "@cuentalibre/core";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { currentBackend } from "@/data/backend";

export function CensusCheck({ contact }: { contact: CensusPair & { country?: string } }) {
  const census = currentBackend().census;
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    let active = true;
    census
      ?.available()
      .then((ok) => {
        if (active) setAvailable(ok);
      })
      .catch(() => setAvailable(false));
    return () => {
      active = false;
    };
  }, [census]);
  const name = contact.name.trim();
  const taxId = filerTaxId(contact.taxId);
  if (
    !available ||
    (contact.country && contact.country !== SPAIN) ||
    !validVerifactuName(name) ||
    !checkSpanishTaxId(taxId).valid
  )
    return null;
  return <CheckPair key={JSON.stringify([taxId, name])} name={name} taxId={taxId} />;
}

function CheckPair(pair: CensusPair) {
  const { t } = useTranslation();
  const [result, setResult] = useState<CensusResult | "checking" | "unavailable">();
  async function check() {
    setResult("checking");
    try {
      const [answer] = await currentBackend().census!.check([pair]);
      setResult(answer);
    } catch {
      setResult("unavailable");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant="secondary" type="button" disabled={result === "checking"} onClick={check}>
        {t("verifactu.census.check")}
      </Button>
      {result && (
        <Badge tone={result === "identified" ? "success" : result === "checking" ? "neutral" : "warning"}>
          {t(`verifactu.census.${result}`)}
        </Badge>
      )}
    </div>
  );
}
