import type { NoteTemplate } from "@cuentalibre/contracts";

/** Sample note templates until there is a backend. Payment methods live in the settings; products, in the catalog. */

export const initialNoteTemplates: NoteTemplate[] = [
  {
    id: "n1",
    title: "Pago por transferencia",
    text: "Forma de pago: transferencia bancaria a ES12 3456 7890 1234 5678 9012.",
  },
  {
    id: "n2",
    title: "Operación intracomunitaria",
    text: "Operación exenta de IVA por aplicación del art. 25 de la Ley 37/1992 (inversión del sujeto pasivo).",
  },
  {
    id: "n3",
    title: "Intereses de demora",
    text: "El retraso en el pago respecto al vencimiento indicado devengará automáticamente los intereses de demora y la indemnización por costes de cobro previstos en la Ley 3/2004 de lucha contra la morosidad.",
  },
  {
    id: "n4",
    title: "Propiedad intelectual",
    text: "Los derechos de uso y explotación sobre los trabajos facturados no se entenderán cedidos al cliente hasta el abono íntegro de la presente factura.",
  },
];
