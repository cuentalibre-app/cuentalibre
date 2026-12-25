import { WITHHOLDING_RATES, addDays, cents, invoiceTotals } from "@cuentalibre/core";
import type { SalesDocument, SalesKind, SalesLine, SalesStatus } from "@cuentalibre/contracts";
import { registered } from "./verifactu";

/** Sample sales documents until there is a backend. Figures are made up. */

let lineSeq = 0;
const ln = (concept: string, unitPrice: number, quantity = 1, vatRate = 0.21, discount = 0): SalesLine => ({
  id: `l${++lineSeq}`,
  concept,
  unitPrice,
  quantity,
  discount,
  vatRate,
});

function doc(
  kind: SalesKind,
  number: string | null,
  clientId: string,
  issuedOn: string,
  lines: SalesLine[],
  status: SalesStatus,
  extra: Partial<SalesDocument> = {},
): SalesDocument {
  return {
    id: `${kind}-${number ?? issuedOn}-${lineSeq}`,
    kind,
    number,
    series: "normal",
    clientId,
    issuedOn,
    dueOn: addDays(issuedOn, 30),
    incomeType: "705",
    withholding: "professional",
    operationType: "national",
    operationOn: null,
    cashBasis: false,
    rental: false,
    lines,
    status,
    publicNotes: "",
    privateNotes: "",
    ...extra,
  };
}

const retainer = (month: string, fee = 2_400) => ln(`Diseño y mantenimiento web · ${month}`, fee);
const intl = { withholding: "none", operationType: "intraEu" } as const;

const invoices: SalesDocument[] = [
  // Not collected yet. None is dated after the demo's day: VERI*FACTU takes no future dates
  doc(
    "invoice",
    "2026-0052",
    "c6",
    "2026-11-13",
    [ln("Accessibility review · web platform", 2_400, 1, 0)],
    "pending",
    intl,
  ),
  doc(
    "invoice",
    "2026-0051",
    "c1",
    "2026-11-13",
    [retainer("diciembre 2026"), ln("Horas de consultoría", 65, 14)],
    "pending",
    {
      noteBlocks: [
        {
          id: "builtin-late-payment",
          title: "Intereses de demora",
          text: "En las operaciones comerciales sujetas a la Ley 3/2004, el retraso en el pago dará lugar, cuando se cumplan los requisitos legales, al interés de demora pactado o, en su defecto, al previsto en dicha ley.",
        },
        {
          id: "builtin-copyright",
          title: "Propiedad intelectual",
          text: "Conforme al acuerdo escrito entre las partes, la cesión de los derechos de explotación pactados surtirá efecto una vez abonado el importe íntegro.",
        },
      ],
    },
  ),
  doc("invoice", "2026-0050", "c4", "2026-11-13", [ln("Mantenimiento anual de servidores", 1_650)], "pending"),
  doc("invoice", "2026-0049", "c2", "2026-11-12", [ln("Campaña navideña: piezas gráficas", 1_400)], "pending"),
  doc(
    "invoice",
    "2026-0048",
    "c1",
    "2026-11-02",
    [retainer("noviembre 2026"), ln("Horas de consultoría", 65, 18)],
    "pending",
  ),
  doc(
    "invoice",
    "2026-0047",
    "c1",
    "2026-10-02",
    [retainer("octubre 2026"), ln("Horas de consultoría", 65, 12)],
    "pending",
  ),
  // Half collected
  doc("invoice", "2026-0046", "c2", "2026-09-28", [ln("Campaña de lanzamiento: diseño de piezas", 1_750)], "pending", {
    payments: [{ id: "pay-2026-0046", date: "2026-10-08", amount: cents(92_750), paymentMethodId: "transfer" }],
  }),
  doc("invoice", "2026-0045", "c3", "2026-09-10", [ln("Rediseño de catálogo", 875, 1, 0.21, 0.1)], "pending"),
  doc("invoice", "2026-0044", "c6", "2026-09-04", [ln("UX audit · mobile app", 3_200, 1, 0)], "paid", intl),
  doc(
    "invoice",
    "2026-0043",
    "c1",
    "2026-09-01",
    [retainer("septiembre 2026"), ln("Horas de consultoría", 65, 20)],
    "paid",
  ),
  doc("invoice", "2026-0042", "c4", "2026-08-21", [ln("Desarrollo de landing page", 1_900)], "paid"),
  doc("invoice", "2026-0041", "c1", "2026-08-03", [retainer("agosto 2026")], "paid"),
  doc(
    "invoice",
    "2026-0040",
    "c5",
    "2026-07-24",
    [ln("Identidad visual para cafetería", 850), ln("Impresión de cartas", 1.2, 250, 0.21)],
    "paid",
    { withholding: "none" },
  ),
  doc("invoice", "2026-0039", "c2", "2026-07-15", [ln("Banners para redes sociales", 95, 14)], "paid"),
  doc("invoice", "2026-0038", "c1", "2026-07-01", [retainer("julio 2026"), ln("Horas de consultoría", 65, 28)], "paid"),
  doc("invoice", "2026-0037", "c4", "2026-06-26", [ln("Desarrollo de panel de administración", 3_800)], "paid"),
  doc("invoice", "2026-0036", "c1", "2026-06-02", [retainer("junio 2026")], "paid"),
  doc("invoice", "2026-0035", "c3", "2026-05-19", [ln("Fotografía de producto", 45, 40)], "paid"),
  doc("invoice", "2026-0034", "c1", "2026-05-04", [retainer("mayo 2026"), ln("Horas de consultoría", 65, 16)], "paid"),
  doc("invoice", "2026-0033", "c6", "2026-04-22", [ln("Design system workshop", 1_800, 1, 0)], "paid", intl),
  doc("invoice", "2026-0032", "c1", "2026-04-01", [retainer("abril 2026")], "paid"),
  doc("invoice", "2026-0031", "c2", "2026-03-18", [ln("Vídeo corporativo: edición", 2_150)], "paid"),
  doc("invoice", "2026-0030", "c1", "2026-03-02", [retainer("marzo 2026"), ln("Horas de consultoría", 65, 18)], "paid"),
  doc("invoice", "2026-0029", "c4", "2026-02-12", [ln("Prototipo de aplicación", 2_500)], "paid"),
  doc("invoice", "2026-0028", "c1", "2026-02-02", [retainer("febrero 2026")], "paid"),
  doc("invoice", "2026-0027", "c3", "2026-01-20", [ln("Señalética del taller", 1_150)], "paid"),
  doc("invoice", "2026-0026", "c1", "2026-01-02", [retainer("enero 2026"), ln("Horas de consultoría", 65, 10)], "paid"),
  doc("invoice", "R-2026-0001", "c3", "2026-05-27", [ln("Abono parcial · factura 2026-0035", 45, -4)], "paid", {
    series: "rectifying",
  }),
  doc(
    "invoice",
    "2025-0024",
    "c1",
    "2025-12-01",
    [retainer("diciembre 2025"), ln("Horas de consultoría", 65, 22)],
    "paid",
  ),
  doc("invoice", "2025-0023", "c4", "2025-11-14", [ln("Mantenimiento anual de servidores", 1_600)], "paid"),
  doc("invoice", "2025-0022", "c1", "2025-11-03", [retainer("noviembre 2025")], "paid"),
  doc(
    "invoice",
    "2025-0021",
    "c1",
    "2025-10-01",
    [retainer("octubre 2025"), ln("Horas de consultoría", 65, 14)],
    "paid",
  ),
  doc("invoice", "2025-0020", "c6", "2025-09-25", [ln("Usability testing sessions", 1_200, 1, 0)], "paid", intl),
  doc("invoice", "2025-0019", "c4", "2025-09-11", [ln("Desarrollo de API de reservas", 2_900)], "paid"),
  doc(
    "invoice",
    "2025-0018",
    "c1",
    "2025-09-01",
    [retainer("septiembre 2025", 2_200), ln("Horas de consultoría", 65, 16)],
    "paid",
  ),
  doc("invoice", "2025-0017", "c2", "2025-08-26", [ln("Adaptación de piezas para verano", 620)], "paid"),
  doc("invoice", "2025-0016", "c1", "2025-08-01", [retainer("agosto 2025", 2_200)], "paid"),
  doc("invoice", "2025-0015", "c3", "2025-07-17", [ln("Fotografía de instalaciones", 45, 30)], "paid"),
  doc(
    "invoice",
    "2025-0014",
    "c1",
    "2025-07-01",
    [retainer("julio 2025", 2_200), ln("Horas de consultoría", 65, 20)],
    "paid",
  ),
  doc("invoice", "2025-0013", "c4", "2025-06-20", [ln("Mantenimiento de servidores · semestral", 1_800)], "paid"),
  doc(
    "invoice",
    "2025-0012",
    "c1",
    "2025-06-02",
    [retainer("junio 2025", 2_200), ln("Horas de consultoría", 65, 14)],
    "paid",
  ),
  doc("invoice", "2025-0011", "c5", "2025-05-28", [ln("Logotipo y tarjetas de visita", 600)], "paid", {
    withholding: "none",
  }),
  doc("invoice", "2025-0010", "c2", "2025-05-12", [ln("Presentación corporativa", 950)], "paid"),
  doc("invoice", "2025-0009", "c1", "2025-05-02", [retainer("mayo 2025", 2_200)], "paid"),
  doc("invoice", "2025-0008", "c6", "2025-04-16", [ln("Brand guidelines review", 1_500, 1, 0)], "paid", intl),
  doc(
    "invoice",
    "2025-0007",
    "c1",
    "2025-04-01",
    [retainer("abril 2025", 2_200), ln("Horas de consultoría", 65, 10)],
    "paid",
  ),
  doc("invoice", "2025-0006", "c4", "2025-03-14", [ln("Diseño de interfaz · módulo de reservas", 2_300)], "paid"),
  doc("invoice", "2025-0005", "c1", "2025-03-03", [retainer("marzo 2025", 2_200)], "paid"),
  doc("invoice", "2025-0004", "c2", "2025-02-19", [ln("Kit de plantillas para redes sociales", 1_100)], "paid"),
  doc(
    "invoice",
    "2025-0003",
    "c1",
    "2025-02-03",
    [retainer("febrero 2025", 2_200), ln("Horas de consultoría", 65, 12)],
    "paid",
  ),
  doc("invoice", "2025-0002", "c3", "2025-01-23", [ln("Carta de restaurante y menú", 1_400)], "paid"),
  doc("invoice", "2025-0001", "c1", "2025-01-02", [retainer("enero 2025", 2_200)], "paid"),
];

const drafts: SalesDocument[] = [
  doc(
    "draft",
    "BOR-2026-0002",
    "c4",
    "2026-10-13",
    [ln("Integración con pasarela de pago", 2_200), ln("Pruebas y puesta en producción", 65, 8)],
    "pending",
    { dueOn: null },
  ),
  doc("draft", "BOR-2026-0001", "c2", "2026-10-09", [ln("Rediseño de newsletter", 480)], "pending"),
];

const quotes: SalesDocument[] = [
  doc(
    "quote",
    "P-2026-0009",
    "c4",
    "2026-10-08",
    [ln("Aplicación móvil · fase 1", 9_500), ln("Soporte post-lanzamiento (horas)", 60, 20)],
    "sent",
    { dueOn: "2026-11-07" },
  ),
  doc("quote", "P-2026-0008", "c2", "2026-09-24", [ln("Campaña navideña: piezas gráficas", 1_400)], "invoiced", {
    dueOn: "2026-10-24",
  }),
  doc("quote", "P-2026-0007", "c5", "2026-09-12", [ln("Web para cafetería", 1_250)], "rejected", {
    withholding: "none",
    dueOn: "2026-10-12",
  }),
  doc("quote", "P-2026-0006", "c3", "2026-08-30", [ln("Rediseño de catálogo", 875, 1, 0.21, 0.1)], "invoiced", {
    dueOn: "2026-09-29",
  }),
  doc("quote", "P-2026-0005", "c6", "2026-08-18", [ln("UX audit · mobile app", 3_200, 1, 0)], "invoiced", {
    ...intl,
    dueOn: "2026-09-17",
  }),
  doc("quote", "P-2026-0004", "c1", "2026-07-10", [ln("Migración de web a nuevo CMS", 3_600)], "created", {
    dueOn: "2026-08-09",
  }),
];

const deliveryNotes: SalesDocument[] = [
  doc(
    "deliveryNote",
    "AL-2026-0004",
    "c5",
    "2026-10-06",
    [ln("Cartas impresas", 1.2, 250), ln("Tarjetas de visita", 0.18, 500)],
    "created",
    { withholding: "none" },
  ),
  doc("deliveryNote", "AL-2026-0003", "c3", "2026-09-08", [ln("Catálogos impresos", 3.5, 300)], "invoiced"),
  doc(
    "deliveryNote",
    "AL-2026-0002",
    "c3",
    "2026-05-15",
    [ln("Fotografías de producto en alta resolución", 45, 40)],
    "invoiced",
  ),
  doc("deliveryNote", "AL-2026-0001", "c5", "2026-03-04", [ln("Rótulo de escaparate", 320)], "accepted", {
    withholding: "none",
  }),
];

/** Paid invoices are collected in full by transfer about two weeks after they are issued. */
const collected = invoices.map((d) =>
  d.status === "paid" && !d.payments
    ? {
        ...d,
        payments: [
          {
            id: d.id,
            date: addDays(d.issuedOn, 12),
            amount: invoiceTotals(d.lines, WITHHOLDING_RATES[d.withholding], d.supplies).total,
            paymentMethodId: "transfer",
          },
        ],
      }
    : d,
);

export const initialSalesDocuments: SalesDocument[] = [
  ...collected.map(registered),
  ...drafts,
  ...quotes,
  ...deliveryNotes,
];
