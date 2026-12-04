import { useId, useMemo, useState, type ReactNode } from "react";
import { periodMonths, toIsoDate, type Period } from "@cuentalibre/core";
import { Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { Page } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { useCatalog } from "@/features/catalog/catalog-store";
import { catalogSheet } from "@/features/catalog/catalog-transfer";
import { useContacts } from "@/features/contacts/contacts-store";
import { useExpenses } from "@/features/purchases/expenses-store";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { CheckField, Field, GroupedSelect, Section } from "@/features/sales/form-fields";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { SettingsHeader } from "@/features/settings/settings-parts";
import { periodCode } from "@/lib/format";
import { usePeriod } from "@/lib/use-period";
import { useAvailableYears } from "@/lib/use-available-years";
import { downloadSheets, type SpreadsheetFormat } from "@/lib/xlsx";
import {
  advancedSheets,
  incomeTaxBooks,
  unifiedBooks,
  vatBooks,
  type AdvancedOptions,
  type DateRange,
} from "./export-data";
import { ExportButton, RadioOption } from "./transfer-parts";
import { FORMAT_OPTIONS } from "./transfer-model";

/** Register books, the advanced export and the catalog: one settings page, a section each. */
export function ExportPage() {
  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title="Exportaciones"
          description="Descarga tus datos en Excel o CSV, para tu gestoría, para Hacienda o para guardarlos. Las facturas y los gastos también se descargan desde sus listados."
        />
        <BooksSection />
        <AdvancedSection />
        <div id="catalogo" className="scroll-mt-4">
          <CatalogSection />
        </div>
      </Page>
    </TooltipProvider>
  );
}

function FormatField({ value, onChange }: { value: SpreadsheetFormat; onChange: (format: SpreadsheetFormat) => void }) {
  return (
    <Field
      label="Formato"
      help="El Excel se abre en Excel, LibreOffice Calc, Numbers o Google Sheets. Con CSV, cada hoja va en su propio archivo dentro de un .zip, separado por punto y coma y con coma decimal."
    >
      {(p) => (
        <GroupedSelect
          {...p}
          value={value}
          onChange={(v) => onChange(v as SpreadsheetFormat)}
          groups={[{ options: FORMAT_OPTIONS }]}
        />
      )}
    </Field>
  );
}

type Book = "unified" | "vat" | "incomeTax";

const BOOKS: { value: Book; label: string; help: string }[] = [
  {
    value: "unified",
    label: "Libros registro de IVA e IRPF",
    help: "Los libros oficiales que pide Hacienda si te inspecciona: ingresos, gastos (facturas recibidas y gastos sin factura) y bienes de inversión con su amortización.",
  },
  {
    value: "vat",
    label: "Libros de IVA en formato antiguo",
    help: "Facturas emitidas, facturas recibidas y bienes de inversión, en libros separados como se llevaban antes del formato único.",
  },
  {
    value: "incomeTax",
    label: "Libro de ingresos y gastos en formato antiguo",
    help: "El libro del IRPF como se llevaba antes del formato único.",
  },
];

function BooksSection() {
  const availableYears = useAvailableYears();
  const documents = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const name = useId();
  const [year, setYear] = useState(() => availableYears[0] ?? new Date().getFullYear());
  const [book, setBook] = useState<Book>("unified");
  const [format, setFormat] = useState<SpreadsheetFormat>("xlsx");

  const run = () => {
    if (book === "unified")
      downloadSheets(unifiedBooks(documents, purchases, expenses, year), format, `libros-registro-${year}`);
    else if (book === "vat") downloadSheets(vatBooks(documents, purchases, year), format, `libros-iva-${year}`);
    else downloadSheets(incomeTaxBooks(documents, purchases, expenses, year), format, `libro-ingresos-gastos-${year}`);
  };

  return (
    <Section title="Libros registro" index={0}>
      <div role="radiogroup" aria-label="Libro" className="flex flex-col gap-3">
        {BOOKS.map((b) => (
          <RadioOption
            key={b.value}
            name={name}
            checked={book === b.value}
            label={b.label}
            help={b.help}
            onChange={() => setBook(b.value)}
          />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 md:max-w-2xl">
        <Field label="Ejercicio">
          {(p) => (
            <GroupedSelect
              {...p}
              value={String(year)}
              onChange={(v) => setYear(Number(v))}
              groups={[{ options: availableYears.map((y) => ({ value: String(y), label: String(y) })) }]}
            />
          )}
        </Field>
        <FormatField value={format} onChange={setFormat} />
      </div>
      <ExportButton onClick={run} />
    </Section>
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** First and last day of a quarter or year. */
function periodRange(period: Period): DateRange {
  const months = periodMonths(period);
  const first = months[0]!;
  const last = months.at(-1)!;
  const lastDay = new Date(Date.UTC(period.year, last + 1, 0)).getUTCDate();
  return { from: `${period.year}-${pad(first + 1)}-01`, to: `${period.year}-${pad(last + 1)}-${pad(lastDay)}` };
}

type Toggle = Exclude<keyof AdvancedOptions, "quotes" | "deliveryNotes"> | "quotesOn" | "deliveryNotesOn";

function AdvancedSection() {
  const availableYears = useAvailableYears();
  const today = useMemo(() => new Date(), []);
  const [period, setPeriod] = usePeriod(today);
  const documents = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const clients = useContacts("client");
  const suppliers = useContacts("supplier");
  const [format, setFormat] = useState<SpreadsheetFormat>("xlsx");
  const [checks, setChecks] = useState<Record<Toggle, boolean>>({
    invoices: true,
    invoiceDetail: false,
    payments: false,
    amortizations: false,
    expenses: false,
    quotesOn: false,
    quoteDetail: false,
    deliveryNotesOn: false,
    deliveryNoteDetail: false,
    contacts: false,
  });
  const yearRange = { from: `${period.year}-01-01`, to: `${period.year}-12-31` };
  const [quotes, setQuotes] = useState<DateRange>(yearRange);
  const [deliveryNotes, setDeliveryNotes] = useState<DateRange>(yearRange);

  const set = (key: Toggle) => (value: boolean) => setChecks((c) => ({ ...c, [key]: value }));
  const nothing = !Object.entries(checks).some(
    ([k, v]) => v && !["invoiceDetail", "payments", "quoteDetail", "deliveryNoteDetail"].includes(k),
  );
  const badRange = (r: DateRange) => !r.from || !r.to || r.from > r.to;
  const invalid =
    nothing || (checks.quotesOn && badRange(quotes)) || (checks.deliveryNotesOn && badRange(deliveryNotes));

  const run = () => {
    const options: AdvancedOptions = {
      ...checks,
      quotes: checks.quotesOn ? quotes : null,
      deliveryNotes: checks.deliveryNotesOn ? deliveryNotes : null,
    };
    const sheets = advancedSheets(
      { documents, purchases, expenses, clients, suppliers },
      options,
      periodRange(period),
      today,
    );
    downloadSheets(sheets, format, `exportacion-${periodCode(period)}`.toLowerCase());
  };

  return (
    <Section title="Exportación avanzada" index={1}>
      <div className="flex flex-col gap-3">
        <CheckField
          label="Listado de facturas (emitidas, recibidas y bienes de inversión)"
          checked={checks.invoices}
          onChange={set("invoices")}
        />
        <Indented>
          <CheckField
            label="Incluir el detalle de las facturas"
            help="Una hoja con cada concepto de cada factura."
            checked={checks.invoiceDetail}
            disabled={!checks.invoices}
            onChange={set("invoiceDetail")}
          />
          <CheckField
            label="Incluir el detalle de los pagos y cobros"
            checked={checks.payments}
            disabled={!checks.invoices}
            onChange={set("payments")}
          />
        </Indented>
        <CheckField
          label="Listado de amortizaciones de bienes de inversión"
          checked={checks.amortizations}
          onChange={set("amortizations")}
        />
        <CheckField label="Listado de gastos" checked={checks.expenses} onChange={set("expenses")} />
        <CheckField label="Presupuestos entre las fechas" checked={checks.quotesOn} onChange={set("quotesOn")} />
        <Indented>
          <RangeFields value={quotes} onChange={setQuotes} disabled={!checks.quotesOn} label="presupuestos" />
          <CheckField
            label="Incluir el detalle de los presupuestos"
            checked={checks.quoteDetail}
            disabled={!checks.quotesOn}
            onChange={set("quoteDetail")}
          />
        </Indented>
        <CheckField
          label="Albaranes entre las fechas"
          checked={checks.deliveryNotesOn}
          onChange={set("deliveryNotesOn")}
        />
        <Indented>
          <RangeFields
            value={deliveryNotes}
            onChange={setDeliveryNotes}
            disabled={!checks.deliveryNotesOn}
            label="albaranes"
          />
          <CheckField
            label="Incluir el detalle de los albaranes"
            checked={checks.deliveryNoteDetail}
            disabled={!checks.deliveryNotesOn}
            onChange={set("deliveryNoteDetail")}
          />
        </Indented>
        <CheckField label="Listado de clientes y proveedores" checked={checks.contacts} onChange={set("contacts")} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 md:max-w-2xl">
        <Field label="Periodo" help="Las facturas, amortizaciones y gastos que se exportan.">
          {() => (
            <PeriodSelect value={period} onChange={setPeriod} years={availableYears} today={today} className="w-full" />
          )}
        </Field>
        <FormatField value={format} onChange={setFormat} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <ExportButton onClick={run} disabled={invalid} />
        {nothing && <span className="text-sm text-muted-foreground">Marca al menos un listado.</span>}
      </div>
    </Section>
  );
}

function CatalogSection() {
  const state = useCatalog();
  const [format, setFormat] = useState<SpreadsheetFormat>("xlsx");
  const count = state.products.length;

  return (
    <Section title="Catálogo" index={2}>
      <p className="m-0 text-sm text-muted-foreground">
        {count === 0
          ? "Tu catálogo está vacío."
          : `${count === 1 ? "1 producto" : `${count} productos`} con sus familias, precios, costes, campos personalizados y stock. Puedes editarlo y volver a importarlo.`}
      </p>
      <div className="grid gap-4 sm:grid-cols-2 md:max-w-2xl">
        <FormatField value={format} onChange={setFormat} />
      </div>
      <ExportButton
        disabled={count === 0}
        onClick={() => downloadSheets([catalogSheet(state)], format, `catalogo-${toIsoDate(new Date())}`)}
      />
    </Section>
  );
}

function Indented({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3 pl-7.5">{children}</div>;
}

function RangeFields({
  value,
  onChange,
  disabled,
  label,
}: {
  value: DateRange;
  onChange: (range: DateRange) => void;
  disabled: boolean;
  label: string;
}) {
  const invalid = !disabled && value.from && value.to && value.from > value.to;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <label className="flex items-center gap-2">
          <span>Desde</span>
          <Input
            type="date"
            aria-label={`Fecha inicial de los ${label}`}
            value={value.from}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="w-auto"
          />
        </label>
        <label className="flex items-center gap-2">
          <span>Hasta</span>
          <Input
            type="date"
            aria-label={`Fecha final de los ${label}`}
            value={value.to}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="w-auto"
          />
        </label>
      </div>
      {invalid && <p className="m-0 text-xs text-destructive">La fecha inicial es posterior a la final.</p>}
    </div>
  );
}
