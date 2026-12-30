import { jsPDF } from "jspdf";

export function declarationPdf(written: string) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  let y = 22;
  for (const [index, paragraph] of written.split("\n\n").entries()) {
    const heading = index === 0 || paragraph === "Anexo técnico";
    if (paragraph === "Anexo técnico") {
      pdf.addPage();
      y = 22;
    }
    pdf.setFont("helvetica", heading ? "bold" : "normal").setFontSize(heading ? 14 : 11);
    const lines: string[] = pdf.splitTextToSize(paragraph, 166);
    if (y + lines.length * 6 > 275) {
      pdf.addPage();
      y = 22;
    }
    for (const line of lines) {
      if (y > 275) {
        pdf.addPage();
        y = 22;
      }
      pdf.text(line, 22, y);
      y += heading ? 8 : 6;
    }
    y += 3;
  }
  return pdf;
}
