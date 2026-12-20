import { jsPDF } from "jspdf";
import { t } from "@/i18n";
import type { SalesDocument, LateClaim } from "@cuentalibre/contracts";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { cents } from "@cuentalibre/core";
import { formatDate } from "@/lib/format";
import { businessName } from "@/features/settings/settings-model";
import { settingsStore } from "@/features/settings/settings-store";
import { clientOf } from "./sales-model";

export function downloadClaim(doc: SalesDocument, r: LateClaim["revisions"][number]) {
  const pdf = new jsPDF();
  const { profile } = settingsStore.get();
  const client = clientOf(doc);
  let y = 24;
  const line = (label: string, size = 11) => {
    pdf.setFontSize(size);
    for (const part of pdf.splitTextToSize(label.replace(/\s/g, " "), 170)) {
      if (y > 274) {
        pdf.addPage();
        y = 24;
      }
      pdf.text(part, 20, y);
      y += size * 0.65;
    }
  };
  line(t("claim.pdfTitle"), 19);
  line(businessName(profile) + " · " + profile.taxId);
  line(t("claim.recipient") + " " + client.name + " · " + client.taxId);
  line(t("claim.invoice") + " " + doc.number + " · " + formatDate(doc.issuedOn));
  line(t("claim.deadline") + " " + formatDate(doc.dueOn!));
  y += 5;
  line(t("sales.lateInterest.asOf", { date: formatDate(r.asOf) }), 14);
  line(t("sales.lateInterest.principal") + " " + formatEUR(r.balance));
  for (const s of r.segments)
    line(
      formatDate(s.start) +
        " - " +
        formatDate(s.end) +
        "   " +
        formatEUR(s.principal) +
        " x " +
        (s.bps / 100).toLocaleString("es-ES") +
        " % x " +
        s.days +
        "/" +
        s.yearDays +
        " = " +
        formatEUR(s.interest),
      10,
    );
  line(t("claim.interest") + " " + formatEUR(r.interest));
  line(t("sales.lateInterest.recovery") + " " + formatEUR(r.recovery));
  line(t("claim.assessed") + " " + formatEUR(cents(r.interest + r.recovery)), 14);
  line(t("claim.pdfNote"), 10);
  pdf.save("demora-" + doc.number + "-" + r.asOf + ".pdf");
}
