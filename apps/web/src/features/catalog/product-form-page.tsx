import { t } from "@/i18n";
import { useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ChevronDown, FilePlus2, FolderTree, X } from "lucide-react";
import { cents, isCatalogUnit, newId, priceBreakdown, stockOf, surchargeFitsVat, type Cents } from "@cuentalibre/core";
import type { Product } from "@cuentalibre/contracts";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@cuentalibre/ui/components/dropdown-menu";
import { Input, Textarea } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { useFormErrors } from "@/components/form-error-summary";
import { BackLink, Notice, Page, PageHeader } from "@/components/page";
import { PercentInput } from "@/features/purchases/form-parts";
import { TagsField } from "@/features/sales/document-editor";
import { CheckField, Field, GroupedSelect, Section } from "@/features/sales/form-fields";
import { SURCHARGE_OPTIONS, VAT_RATE_OPTIONS } from "@/features/sales/sales-model";
import { formatDecimalInput, parseDecimal } from "@/lib/format";
import {
  CATALOG_SETTINGS_PATH,
  NEW_PRODUCT_PATH,
  NO_UNIT,
  PRODUCTS_PATH,
  STOCK_PATH,
  UNIT_OPTIONS,
  familyLabel,
  formatQuantity,
  rulesActive,
} from "./catalog-model";
import { catalogStore, useCatalog } from "./catalog-store";
import { FamilyDialog } from "./family-dialog";
import { SettingsLink } from "@/features/settings/settings-parts";
import { scrollPageTo } from "@/lib/page-scroll";

const defaultHelp = () => t("catalog.productForm.defaultHelp.valueDefaultInvoices");

interface Draft {
  familyId: string | null;
  name: string;
  description: string;
  privateNotes: string;
  unit: string;
  tags: string[];
  active: boolean;
  sku: string;
  supplierRef: string;
  price: string;
  discount: string;
  vatRate: number;
  surchargeRate: number;
  cost: string;
  costVatRate: number;
  costSurchargeRate: number;
  custom: [string, string, string, string];
  stockEnabled: boolean;
  initialStock: string;
  allowWithoutStock: boolean;
  alarmOn: boolean;
  minUnits: string;
}

type ErrorKey =
  "name" | "sku" | "price" | "discount" | "surcharge" | "cost" | "costSurcharge" | "initialStock" | "minUnits";
type Errors = Partial<Record<ErrorKey, string>>;

function toDraft(product: Product | undefined): Draft {
  const { defaults } = catalogStore.get().settings;
  const stock = product ? product.stock : defaults.enabled ? defaults : null;
  const alarm = product ? product.stock?.alarm : defaults.alarmOn ? defaults.alarm : null;
  return {
    familyId: product?.familyId ?? null,
    name: product?.name ?? "",
    description: product?.description ?? "",
    privateNotes: product?.privateNotes ?? "",
    unit: product?.unit ?? NO_UNIT,
    tags: product?.tags ?? [],
    active: product?.active ?? true,
    sku: product?.sku ?? "",
    supplierRef: product?.supplierRef ?? "",
    price: product ? formatDecimalInput(product.price) : "",
    discount: product?.discount ? formatDecimalInput(product.discount * 100) : "",
    vatRate: product?.vatRate ?? 0.21,
    surchargeRate: product?.surchargeRate ?? 0,
    cost: product?.cost != null ? formatDecimalInput(product.cost) : "",
    costVatRate: product?.costVatRate ?? 0.21,
    costSurchargeRate: product?.costSurchargeRate ?? 0,
    custom: product?.custom ?? ["", "", "", ""],
    stockEnabled: !!stock,
    initialStock: "",
    allowWithoutStock: stock?.allowWithoutStock ?? defaults.allowWithoutStock,
    alarmOn: !!alarm,
    minUnits: alarm ? formatDecimalInput(alarm.minUnits) : "",
  };
}

function validate(draft: Draft, existingId: string | undefined, isNew: boolean): Errors {
  const errors: Errors = {};
  const { products } = catalogStore.get();
  if (!draft.name.trim()) errors.name = t("catalog.productForm.validate.name");
  const sku = draft.sku.trim();
  if (sku && products.some((p) => p.id !== existingId && p.sku.toLowerCase() === sku.toLowerCase()))
    errors.sku = t("catalog.productForm.validate.productCode");
  else if (draft.stockEnabled && !sku) errors.sku = t("catalog.productForm.validate.enableStock");
  if (!draft.price.trim()) errors.price = t("catalog.productForm.validate.price");
  else if (parseDecimal(draft.price) === null) errors.price = t("catalog.productForm.validate.price2");
  const discount = parseDecimal(draft.discount || "0");
  if (discount === null || discount < 0 || discount > 100)
    errors.discount = t("catalog.productForm.validate.discountNumber");
  if (!surchargeFitsVat(draft.vatRate, draft.surchargeRate))
    errors.surcharge = t("catalog.productForm.validate.surchargeType");
  if (draft.cost.trim() && parseDecimal(draft.cost) === null) errors.cost = t("catalog.productForm.validate.message");
  if (!surchargeFitsVat(draft.costVatRate, draft.costSurchargeRate))
    errors.costSurcharge = t("catalog.productForm.validate.surchargeType");
  if (draft.stockEnabled) {
    if (isNew && parseDecimal(draft.initialStock || "0") === null)
      errors.initialStock = t("catalog.productForm.validate.numberUnits");
    if (draft.alarmOn && (!draft.minUnits.trim() || parseDecimal(draft.minUnits) === null))
      errors.minUnits = t("catalog.productForm.validate.units");
  }
  return errors;
}

function fromDraft(draft: Draft, id: string): Product {
  return {
    id,
    familyId: draft.familyId,
    name: draft.name.trim(),
    description: draft.description.trim(),
    privateNotes: draft.privateNotes.trim(),
    unit: isCatalogUnit(draft.unit) ? draft.unit : null,
    tags: draft.tags,
    active: draft.active,
    sku: draft.sku.trim(),
    supplierRef: draft.supplierRef.trim(),
    price: parseDecimal(draft.price) ?? 0,
    discount: (parseDecimal(draft.discount || "0") ?? 0) / 100,
    vatRate: draft.vatRate,
    surchargeRate: draft.surchargeRate,
    cost: draft.cost.trim() ? parseDecimal(draft.cost) : null,
    costVatRate: draft.costVatRate,
    costSurchargeRate: draft.costSurchargeRate,
    custom: draft.custom.map((c) => c.trim()) as Product["custom"],
    stock: draft.stockEnabled
      ? {
          allowWithoutStock: draft.allowWithoutStock,
          alarm: draft.alarmOn ? { minUnits: parseDecimal(draft.minUnits) ?? 0 } : null,
        }
      : null,
  };
}

export function ProductFormPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const [params] = useSearchParams();
  const existing = id ? catalogStore.get().products.find((p) => p.id === id) : undefined;

  if (id && !existing)
    return (
      <Page>
        <PageHeader
          title={t("catalog.productForm.productFormPage.title")}
          description={t("catalog.productForm.productFormPage.product")}
        />
        <Link to={PRODUCTS_PATH} className={cn(buttonVariants({ variant: "secondary" }), "self-start")}>
          {t("catalog.productForm.productFormPage.back")}
        </Link>
      </Page>
    );

  const source = !existing ? catalogStore.get().products.find((p) => p.id === params.get("desde")) : undefined;
  const justSaved = !existing ? catalogStore.get().products.find((p) => p.id === params.get("creado")) : undefined;
  return (
    <ProductForm key={existing?.id ?? params.toString()} existing={existing} source={source} justSaved={justSaved} />
  );
}

function ProductForm({ existing, source, justSaved }: { existing?: Product; source?: Product; justSaved?: Product }) {
  const navigate = useNavigate();
  const { families, movements, settings } = useCatalog();
  const [draft, setDraft] = useState<Draft>(() => {
    const base = toDraft(existing ?? source);
    // A copy can't share the code, which must be unique
    return source ? { ...base, sku: "" } : base;
  });
  const [choosingFamily, setChoosingFamily] = useState(false);
  const [advancedSale, setAdvancedSale] = useState(() => draft.surchargeRate !== 0);
  const [advancedCost, setAdvancedCost] = useState(() => draft.costSurchargeRate !== 0);
  const isNew = !existing;
  // Turning stock control on for an existing product also asks for its stock
  const asksInitialStock = isNew || !existing.stock;
  const { t } = useTranslation();
  const formErrors = useFormErrors<ErrorKey>({
    name: t("formErrors.fields.name"),
    sku: t("formErrors.fields.sku"),
    price: t("formErrors.fields.price"),
    discount: t("formErrors.fields.discount"),
    surcharge: t("formErrors.fields.surcharge"),
    cost: t("formErrors.fields.cost"),
    costSurcharge: t("formErrors.fields.costSurcharge"),
    initialStock: t("formErrors.fields.initialStock"),
    minUnits: t("formErrors.fields.minUnits"),
  });
  // After a failed save, the save's own check keeps the errors it found up to date
  const errors = formErrors.current(() => validate(draft, existing?.id, asksInitialStock));

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }));
  };

  const save = (another = false) => {
    if (!formErrors.passes(validate(draft, existing?.id, asksInitialStock))) return;
    const product = fromDraft(draft, existing?.id ?? newId());
    const initial = parseDecimal(draft.initialStock || "0") ?? 0;
    if (existing) catalogStore.updateProduct(existing.id, product, initial);
    else catalogStore.addProduct(product, initial);
    if (another) {
      navigate(`${NEW_PRODUCT_PATH}?creado=${product.id}`);
      scrollPageTo(0);
    } else navigate(PRODUCTS_PATH);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    save();
  };

  const sale = priceBreakdown(parseDecimal(draft.price) ?? 0, {
    discount: (parseDecimal(draft.discount || "0") ?? 0) / 100,
    vatRate: draft.vatRate,
    surchargeRate: advancedSale ? draft.surchargeRate : 0,
  });
  const cost = priceBreakdown(parseDecimal(draft.cost) ?? 0, {
    vatRate: draft.costVatRate,
    surchargeRate: advancedCost ? draft.costSurchargeRate : 0,
  });
  const family = familyLabel(families, draft.familyId);

  const actions = (className?: string) => (
    <div className={cn("flex gap-2.5", className)}>
      {existing ? (
        <Button type="submit" className="flex-1 lg:flex-none">
          {t("common.saveChanges")}
        </Button>
      ) : (
        <div className="flex flex-1 lg:flex-none">
          <Button type="submit" className="flex-1 rounded-r-none lg:flex-none">
            {t("catalog.productForm.actions.createProduct")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("catalog.productForm.actions.methodsCreate")}
              className={cn(
                buttonVariants({ size: "lg" }),
                "rounded-l-none border-l border-primary-foreground/25 px-2.5",
              )}
            >
              <ChevronDown aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => save(true)}>
                <FilePlus2 aria-hidden="true" />
                {t("catalog.productForm.actions.createAdd")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );

  const advancedToggle = (open: boolean, toggle: () => void) => (
    <Button variant="secondary" size="sm" aria-pressed={open} onClick={toggle}>
      <ChevronDown className={cn("transition-transform duration-200", open && "rotate-180")} aria-hidden="true" />
      {open ? t("catalog.productForm.advancedToggle.action") : t("catalog.productForm.advancedToggle.action2")}
    </Button>
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <form noValidate onSubmit={submit}>
        <Page>
          <PageHeader
            title={
              <span className="block truncate">
                {existing ? t("catalog.productForm.editProductService") : t("catalog.productForm.newProductService")}
              </span>
            }
            description={existing && <span className="block truncate">{existing.name}</span>}
            back={<BackLink to={PRODUCTS_PATH} label={t("catalog.productForm.back")} />}
            actions={actions("hidden lg:flex")}
          />

          {justSaved && !source && (
            <Notice role="status" tone="success">
              {t("catalog.productForm.productCreatedAdd", { name: justSaved.name })}
            </Notice>
          )}
          {source && <Notice>{t("catalog.productForm.name", { name: source.name })}</Notice>}

          <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
            <Section title={t("catalog.productForm.informationProduct")} index={1}>
              <div className="flex flex-col gap-1.5">
                <span className="field-label">{t("catalog.productForm.familyPath")}</span>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  {family ? (
                    <span className="flex items-center gap-1 rounded-full bg-accent py-1 pr-1 pl-3 text-sm font-medium">
                      {family}
                      <button
                        type="button"
                        aria-label={t("catalog.productForm.removeFamily")}
                        onClick={() => set("familyId", null)}
                        className="flex size-5 cursor-pointer items-center justify-center rounded-full border-0 bg-transparent p-0 text-muted-foreground hover:bg-muted-strong hover:text-foreground"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </span>
                  ) : (
                    <span className="text-sm text-muted-foreground italic">{t("catalog.productForm.family")}</span>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setChoosingFamily(true)}>
                    <FolderTree strokeWidth={1.8} aria-hidden="true" />
                    {family ? t("catalog.productForm.change") : t("catalog.productForm.selectFamily")}
                  </Button>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 @5xl:grid-cols-3">
                <Field label={t("common.name")} required name="name" error={errors.name}>
                  {(p) => (
                    <Input
                      {...p}
                      autoFocus={isNew}
                      placeholder={t("catalog.productForm.placeholder")}
                      value={draft.name}
                      onChange={(e) => set("name", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t("common.description")}>
                  {(p) => (
                    <Textarea
                      {...p}
                      rows={2}
                      value={draft.description}
                      onChange={(e) => set("description", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t("catalog.productForm.notes")} help={t("catalog.productForm.invoiceHelp")}>
                  {(p) => (
                    <Textarea
                      {...p}
                      rows={2}
                      value={draft.privateNotes}
                      onChange={(e) => set("privateNotes", e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t("catalog.productForm.typeUnit")}>
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={draft.unit}
                      onChange={(v) => set("unit", v)}
                      groups={[{ options: UNIT_OPTIONS }]}
                    />
                  )}
                </Field>
                <TagsField tags={draft.tags} onChange={(tags) => set("tags", tags)} />
              </div>
              <CheckField
                label={t("catalog.productForm.product")}
                hint={t("catalog.productForm.productsHint")}
                checked={draft.active}
                onChange={(v) => set("active", v)}
              />
            </Section>

            <Section title={t("catalog.productForm.title")} index={2}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t("catalog.productForm.codeProduct")}
                  name="sku"
                  error={errors.sku}
                  help={t("catalog.productForm.codeProductHelp")}
                >
                  {(p) => (
                    <Input
                      {...p}
                      value={draft.sku}
                      onChange={(e) => set("sku", e.target.value)}
                      className="tabular-nums"
                    />
                  )}
                </Field>
                <Field
                  label={t("catalog.productForm.referenceSupplier")}
                  help={t("catalog.productForm.codeProductSupplierHelp")}
                >
                  {(p) => (
                    <Input
                      {...p}
                      value={draft.supplierRef}
                      onChange={(e) => set("supplierRef", e.target.value)}
                      className="tabular-nums"
                    />
                  )}
                </Field>
              </div>
            </Section>

            <Section
              title={t("catalog.productForm.priceSale")}
              index={3}
              action={advancedToggle(advancedSale, () => {
                if (advancedSale) set("surchargeRate", 0);
                setAdvancedSale((a) => !a);
              })}
            >
              <div className={cn("grid gap-4 sm:grid-cols-2", advancedSale ? "@5xl:grid-cols-4" : "@5xl:grid-cols-3")}>
                <Field label={t("catalog.productForm.priceBase")} required name="price" error={errors.price}>
                  {(p) => <MoneyInput {...p} value={draft.price} onChange={(v) => set("price", v)} />}
                </Field>
                <Field
                  label={t("catalog.productForm.percentageDiscount")}
                  name="discount"
                  error={errors.discount}
                  help={t("catalog.productForm.discountAddHelp")}
                >
                  {(p) => (
                    <PercentInput {...p} value={draft.discount} placeholder="0" onChange={(v) => set("discount", v)} />
                  )}
                </Field>
                <Field label={t("catalog.productForm.percentageVat")} required help={defaultHelp()}>
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={String(draft.vatRate)}
                      onChange={(v) => set("vatRate", Number(v))}
                      groups={[{ options: VAT_RATE_OPTIONS }]}
                    />
                  )}
                </Field>
                {advancedSale && (
                  <Field
                    label={t("catalog.productForm.percentage")}
                    name="surcharge"
                    error={errors.surcharge}
                    help={defaultHelp()}
                  >
                    {(p) => (
                      <GroupedSelect
                        {...p}
                        value={String(draft.surchargeRate)}
                        onChange={(v) => set("surchargeRate", Number(v))}
                        groups={[{ options: SURCHARGE_OPTIONS }]}
                      />
                    )}
                  </Field>
                )}
              </div>
              <Breakdown
                rows={[
                  [t("catalog.productForm.discountedPrice"), sale.base],
                  ["IVA", sale.vat],
                  ...(advancedSale ? [["RE", sale.surcharge] as [string, Cents]] : []),
                ]}
                total={["P.V.P.", sale.total]}
              />
            </Section>

            <Section
              title={t("catalog.productForm.title2")}
              index={4}
              action={advancedToggle(advancedCost, () => {
                if (advancedCost) set("costSurchargeRate", 0);
                setAdvancedCost((a) => !a);
              })}
            >
              <div className={cn("grid gap-4 sm:grid-cols-2", advancedCost ? "@5xl:grid-cols-3" : "@5xl:grid-cols-2")}>
                <Field
                  label={t("catalog.productForm.base")}
                  name="cost"
                  error={errors.cost}
                  help={t("catalog.productForm.productHelp")}
                >
                  {(p) => <MoneyInput {...p} value={draft.cost} onChange={(v) => set("cost", v)} />}
                </Field>
                <Field
                  label={t("catalog.productForm.percentageVat")}
                  required
                  help={t("catalog.productForm.addProductHelp")}
                >
                  {(p) => (
                    <GroupedSelect
                      {...p}
                      value={String(draft.costVatRate)}
                      onChange={(v) => set("costVatRate", Number(v))}
                      groups={[{ options: VAT_RATE_OPTIONS }]}
                    />
                  )}
                </Field>
                {advancedCost && (
                  <Field label={t("catalog.productForm.percentage")} name="costSurcharge" error={errors.costSurcharge}>
                    {(p) => (
                      <GroupedSelect
                        {...p}
                        value={String(draft.costSurchargeRate)}
                        onChange={(v) => set("costSurchargeRate", Number(v))}
                        groups={[{ options: SURCHARGE_OPTIONS }]}
                      />
                    )}
                  </Field>
                )}
              </div>
              <Breakdown
                rows={[["IVA", cost.vat], ...(advancedCost ? [["RE", cost.surcharge] as [string, Cents]] : [])]}
                total={[t("common.total"), cost.total]}
                extra={
                  draft.cost.trim() && sale.base > 0 ? (
                    <>
                      <dt className="text-muted-foreground">{t("catalog.productForm.margin")}</dt>
                      <dd className="m-0 text-right amount">
                        {formatEUR(cents(sale.base - cost.base))}
                        <span className="ml-1.5 text-muted-foreground">
                          ({Math.round(((sale.base - cost.base) / sale.base) * 100)} %)
                        </span>
                      </dd>
                    </>
                  ) : null
                }
              />
            </Section>

            <Section title={t("catalog.productForm.fields")} index={5} defaultOpen={draft.custom.some(Boolean)}>
              <div className="grid gap-4 sm:grid-cols-2">
                {settings.customFieldNames.map((label, i) => (
                  <Field key={i} label={label}>
                    {(p) => (
                      <Input
                        {...p}
                        value={draft.custom[i]}
                        onChange={(e) => {
                          const custom = [...draft.custom] as Draft["custom"];
                          custom[i] = e.target.value;
                          set("custom", custom);
                        }}
                      />
                    )}
                  </Field>
                ))}
              </div>
              <p className="m-0 text-sm text-muted-foreground">
                {t("catalog.productForm.description")}
                <SettingsLink
                  from={t("catalog.productForm.backLabel")}
                  to={CATALOG_SETTINGS_PATH}
                  className="font-medium text-primary no-underline hover:text-primary-hover"
                >
                  {t("catalog.productForm.settings")}
                </SettingsLink>
                .
              </p>
            </Section>

            <Section title={t("catalog.productForm.stock")} index={6}>
              <CheckField
                label={t("catalog.productForm.enableStock")}
                hint={t("catalog.productForm.accountUnitsHint")}
                checked={draft.stockEnabled}
                onChange={(v) => set("stockEnabled", v)}
              />
              {draft.stockEnabled && (
                <div className="flex animate-fade-in flex-col gap-4 border-t border-divider pt-4">
                  {!rulesActive(settings.rules) && (
                    <Notice tone="warning">
                      <p className="m-0">
                        {t("catalog.productForm.stock2")}
                        <SettingsLink
                          from={t("catalog.productForm.backLabel")}
                          to={CATALOG_SETTINGS_PATH}
                          className={buttonVariants({ variant: "link" })}
                        >
                          {t("catalog.productForm.settings")}
                        </SettingsLink>
                        .
                      </p>
                    </Notice>
                  )}
                  {asksInitialStock ? (
                    <Field
                      label={t("catalog.productForm.stock3")}
                      name="initialStock"
                      error={errors.initialStock}
                      className="max-w-xs"
                    >
                      {(p) => (
                        <div className="flex items-center gap-2">
                          <Input
                            {...p}
                            inputMode="decimal"
                            value={draft.initialStock}
                            placeholder="0"
                            onChange={(e) => set("initialStock", e.target.value)}
                            className="text-right amount"
                          />
                          <span className="text-sm text-muted-foreground">
                            {isCatalogUnit(draft.unit) ? draft.unit : "unidades"}
                          </span>
                        </div>
                      )}
                    </Field>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="field-label">{t("catalog.productForm.stock4")}</span>
                      <span className="amount text-lg font-semibold">
                        {formatQuantity(stockOf(movements, existing!.id))}
                      </span>
                      <Link
                        to={`${STOCK_PATH}?producto=${existing!.id}`}
                        className={buttonVariants({ variant: "secondary", size: "sm" })}
                      >
                        {t("navigation.labels.adjustStock")}
                      </Link>
                    </div>
                  )}
                  <CheckField
                    label={t("catalog.productForm.withoutStock")}
                    checked={draft.allowWithoutStock}
                    onChange={(v) => set("allowWithoutStock", v)}
                  />
                  <CheckField
                    label={t("catalog.productForm.stock5")}
                    help={t("catalog.productForm.stockUnitsHelp")}
                    checked={draft.alarmOn}
                    onChange={(v) => set("alarmOn", v)}
                  />
                  {draft.alarmOn && (
                    <div className="flex animate-fade-in flex-col gap-3 rounded-xl bg-muted p-4">
                      <Field
                        label={t("catalog.productForm.label")}
                        required
                        name="minUnits"
                        error={errors.minUnits}
                        className="max-w-xs"
                      >
                        {(p) => (
                          <div className="flex items-center gap-2">
                            <Input
                              {...p}
                              inputMode="decimal"
                              value={draft.minUnits}
                              onChange={(e) => set("minUnits", e.target.value)}
                              className="text-right amount"
                            />
                            <span className="text-sm text-muted-foreground">{t("catalog.productForm.units")}</span>
                          </div>
                        )}
                      </Field>
                    </div>
                  )}
                </div>
              )}
            </Section>
          </div>

          {actions("lg:hidden")}
          {formErrors.render(errors)}
        </Page>
      </form>

      <FamilyDialog
        open={choosingFamily}
        onOpenChange={setChoosingFamily}
        value={draft.familyId}
        onSelect={(familyId) => set("familyId", familyId)}
      />
    </TooltipProvider>
  );
}

function MoneyInput({
  value,
  onChange,
  ...props
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}) {
  return (
    <span className="relative flex items-center">
      <Input
        {...props}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-8 text-right amount"
      />
      <span className="pointer-events-none absolute right-3 text-sm text-muted-foreground" aria-hidden="true">
        €
      </span>
    </span>
  );
}

function Breakdown({ rows, total, extra }: { rows: [string, Cents][]; total: [string, Cents]; extra?: ReactNode }) {
  return (
    <dl className="m-0 grid max-w-72 grid-cols-[auto_1fr] gap-x-6 gap-y-1 rounded-lg bg-muted px-4 py-3 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="m-0 text-right amount">{formatEUR(value)}</dd>
        </div>
      ))}
      <dt className="border-t border-divider pt-1 font-semibold">{total[0]}</dt>
      <dd className="m-0 border-t border-divider pt-1 text-right amount font-semibold">{formatEUR(total[1])}</dd>
      {extra}
    </dl>
  );
}
