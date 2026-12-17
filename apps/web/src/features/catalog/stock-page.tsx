import { useTranslation, Trans } from "react-i18next";
import { useMemo, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { ExternalLink, Plus, Trash2, X } from "lucide-react";
import {
  familyWithDescendants,
  stockOf,
  withStockAfter,
  type StockMovement,
  type StockReason,
} from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { Input, SearchField, Textarea } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { table } from "@cuentalibre/ui/lib/table";
import { HelpTip, Page, PageHeader, Toolbar } from "@/components/page";
import { Field, GroupedSelect } from "@/features/sales/form-fields";
import { FiltersButton, FiltersSheet, EmptyState, SortHeader } from "@/features/sales/list-parts";
import { KINDS } from "@/features/sales/sales-model";
import { parseDecimal } from "@/lib/format";
import {
  MANUAL_REASONS,
  MOVEMENT_FILTERS,
  REASONS,
  familyLabel,
  formatQuantity,
  movementType,
  productPath,
} from "./catalog-model";
import { catalogStore, useCatalog } from "./catalog-store";

const ALL = "all";

interface Filters {
  product: string;
  family: string;
  sku: string;
  qtyFrom: string;
  qtyTo: string;
  dateFrom: string;
  dateTo: string;
  type: string;
}

const NO_FILTERS: Filters = {
  product: ALL,
  family: ALL,
  sku: "",
  qtyFrom: "",
  qtyTo: "",
  dateFrom: "",
  dateTo: "",
  type: ALL,
};

const dateTime = (at: string) =>
  new Date(at).toLocaleString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export function StockPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { products, removed, families, movements } = useCatalog();
  const preset = params.get("producto");
  const [filters, setFilters] = useState<Filters>(() => (preset ? { ...NO_FILTERS, product: preset } : NO_FILTERS));
  const [showFilters, setShowFilters] = useState(false);
  const [desc, setDesc] = useState(true);
  const [creating, setCreating] = useState(() => params.get("nueva") === "1");

  const nameOf = (id: string) => products.find((p) => p.id === id) ?? removed.find((p) => p.id === id);
  const stocked = products.filter((p) => p.stock).sort((a, b) => a.name.localeCompare(b.name, "es"));

  const rows = useMemo(() => {
    const type = MOVEMENT_FILTERS.find((t) => t.value === filters.type) ?? MOVEMENT_FILTERS[0]!;
    const familyIds = filters.family === ALL ? null : familyWithDescendants(families, filters.family);
    const sku = filters.sku.trim().toLowerCase();
    const min = parseDecimal(filters.qtyFrom);
    const max = parseDecimal(filters.qtyTo);
    const all = [...products, ...removed];
    const list = withStockAfter(movements).filter((m) => {
      const p = all.find((x) => x.id === m.productId);
      const day = m.at.slice(0, 10);
      return (
        (filters.product === ALL || m.productId === filters.product) &&
        (!familyIds || (p?.familyId != null && familyIds.has(p.familyId))) &&
        (!sku || (p?.sku ?? "").toLowerCase().includes(sku)) &&
        (min === null || m.quantity >= min) &&
        (max === null || m.quantity <= max) &&
        (!filters.dateFrom || day >= filters.dateFrom) &&
        (!filters.dateTo || day <= filters.dateTo) &&
        type.test(m)
      );
    });
    return desc ? list.reverse() : list;
  }, [movements, products, removed, families, filters, desc]);

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const active = (Object.keys(NO_FILTERS) as (keyof Filters)[]).filter((k) => filters[k] !== NO_FILTERS[k]).length;

  const closeDialog = (open: boolean) => {
    setCreating(open);
    if (!open && params.has("nueva")) {
      params.delete("nueva");
      setParams(params, { replace: true, preventScrollReset: true });
    }
  };

  const remove = (m: StockMovement) => {
    if (window.confirm(t("catalog.stock.remove.deleteStockProduct"))) catalogStore.removeMovement(m.id);
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          title={t("catalog.stock.stockPage.stock")}
          inline={<HelpTip side="bottom">{t("catalog.stock.overview")}</HelpTip>}
          actions={
            <Button
              onClick={() => setCreating(true)}
              disabled={stocked.length === 0}
              className="max-lg:size-10 max-lg:px-0"
            >
              <Plus strokeWidth={2} aria-hidden="true" />
              <span className="max-lg:sr-only">{t("catalog.stock.newAdjustment")}</span>
            </Button>
          }
        />

        <section
          aria-label={t("catalog.stock.stockPage.ariaLabel")}
          className="flex animate-rise-in flex-col lg:overflow-hidden lg:surface"
          style={{ "--i": 1 } as CSSProperties}
        >
          <Toolbar>
            <GroupedSelect
              id="stock-product"
              aria-label={t("navigation.labels.product")}
              className="lg:max-w-96 lg:flex-[1_1_240px]"
              value={filters.product}
              onChange={(v) => set("product", v)}
              groups={[
                {
                  options: [
                    { value: ALL, label: t("catalog.stock.stockPage.allProducts") },
                    ...stocked.map((p) => ({ value: p.id, label: p.sku ? `${p.name} · ${p.sku}` : p.name })),
                  ],
                },
              ]}
            />
            <FiltersButton
              open={showFilters}
              controls="stock-filters"
              count={active}
              onToggle={() => setShowFilters((s) => !s)}
            />
          </Toolbar>

          <FiltersSheet open={showFilters} onOpenChange={setShowFilters} results={rows.length}>
            <div
              id="stock-filters"
              className="grid gap-3 sm:grid-cols-2 lg:animate-fade-in lg:border-y lg:border-border lg:bg-muted/50 lg:px-4 lg:py-3 @5xl:grid-cols-4 lg:[&_:is(input,button)]:text-base"
            >
              <FilterBox label={t("catalog.stock.stockPage.familyProduct")}>
                <GroupedSelect
                  id="stock-family"
                  value={filters.family}
                  onChange={(v) => set("family", v)}
                  disabled={families.length === 0}
                  groups={[
                    {
                      options: [
                        { value: ALL, label: t("common.allFeminine") },
                        ...families
                          .map((f) => ({ value: f.id, label: familyLabel(families, f.id) }))
                          .sort((a, b) => a.label.localeCompare(b.label, "es")),
                      ],
                    },
                  ]}
                />
              </FilterBox>
              <FilterBox label={t("catalog.stock.stockPage.code")}>
                <SearchField
                  value={filters.sku}
                  onChange={(e) => set("sku", e.target.value)}
                  aria-label={t("catalog.stock.stockPage.codeProduct")}
                  className="tabular-nums"
                />
              </FilterBox>
              <FilterBox label={t("catalog.stock.stockPage.typeLegal")}>
                <GroupedSelect
                  id="stock-type"
                  value={filters.type}
                  onChange={(v) => set("type", v)}
                  groups={[{ options: MOVEMENT_FILTERS.map(({ value, label }) => ({ value, label })) }]}
                />
              </FilterBox>
              <FilterBox label={t("catalog.stock.stockPage.quantity")}>
                <div className="flex items-center gap-2">
                  <Input
                    inputMode="decimal"
                    placeholder={t("catalog.stock.stockPage.placeholder")}
                    aria-label={t("catalog.stock.stockPage.quantity2")}
                    value={filters.qtyFrom}
                    onChange={(e) => set("qtyFrom", e.target.value)}
                    className="text-right amount"
                  />
                  <span className="text-muted-foreground">–</span>
                  <Input
                    inputMode="decimal"
                    placeholder={t("catalog.stock.stockPage.placeholder2")}
                    aria-label={t("catalog.stock.stockPage.quantity3")}
                    value={filters.qtyTo}
                    onChange={(e) => set("qtyTo", e.target.value)}
                    className="text-right amount"
                  />
                </div>
              </FilterBox>
              <FilterBox label={t("catalog.stock.stockPage.date")}>
                <div className="flex items-center gap-2">
                  <Input
                    type="date"
                    aria-label={t("catalog.stock.stockPage.date2")}
                    value={filters.dateFrom}
                    onChange={(e) => set("dateFrom", e.target.value)}
                  />
                  <span className="text-muted-foreground">–</span>
                  <Input
                    type="date"
                    aria-label={t("catalog.stock.stockPage.date3")}
                    value={filters.dateTo}
                    onChange={(e) => set("dateTo", e.target.value)}
                  />
                </div>
              </FilterBox>
              <Button
                variant="secondary"
                onClick={() => setFilters(NO_FILTERS)}
                className="self-end justify-self-start"
              >
                <X strokeWidth={1.8} aria-hidden="true" />
                {t("common.clearFilters")}
              </Button>
            </div>
          </FiltersSheet>

          {rows.length === 0 ? (
            <EmptyState
              message={
                active ? t("catalog.stock.stockPage.movementFilters") : t("catalog.stock.stockPage.movementsStock")
              }
              hint={
                active
                  ? t("catalog.stock.stockPage.removeFilterHint")
                  : stocked.length
                    ? t("catalog.stock.stockPage.adjustStockHint")
                    : t("catalog.stock.stockPage.stockHint")
              }
            />
          ) : (
            <>
              <div className="hidden overflow-x-auto lg:block">
                <table className="w-full min-w-[960px] border-collapse">
                  <thead>
                    <tr className={table.headRow}>
                      <th scope="col" className={table.th}>
                        {t("navigation.labels.product")}
                      </th>
                      <th scope="col" className={table.th}>
                        {t("catalog.stock.stockPage.typeLegal2")}
                      </th>
                      <th scope="col" className={table.th}>
                        {t("catalog.stock.stockPage.message")}
                      </th>
                      <th scope="col" className={cn(table.th, "text-right")}>
                        {t("catalog.stock.stockPage.quantity4")}
                      </th>
                      <th scope="col" className={cn(table.th, "text-right")}>
                        {t("catalog.stock.stockPage.stock2")}
                      </th>
                      <SortHeader
                        label={t("common.date")}
                        dir={desc ? "desc" : "asc"}
                        onClick={() => setDesc((d) => !d)}
                        className={table.th}
                      />
                      <th scope="col" className={cn(table.th, "text-center")}>
                        {t("common.actions")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((m, i) => {
                      const p = nameOf(m.productId);
                      const type = movementType(m);
                      const alive = products.some((x) => x.id === m.productId);
                      return (
                        <tr
                          key={m.id}
                          className={cn(table.row, "animate-row-in")}
                          style={{ "--i": i } as CSSProperties}
                        >
                          <td className={table.td}>
                            {alive ? (
                              <Link
                                to={productPath(m.productId)}
                                className="font-medium text-foreground no-underline hover:text-primary"
                              >
                                {p?.name}
                              </Link>
                            ) : (
                              <span className="text-muted-foreground">
                                {t("catalog.stock.stockPage.message2", {
                                  value: p?.name ?? t("catalog.stock.removedProduct"),
                                })}
                              </span>
                            )}
                            {p?.sku && (
                              <span className="block text-xs text-muted-foreground tabular-nums">{p.sku}</span>
                            )}
                          </td>
                          <td className={cn(table.td, "text-sm whitespace-nowrap")}>
                            <span className="text-muted-foreground">{type.group}/</span>
                            {type.label}
                          </td>
                          <td className={cn(table.td, "text-sm")}>
                            <MovementComment movement={m} />
                          </td>
                          <td
                            className={cn(
                              table.td,
                              "text-right amount",
                              m.quantity < 0 ? "text-destructive" : "text-success",
                            )}
                          >
                            {m.quantity > 0 ? "+" : ""}
                            {formatQuantity(m.quantity)}
                          </td>
                          <td className={cn(table.td, "text-right amount", m.stockAfter < 0 && "text-destructive")}>
                            {formatQuantity(m.stockAfter)}
                          </td>
                          <td className={cn(table.td, "text-sm whitespace-nowrap text-muted-foreground")}>
                            {dateTime(m.at)}
                          </td>
                          <td className={cn(table.td, "px-1.5 text-center first:pl-1.5 last:pr-1.5")}>
                            {m.kind === "manual" && (
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                className="hover:text-destructive"
                                aria-label={t("catalog.stock.stockPage.delete")}
                                title={t("catalog.stock.stockPage.delete")}
                                onClick={() => remove(m)}
                              >
                                <Trash2 strokeWidth={1.8} aria-hidden="true" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <ul className="m-0 flex list-none flex-col overflow-hidden surface px-4 py-0 lg:hidden">
                {rows.map((m) => {
                  const type = movementType(m);
                  return (
                    <li key={m.id} className="flex items-center gap-3 border-b border-divider py-3">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate font-medium">{nameOf(m.productId)?.name}</span>
                        {/* Without the type's group (Manual/Automático), so the date and the type fit one line */}
                        <span className="truncate text-sm text-muted-foreground">
                          <span className="tabular-nums">{dateTime(m.at)}</span> · {type.label}
                        </span>
                      </div>
                      <div className="flex flex-col items-end">
                        <span className={cn("amount", m.quantity < 0 ? "text-destructive" : "text-success")}>
                          {m.quantity > 0 ? "+" : ""}
                          {formatQuantity(m.quantity)}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {t("catalog.stock.stockPage.message3", { quantity: formatQuantity(m.stockAfter) })}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </Page>

      <Dialog open={creating} onOpenChange={closeDialog}>
        <DialogContent className="max-w-xl">
          {creating && (
            <RegularizationForm
              initialProduct={stocked.some((p) => p.id === preset) ? preset! : (stocked[0]?.id ?? "")}
              onDone={() => closeDialog(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}

function FilterBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="field-label">{label}</span>
      {children}
    </div>
  );
}

function MovementComment({ movement }: { movement: StockMovement }) {
  const { t } = useTranslation();
  const text = movement.comments ?? "";
  if (movement.documentId && (movement.kind === "invoice" || movement.kind === "deliveryNote")) {
    const path = movement.kind === "invoice" ? KINDS.invoice.path : KINDS.deliveryNote.path;
    return (
      <Link
        to={`${path}/${movement.documentId}`}
        className="inline-flex items-center gap-1 text-foreground no-underline hover:text-primary"
      >
        {text || t("catalog.stock.movementComment.viewDocument")}
        <ExternalLink className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
      </Link>
    );
  }
  return text ? <span>{text}</span> : <span className="text-muted-foreground">—</span>;
}

function RegularizationForm({ initialProduct, onDone }: { initialProduct: string; onDone: () => void }) {
  const { t } = useTranslation();
  const { products, movements } = useCatalog();
  const [productId, setProductId] = useState(initialProduct);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState<StockReason>("undefined");
  const [comments, setComments] = useState("");
  const [error, setError] = useState<string | null>(null);

  const stocked = products.filter((p) => p.stock).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const product = stocked.find((p) => p.id === productId);
  const current = product ? stockOf(movements, product.id) : 0;
  const qty = parseDecimal(quantity);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!product) return setError(t("catalog.stock.submit.product"));
    if (qty === null || qty === 0) return setError(t("catalog.stock.submit.units"));
    catalogStore.regularize(product.id, qty, reason, comments);
    onDone();
  };

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-4">
      <DialogTitle>{t("catalog.stock.regularizationForm.newStock")}</DialogTitle>
      <DialogDescription>{t("catalog.stock.regularizationForm.stockProduct")}</DialogDescription>
      <Field label={t("navigation.labels.product")} required>
        {(p) => (
          <GroupedSelect
            {...p}
            value={productId}
            onChange={setProductId}
            groups={[
              { options: stocked.map((x) => ({ value: x.id, label: x.sku ? `${x.name} · ${x.sku}` : x.name })) },
            ]}
          />
        )}
      </Field>
      {product && (
        <p className="m-0 text-sm text-muted-foreground">
          <Trans
            t={t}
            i18nKey="catalog.stock.regularizationForm.stock"
            values={{ quantity: formatQuantity(current) }}
            components={{ span: <span className="amount font-medium text-foreground" /> }}
          />
          {product.unit && ` ${product.unit}`}
          {qty !== null && qty !== 0 && (
            <>
              <Trans
                t={t}
                i18nKey="catalog.stock.regularizationForm.description"
                values={{ quantity: formatQuantity(current + qty) }}
                components={{
                  span: (
                    <span
                      className={cn("amount font-medium", current + qty < 0 ? "text-destructive" : "text-foreground")}
                    />
                  ),
                }}
              />
            </>
          )}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={t("catalog.stock.regularizationForm.quantityAdjust")}
          required
          error={error ?? undefined}
          hint={t("catalog.stock.regularizationForm.addStockHint")}
        >
          {(p) => (
            <Input
              {...p}
              autoFocus
              inputMode="decimal"
              value={quantity}
              placeholder="-5"
              onChange={(e) => {
                setQuantity(e.target.value);
                setError(null);
              }}
              className="text-right amount"
            />
          )}
        </Field>
        <Field label={t("catalog.stock.regularizationForm.legal")}>
          {(p) => (
            <GroupedSelect
              {...p}
              value={reason}
              onChange={(v) => setReason(v as StockReason)}
              groups={[{ options: MANUAL_REASONS.map((r) => ({ value: r, label: REASONS[r] })) }]}
            />
          )}
        </Field>
      </div>
      <Field label={t("catalog.stock.regularizationForm.label")}>
        {(p) => <Textarea {...p} rows={3} value={comments} onChange={(e) => setComments(e.target.value)} />}
      </Field>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit">{t("common.save")}</Button>
      </DialogFooter>
    </form>
  );
}
