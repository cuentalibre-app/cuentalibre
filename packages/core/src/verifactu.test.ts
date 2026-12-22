import { describe, expect, it } from "vitest";
import { model349 } from "./informative-returns";
import { invoiceTotals } from "./invoices";
import { cents } from "./money";
import { model303 } from "./tax-returns";
import {
  certificateWarning,
  priorRejection,
  verifactuPeriod,
  verifactuNeedsAttention,
  verifactuCorrection,
  verifactuVoided,
  verifactuRecipientTaxId,
  validVerifactuName,
  prepareVerifactuInvoice,
  saleOfGoods,
  verifactuAmounts,
  verifactuToday,
} from "./verifactu";

const businessProfile = {
  kind: "selfEmployed",
  firstName: "Lucía",
  lastName: "Martín",
  secondLastName: "Sanz",
  legalName: "",
  tradeName: "Estudio",
  taxId: "ES 50123456-Q",
  country: "España",
  address: "Calle Mayor 1",
  postalCode: "28001",
  city: "Madrid",
} as const;
const taxSetup = { region: "peninsula", vatRegime: "general", variousClientsId: null };
const settings = { businessProfile, taxSetup };
const client = { name: " Norte SL ", taxId: "es-b12345674" };
const today = "2026-03-31";
const line = { concept: "Diseño", quantity: 1, unitPrice: 100, discount: 0, vatRate: 0.21 };
const invoice = {
  series: "normal",
  clientId: "norte",
  issuedOn: today,
  operationOn: null,
  operationType: "national",
  cashBasis: false,
  rental: false,
  lines: [line],
} as const;

describe("VERI*FACTU domestic F1 before numbering", () => {
  it("uses the fiscal identities and reports a different date of supply", () => {
    const sale = { ...invoice, operationOn: "2026-03-01", lines: [line, { ...line, concept: " Impresión " }] };
    expect(prepareVerifactuInvoice(sale, settings, client, today).data).toEqual({
      invoiceType: "F1",
      issuer: { name: "Martín Sanz Lucía", taxId: "50123456Q" },
      recipient: { name: "Norte SL", taxId: "B12345674" },
      issuedOn: today,
      operationOn: "2026-03-01",
      description: "Diseño, Impresión",
      tax: "01",
      regimeKey: "01",
      qualification: "S1",
    });
  });

  it("takes a company's legal name and omits the date of supply when it matches the issue date", () => {
    const company = { ...businessProfile, kind: "company", legalName: "Sur SL", taxId: "B12345674" } as const;
    const result = prepareVerifactuInvoice(
      { ...invoice, operationOn: today },
      { ...settings, businessProfile: company },
      { name: "Martín Sanz Lucía", taxId: "50123456Q" },
      today,
    );
    expect(result.data?.issuer.name).toBe("Sur SL");
    expect(result.data).not.toHaveProperty("operationOn");
  });

  it("uses the Spanish calendar even on a UTC server", () => {
    expect(verifactuToday(new Date("2026-03-30T22:00:00Z"))).toBe(today);
    expect(verifactuToday(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  });

  it.each([
    [{ series: "rectifying" }, "invoiceType"],
    [{ cashBasis: true, operationType: "reverseCharge", lines: [{ ...line, vatRate: 0 }] }, "regime"],
    [{ lines: [{ ...line, surchargeRate: 0.052 }] }, "regime"],
    [{ lines: [{ ...line, vatRate: 0.05 }] }, "vatRate"],
    [{ lines: [{ ...line, unitPrice: 900_000_000_000 }] }, "amount"],
    [{ lines: [] }, "description"],
    [{ lines: [{ ...line, concept: " " }] }, "description"],
    [{ lines: [{ ...line, concept: "a".repeat(501) }] }, "description"],
    [{ lines: [{ ...line, concept: "a\u0000b" }] }, "description"],
    [{ issuedOn: "2024-10-27" }, "issuedOn"],
    [{ issuedOn: "2026-04-01" }, "issuedOn"],
    [{ operationOn: "2026-02-29" }, "operationOn"],
    [{ operationOn: "2006-03-30" }, "operationOn"],
    [{ issuedOn: "2026-03-30", operationOn: today }, "operationOn"],
  ] as const)("rejects %o before numbering", (changes, problem) => {
    expect(prepareVerifactuInvoice({ ...invoice, ...changes }, settings, client, today)).toEqual({ problem });
  });

  it.each(["intraEu", "exempt", "export", "notSubject", "reverseCharge"] as const)(
    "does not map %s as S1",
    (operationType) => {
      expect(prepareVerifactuInvoice({ ...invoice, operationType }, settings, client, today).problem).toBe(
        "operationType",
      );
    },
  );

  it("requires an identified Spanish recipient and a valid issuer", () => {
    const check = (changes: Partial<Parameters<typeof prepareVerifactuInvoice>[2]>) =>
      prepareVerifactuInvoice(invoice, settings, { ...client, ...changes }, today).problem;
    expect(check({ taxId: "B12345675" })).toBe("recipient");
    expect(check({ name: "" })).toBe("recipient");
    expect(check({ country: "Francia" })).toBe("operationType");
    expect(check({ variousClients: true })).toBe("invoiceType");
    for (const changes of [{ taxId: "50123456A" }, { lastName: "" }, { city: "" }]) {
      const bad = { ...settings, businessProfile: { ...businessProfile, ...changes } };
      expect(prepareVerifactuInvoice(invoice, bad, client, today).problem).toBe("issuer");
    }
  });

  it("checks the business settings independently of the invoice flags", () => {
    for (const changes of [{ region: "canarias" }, { vatRegime: "cashBasis" }, { vatRegime: "surcharge" }]) {
      const other = { ...settings, taxSetup: { ...taxSetup, ...changes } };
      expect(prepareVerifactuInvoice(invoice, other, client, today).problem).toBe("regime");
    }
  });
});

describe("VERI*FACTU domestic F1 amounts", () => {
  it("matches the grouped bases and quotas in form 303 and stays out of form 349", () => {
    const lines = [
      { ...line, unitPrice: 0.02 },
      { ...line, unitPrice: 0.02 },
      { ...line, vatRate: 0.1, discount: 0.1 },
      { ...line, vatRate: 0.04 },
      { ...line, vatRate: 0 },
    ];
    const sale = { ...invoice, lines };
    const totals = invoiceTotals(lines, 0.15, cents(1500));
    const record = verifactuAmounts(totals)!;
    expect(prepareVerifactuInvoice(sale, settings, client, today).data?.qualification).toBe("S1");
    expect(record.total).toBe(30305);
    expect(record.total).toBe(totals.total + totals.withholding - totals.supplies);
    const common = {
      id: "sale",
      date: sale.issuedOn,
      operation: sale.operationType,
      rental: sale.rental,
      withholding: totals.withholding,
    };
    const { boxes } = model303(
      {
        sales: [{ ...common, rectifying: false, vatBreakdown: totals.vatBreakdown }],
        purchases: [],
      },
      2026,
      1,
    );
    expect(record.breakdown).toEqual([
      { rate: 0.21, base: boxes["07"], vat: boxes["09"] },
      { rate: 0.1, base: boxes["04"], vat: boxes["06"] },
      { rate: 0.04, base: boxes["01"], vat: boxes["03"] },
      { rate: 0, base: boxes["150"], vat: boxes["152"] },
    ]);
    expect(record.totalTax).toBe(boxes["27"]);
    const report = model349(
      [
        {
          ...common,
          side: "sale",
          contactId: sale.clientId,
          abroad: false,
          goods: false,
          base: totals.base,
          total: record.total,
          withholdingRate: 0.15,
          account: "705",
          cash: cents(0),
        },
      ],
      { year: 2026, months: [0, 1, 2] },
    );
    expect(report.operations).toEqual([]);
  });

  it.each([
    ["exempt", undefined, "E1", undefined, undefined],
    ["notSubject", undefined, "N2", "120", undefined],
    ["reverseCharge", undefined, "S2", "122", undefined],
    ["export", undefined, "E2", "60", undefined],
    ["intraEu", "700", "E5", "59", "E"],
    ["intraEu", "705", "N2", "59", "S"],
  ] as const)("matches %s (%s) with forms 303 and 349", (operationType, incomeType, qualification, box, key) => {
    const lines = [
      { ...line, unitPrice: 33.335, vatRate: 0 },
      { ...line, quantity: 3, vatRate: 0 },
    ];
    const buyer =
      operationType === "intraEu" ? { name: "Essai", country: "Francia", taxId: "40303265045" } : { ...client };
    const sale = { ...invoice, lines, operationType, incomeType };
    const totals = invoiceTotals(lines);
    const data = prepareVerifactuInvoice(sale, settings, buyer, today).data!;
    const record = verifactuAmounts(totals)!;
    expect(data.qualification).toBe(qualification);
    expect(record).toMatchObject({ total: totals.base, totalTax: 0 });

    const common = { id: "sale", date: today, operation: operationType, rental: false, withholding: cents(0) };
    const { boxes } = model303(
      { sales: [{ ...common, rectifying: false, vatBreakdown: totals.vatBreakdown }], purchases: [] },
      2026,
      1,
    );
    for (const each of ["59", "60", "120", "122"])
      expect(boxes[each] ?? 0, `box ${each}`).toBe(each === box ? record.total : 0);
    expect(boxes["27"]).toBe(record.totalTax);
    expect(boxes["150"] ?? 0).toBe(0);

    const { operations } = model349(
      [
        {
          ...common,
          ...buyer,
          side: "sale",
          contactId: sale.clientId,
          abroad: operationType === "intraEu",
          goods: saleOfGoods(incomeType ?? "705"),
          base: totals.base,
          total: record.total,
          withholdingRate: 0,
          account: incomeType ?? "705",
          cash: cents(0),
        },
      ],
      { year: 2026, months: [0, 1, 2] },
    );
    expect(operations.map((o) => [o.key, `${o.code}${o.number}`, o.base])).toEqual(
      key ? [[key, data.recipient.taxId, record.total]] : [],
    );
  });

  it("marks the absolute macrodata threshold in cents", () => {
    const macrodata = (unitPrice: number) =>
      verifactuAmounts(invoiceTotals([{ ...line, unitPrice, vatRate: 0 }]))!.macrodata;
    expect(macrodata(99_999_999.99)).toBe(false);
    expect(macrodata(100_000_000)).toBe(true);
    expect(macrodata(-100_000_000)).toBe(true);
  });
});

describe("VERI*FACTU classification", () => {
  const zero = { ...invoice, lines: [{ ...line, vatRate: 0 }] };
  it.each([
    ["exempt", "E1", "01"],
    ["notSubject", "N2", "01"],
    ["reverseCharge", "S2", "01"],
    ["export", "E2", "02"],
  ] as const)("classifies %s", (operationType, qualification, regimeKey) => {
    expect(prepareVerifactuInvoice({ ...zero, operationType }, settings, client, today).data).toMatchObject({
      qualification,
      regimeKey,
    });
  });
  it("distinguishes EU goods and services and preserves the VAT prefix", () => {
    const buyer = { name: "Essai", country: "Francia", taxId: "40303265045" };
    for (const [incomeType, qualification] of [
      ["700", "E5"],
      ["705", "N2"],
    ] as const) {
      expect(
        prepareVerifactuInvoice({ ...zero, incomeType, operationType: "intraEu" }, settings, buyer, today).data,
      ).toMatchObject({ qualification, recipient: { taxId: "FR40303265045", other: { country: "FR", type: "02" } } });
    }
  });
  it("uses the invoice cash basis and rejects incompatible qualifications", () => {
    expect(prepareVerifactuInvoice({ ...invoice, cashBasis: true }, settings, client, today).data?.regimeKey).toBe(
      "07",
    );
    expect(
      prepareVerifactuInvoice({ ...zero, cashBasis: true, operationType: "export" }, settings, client, today).problem,
    ).toBe("regime");
  });
  it.each([
    ["business premises", {}, "S1", "11"],
    ["business premises on cash basis", { cashBasis: true }, "S1", "07"],
    ["a dwelling", { operationType: "exempt", lines: zero.lines }, "E1", "01"],
    ["property abroad", { operationType: "notSubject", rentalLocation: "abroad", lines: zero.lines }, "N2", "01"],
  ] as const)("classifies the rental of %s", (_, changes, qualification, regimeKey) => {
    const sale = { ...invoice, rental: true, ...changes };
    expect(prepareVerifactuInvoice(sale, settings, client, today).data).toMatchObject({ qualification, regimeKey });
  });
  it.each([
    ["a national rate other than 21 %", { lines: [line, { ...line, vatRate: 0.1 }] }],
    ["Spanish VAT on property abroad", { rentalLocation: "abroad" }],
    ["an exemption on property abroad", { operationType: "exempt", rentalLocation: "abroad", lines: zero.lines }],
    ["a reverse charge", { operationType: "reverseCharge", lines: zero.lines }],
  ] as const)("rejects a rental with %s", (_, changes) => {
    const sale = { ...invoice, rental: true, ...changes };
    expect(prepareVerifactuInvoice(sale, settings, client, today)).toEqual({ problem: "rental" });
  });
  it("checks only the corrected lines when a substitution fixes a rental's VAT", () => {
    const wrong = { ...line, vatRate: 0.1 };
    const original = {
      number: "F1",
      issuedOn: "2026-03-01",
      base: cents(10000),
      vat: cents(1000),
      surcharge: cents(0),
      lineCount: 1,
    };
    const sale = {
      ...invoice,
      rental: true,
      series: "rectifying",
      rectification: { reason: "R1", method: "substitution" },
      lines: [{ ...wrong, quantity: -1 }, line],
    } as const;
    expect(prepareVerifactuInvoice(sale, settings, client, today, original).data?.regimeKey).toBe("11");
  });
  it.each(["R1", "R2", "R3", "R4"] as const)("infers %s from a rectifying invoice", (reason) => {
    const original = {
      number: "F1",
      issuedOn: "2026-03-01",
      base: cents(10000),
      vat: cents(2100),
      surcharge: cents(0),
      lineCount: 1,
    };
    expect(
      prepareVerifactuInvoice(
        { ...invoice, series: "rectifying", rectification: { reason, method: "differences" } },
        settings,
        client,
        today,
        original,
      ).data,
    ).toMatchObject({ invoiceType: reason, rectified: { method: "I", number: "F1" } });
  });
});

describe("VERI*FACTU delivery", () => {
  it("only allows identity corrections and resends, and distinguishes previous registrations", () => {
    const status = "Incorrecto";
    expect(verifactuCorrection({ status, code: "1193" }, false)).toBe("recipient");
    expect(verifactuCorrection({ status, code: "1193" }, true)).toBeUndefined();
    expect(verifactuCorrection({ status, code: "1239", description: "Error en el bloque Destinatario." }, false)).toBe(
      "recipient",
    );
    expect(verifactuCorrection({ status, code: "1109", description: "NIF del emisor" }, false)).toBe("issuer");
    expect(verifactuCorrection({ status: "AceptadoConErrores", code: "2001" }, false)).toBe("recipient");
    expect(verifactuCorrection({ status: "AceptadoConErrores", code: "2004" }, false)).toBe("resend");
    expect(verifactuCorrection({ status, code: "1243" }, true)).toBe("resend");
    expect(verifactuCorrection({ status: "Correcto", code: "2004" }, false)).toBeUndefined();
    expect(verifactuCorrection({ status, code: "3000" }, false)).toBe("void");
    expect(verifactuVoided({ status, code: "3000" })).toBe(true);
    expect(verifactuVoided({ status: "Correcto" })).toBe(true);
    expect(verifactuVoided({ status, code: "1109" })).toBe(false);
    for (const code of ["2000", "2005", "1176", "1108"])
      expect(verifactuCorrection({ status, code }, false)).toBeUndefined();
    expect([
      priorRejection(true),
      priorRejection(true, "X"),
      priorRejection(false),
      priorRejection(true, "N"),
      priorRejection(true, "S"),
    ]).toEqual(["X", "X", "N", "S", "S"]);
    expect(validVerifactuName("Mal\u0000")).toBe(false);
  });
  it("corrects a foreign recipient's ID within its country and kind", () => {
    const status = "Incorrecto";
    for (const code of ["1103", "1121", "1222", "1239"])
      expect(verifactuCorrection({ status, code }, true)).toBe("recipient");
    expect(verifactuCorrection({ status, code: "1103" }, false)).toBeUndefined();
    const german = { country: "DE", type: "02" };
    expect(verifactuRecipientTaxId("de 123 456 789", german)).toBe("DE123456789");
    expect(verifactuRecipientTaxId("123456789", german)).toBe("DE123456789");
    expect(verifactuRecipientTaxId("EL123456789", { country: "GR", type: "02" })).toBe("EL123456789");
    expect(verifactuRecipientTaxId("?", german)).toBeNull();
    expect(verifactuRecipientTaxId(" 12-3456789 ", { country: "US", type: "04" })).toBe("12-3456789");
    expect(verifactuRecipientTaxId("1".repeat(21), { country: "US", type: "04" })).toBeNull();
    expect(verifactuRecipientTaxId("b12345674")).toBe("B12345674");
    expect(verifactuRecipientTaxId("DE123456789")).toBeNull();
  });
  it("uses the operation period and flags pending work after an hour", () => {
    expect(verifactuPeriod({ issuedOn: today, operationOn: "2025-12-31" })).toEqual({ year: "2025", month: "12" });
    const record = { status: "pending", generatedAt: new Date(0).toISOString() };
    expect(verifactuNeedsAttention(record, 3599999)).toBe(false);
    expect(verifactuNeedsAttention(record, 3600000)).toBe(true);
    expect(verifactuNeedsAttention({ ...record, pause: "authorization" }, 1)).toBe(true);
  });
});

it("warns at 30 and 7 Madrid calendar days and expires at the precise instant", () => {
  const expiry = new Date("2026-03-31T22:15:00Z");
  const check = (at: string) => certificateWarning(expiry, new Date(at));
  expect(check("2026-03-01T22:59:59Z")).toBeNull();
  expect(check("2026-03-01T23:00:00Z")).toBe("month");
  expect(check("2026-03-24T23:00:00Z")).toBe("week");
  expect(check("2026-03-31T22:14:59Z")).toBe("week");
  expect(check(expiry.toISOString())).toBe("expired");
});
