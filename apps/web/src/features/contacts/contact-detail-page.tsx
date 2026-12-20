import { ClientCollections } from "./client-collections";
import { clientTypeLabel } from "@/features/contacts/client-type";
import { dateLabels } from "@/i18n/dates";
import { t } from "@/i18n";
import { useTranslation, Trans } from "react-i18next";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { ExternalLink, MapPin, MoreHorizontal, Pencil } from "lucide-react";
import {
  cents,
  checkTaxId,
  countryOf,
  defaultPeriod,
  formatIban,
  isOtherEuCountry,
  periodMonths,
  type Period,
} from "@cuentalibre/core";
import type { Contact, ContactRole } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { DropdownMenuTrigger } from "@cuentalibre/ui/components/dropdown-menu";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { BackLink, HelpTip, Notice, Page, PageHeader } from "@/components/page";
import { PeriodSelect } from "@/components/period-select";
import { useExpenses } from "@/features/purchases/expenses-store";
import { ReceiptDrop } from "@/features/purchases/form-parts";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { LANGUAGES, NUMBER_FORMATS } from "@/features/sales/invoice-locale";
import { ActionsMenu, EmptyState } from "@/features/sales/list-parts";
import { WITHHOLDING_GROUPS } from "@/features/sales/sales-model";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { formatDate, periodCode } from "@/lib/format";
import { useAvailableYears } from "@/lib/use-available-years";
import { paymentMethodName } from "@/features/settings/settings-model";
import { TagChip } from "@/features/settings/tag-chip";
import { filesAreStored } from "@/data/files";
import { ContactNotFound } from "./contact-form-page";
import {
  ACTIVITY_KIND_LABELS,
  contactActivity,
  summarizeActivity,
  type ActivityKind,
  type ActivityRow,
  type ActivitySummary,
} from "./contacts-activity";
import { useCustomFieldLabels } from "./contact-settings-store";
import { TagsDialog, useContactActions } from "./contacts-list-page";
import { ROLES, contactPath, editContactPath, formatAddress } from "./contacts-model";
import { contactsStore, useContacts } from "./contacts-store";
import { ViesStatus } from "./vies-field";

type Tab = "ficha" | "documentos" | "facturacion" | "adjuntos";

export function ContactDetailPage({ role }: { role: ContactRole }) {
  const { id = "" } = useParams();
  // Subscribe so edits from dialogs (tags, attachments) show at once
  const contact = useContacts(role).find((c) => c.id === id);
  if (!contact) return <ContactNotFound role={role} />;
  return <ContactSheet key={contact.id} role={role} contact={contact} />;
}

function ContactSheet({ role, contact }: { role: ContactRole; contact: Contact }) {
  const { t } = useTranslation();
  const config = ROLES[role];
  const today = useMemo(() => new Date(), []);
  const [params, setParams] = useSearchParams();
  const tab =
    (["ficha", "documentos", "facturacion", "adjuntos"] as const).find((t) => t === params.get("pestana")) ?? "ficha";
  const [tagging, setTagging] = useState<Contact | null>(null);

  const sales = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const activity = useMemo(
    () => contactActivity(role, contact.id, { sales, purchases, expenses }, today),
    [role, contact.id, sales, purchases, expenses, today],
  );
  const { newDocument, groups } = useContactActions(role, contact, activity.length, setTagging);

  // The same tax ID in the other list: a client who is also a supplier
  const twin = contactsStore
    .all(config.opposite)
    .find((c) => c.taxId.replace(/^ES/, "") === contact.taxId.replace(/^ES/, ""));

  // Phones get a segmented control with the short labels, so all four sections fit on one line
  const tabs: { value: Tab; label: string; short: string; count?: number }[] = [
    {
      value: "ficha",
      label: t("contacts.contactDetail.tabs.fichaLabel"),
      short: t("contacts.contactDetail.tabs.fichaShort"),
    },
    {
      value: "documentos",
      label: t("contacts.contactDetail.tabs.documentosLabel"),
      short: t("contacts.contactDetail.tabs.documentosLabel"),
      count: activity.length,
    },
    {
      value: "facturacion",
      label: t("contacts.contactDetail.tabs.facturacionLabel"),
      short: t("navigation.labels.reports"),
    },
    {
      value: "adjuntos",
      label: t("contacts.contactDetail.tabs.adjuntosLabel"),
      short: t("contacts.contactDetail.tabs.adjuntosShort"),
      count: contact.attachments?.length ?? 0,
    },
  ];
  const selectTab = (value: Tab) =>
    setParams(
      (p) => {
        if (value === "ficha") p.delete("pestana");
        else p.set("pestana", value);
        return p;
      },
      { replace: true, preventScrollReset: true },
    );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          eyebrow={<span className="text-sm text-muted-foreground">{config.singular}</span>}
          title={<span className="block truncate">{contact.name}</span>}
          back={
            <BackLink
              to={config.path}
              label={t("contacts.contactDetail.contactSheet.back", { lowerCase: config.title.toLowerCase() })}
            />
          }
          actionsClassName="max-sm:w-full max-sm:flex-nowrap max-sm:*:not-first:flex-1"
          actions={
            <>
              <ActionsMenu
                groups={groups}
                trigger={
                  <DropdownMenuTrigger asChild>
                    <Button variant="secondary" size="icon" aria-label={t("common.moreActions")}>
                      <MoreHorizontal strokeWidth={1.8} aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                }
              />
              {/* Phones reach it through the ⋯ menu, which lists it too */}
              <Button variant="secondary" className="max-sm:hidden" onClick={newDocument.run}>
                {newDocument.label}
              </Button>
              <Link to={editContactPath(role, contact.id)} className={buttonVariants()}>
                <Pencil strokeWidth={1.8} aria-hidden="true" />
                {t("common.edit")}
              </Link>
            </>
          }
        />

        {twin && (
          <Notice>
            <Trans
              t={t}
              i18nKey="contacts.contactDetail.contactSheet.view"
              values={{ lowerCase: ROLES[config.opposite].singular.toLowerCase() }}
              components={{
                action: (
                  <Link to={contactPath(config.opposite, twin.id)} className={buttonVariants({ variant: "link" })} />
                ),
              }}
            />
          </Notice>
        )}

        <div
          role="tablist"
          aria-label={t("contacts.contactDetail.contactSheet.ariaLabel")}
          className="flex gap-1 overflow-x-auto border-b border-border max-sm:hidden"
        >
          {tabs.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              id={`tab-${t.value}`}
              aria-selected={tab === t.value}
              aria-controls={`panel-${t.value}`}
              onClick={() => selectTab(t.value)}
              className={cn(
                "-mb-px flex h-10 shrink-0 cursor-pointer items-center gap-2 border-0 border-b-2 border-transparent bg-transparent px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors duration-150 hover:text-foreground",
                tab === t.value && "border-primary text-foreground",
              )}
            >
              {t.label}
              {!!t.count && (
                <span className="rounded-sm bg-muted px-1.5 text-2xs leading-5 font-semibold text-muted-foreground">
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        <SegmentedControl
          label={t("contacts.contactDetail.contactSheet.ariaLabel")}
          value={tab}
          onChange={selectTab}
          options={tabs.map((t) => ({ value: t.value, label: t.short }))}
          className="sm:hidden [&>button]:flex-1 [&>button]:px-2"
        />

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex flex-col gap-4">
          {tab === "ficha" && <BasicInfo role={role} contact={contact} />}
          {tab === "documentos" && <Documents role={role} rows={activity} />}
          {tab === "facturacion" && role === "client" && (
            <ClientCollections sales={sales} clientId={contact.id} today={today} />
          )}
          {tab === "facturacion" && <Billing role={role} rows={activity} today={today} />}
          {tab === "adjuntos" && (
            <ReceiptDrop
              attachments={contact.attachments ?? []}
              onChange={(a) => contactsStore.update(role, contact.id, { attachments: a.length ? a : undefined })}
              label={t("contacts.contactDetail.contactSheet.documentsAttachments")}
              pickLabel={t("contacts.attachments.attach")}
              prompt={t("contacts.attachments.drop")}
              note={filesAreStored() ? t("contacts.attachments.formats") : t("common.filesSessionOnly")}
              accept=""
            />
          )}
        </div>
      </Page>
      <TagsDialog role={role} contact={tagging} onClose={() => setTagging(null)} />
    </TooltipProvider>
  );
}

function InfoCard({
  title,
  index,
  children,
  className,
}: {
  title: string;
  index: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn("flex animate-rise-in flex-col gap-3 surface p-5 text-card-foreground", className)}
      style={{ "--i": index } as CSSProperties}
    >
      <h2 className="m-0 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="m-0 grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="m-0 min-w-0 break-words">{value || <span className="text-muted-foreground">—</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

const TAX_ID_KIND = {
  get nif() {
    return t("common.taxId");
  },
  nie: "NIE",
  cif: "CIF",
  get foreign() {
    return t("contacts.contactDetail.taxIdForeign");
  },
} as const;
const withholdingLabel = new Map(WITHHOLDING_GROUPS.flatMap((g) => g.options.map((o) => [o.value, o])));

function BasicInfo({ role, contact }: { role: ContactRole; contact: Contact }) {
  const { t } = useTranslation();
  const country = countryOf(contact);
  const check = checkTaxId(contact.taxId, country);
  const address = formatAddress(contact);
  const customLabels = useCustomFieldLabels();
  const language = LANGUAGES.find((l) => l.value === contact.language)?.label;
  const numberFormat = contact.language
    ? NUMBER_FORMATS[contact.language]?.find((f) => f.value === contact.numberFormat)?.label
    : undefined;
  const e = contact.eInvoice;
  const tel = (n?: string) =>
    n ? (
      <a href={`tel:${n.replace(/\s/g, "")}`} className="text-foreground no-underline hover:text-primary">
        {n}
      </a>
    ) : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <InfoCard title={t("contacts.contactDetail.basicInfo.details")} index={0}>
        <Rows
          rows={[
            [t("settings.business.businessPage.legal"), contact.name],
            [
              t("common.taxId"),
              <span className="flex flex-wrap items-center gap-2">
                <span className="tabular-nums">{contact.taxId}</span>
                {check.valid ? (
                  <Badge tone="neutral">{TAX_ID_KIND[check.kind]}</Badge>
                ) : (
                  <Badge tone="danger">{t("contacts.contactDetail.invalid")}</Badge>
                )}
              </span>,
            ],
            ...(role === "client"
              ? [[t("contacts.clientType.label"), clientTypeLabel(contact.clientType)] as [string, ReactNode]]
              : []),
            [t("common.country"), country],
            ...(isOtherEuCountry(country)
              ? ([
                  [t("contacts.contactDetail.basicInfo.intraEuOperator"), <ViesStatus role={role} contact={contact} />],
                ] as [string, ReactNode][])
              : []),
          ]}
        />
      </InfoCard>

      <InfoCard title={t("common.address")} index={1}>
        <Rows
          rows={[
            [t("common.address"), contact.address],
            [t("common.postalCode"), contact.postalCode],
            [t("common.city"), contact.city],
            [t("common.province"), contact.province],
            [t("common.country"), country],
          ]}
        />
        {(contact.address || contact.city) && (
          <a
            href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "self-start")}
          >
            <MapPin strokeWidth={1.8} aria-hidden="true" />
            {t("contacts.contactDetail.basicInfo.view")}
          </a>
        )}
      </InfoCard>

      <InfoCard title={t("contacts.contactDetail.basicInfo.detailsContact")} index={2}>
        <Rows
          rows={[
            [
              t("common.email"),
              contact.email && (
                <a href={`mailto:${contact.email}`} className="text-foreground no-underline hover:text-primary">
                  {contact.email}
                </a>
              ),
            ],
            [t("common.phone"), tel(contact.phone)],
            [t("contacts.contactForm.label"), tel(contact.mobile)],
            [t("contacts.contactForm.label2"), contact.fax],
            [
              t("contacts.contactForm.label3"),
              contact.website && (
                <a
                  href={/^https?:\/\//.test(contact.website) ? contact.website : `https://${contact.website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-foreground no-underline hover:text-primary"
                >
                  {contact.website}
                  <ExternalLink className="size-3.5" strokeWidth={1.8} aria-hidden="true" />
                </a>
              ),
            ],
          ]}
        />
      </InfoCard>

      <InfoCard title={t("contacts.contactDetail.basicInfo.default")} index={3}>
        <Rows
          rows={[
            [
              t("contacts.contactForm.discount"),
              contact.discount ? <span className="amount">{contact.discount} %</span> : null,
            ],
            [t("common.withholding"), contact.withholding && withholdingLabel.get(contact.withholding)?.label],
            [
              role === "client" ? t("contacts.contactForm.methodCollection") : t("contacts.contactForm.methodPayment"),
              contact.paymentMethodId && paymentMethodName(contact.paymentMethodId),
            ],
            ...(role === "client"
              ? ([
                  [
                    t("sales.formFields.localeFields.language"),
                    language ?? t("contacts.contactDetail.basicInfo.documentDefault"),
                  ],
                  [
                    t("sales.formFields.localeFields.format"),
                    numberFormat ?? t("contacts.contactDetail.basicInfo.documentDefault"),
                  ],
                ] as [string, ReactNode][])
              : []),
          ]}
        />
      </InfoCard>

      <InfoCard title={t("contacts.contactDetail.basicInfo.details2")} index={4}>
        {contact.bankAccounts?.length ? (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className={table.headRow}>
                  <th className={table.th}>{t("contacts.contactDetail.basicInfo.message")}</th>
                  <th className={table.th}>{t("contacts.contactDetail.basicInfo.message2")}</th>
                  <th className={table.th}>{t("contacts.contactDetail.basicInfo.notes")}</th>
                </tr>
              </thead>
              <tbody>
                {contact.bankAccounts.map((a) => (
                  <tr key={a.id} className={table.row}>
                    <td className={cn(table.td, "whitespace-nowrap tabular-nums")}>
                      {formatIban(a.iban)}
                      {a.isDefault && (
                        <span className="ml-2 font-sans text-xs font-semibold text-primary">
                          {t("contacts.contactDetail.basicInfo.default2")}
                        </span>
                      )}
                    </td>
                    <td className={cn(table.td, "tabular-nums")}>{a.bic ?? "—"}</td>
                    <td className={table.td}>{a.notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="m-0 text-sm text-muted-foreground">{t("contacts.contactDetail.basicInfo.accounts")}</p>
        )}
      </InfoCard>

      <InfoCard title={t("contacts.contactDetail.basicInfo.other")} index={5}>
        <Rows
          rows={[
            [customLabels[0], contact.custom1],
            [customLabels[1], contact.custom2],
            [
              t("contacts.contactsList.tagsEditor.tags"),
              contact.tags?.length ? (
                <span className="flex flex-wrap gap-1">
                  {contact.tags.map((t) => (
                    <TagChip key={t} name={t} className="px-2.5 text-xs leading-6" />
                  ))}
                </span>
              ) : null,
            ],
            [
              t("contacts.contactDetail.basicInfo.notes"),
              contact.notes && <span className="whitespace-pre-line">{contact.notes}</span>,
            ],
          ]}
        />
      </InfoCard>

      {role === "client" && e && (
        <InfoCard title={t("contacts.contactDetail.basicInfo.invoice")} index={6}>
          <Rows
            rows={[
              [
                t("contacts.contactForm.message"),
                e.accountingOffice && <span className="tabular-nums">{e.accountingOffice}</span>,
              ],
              [
                t("contacts.contactForm.message2"),
                e.managementBody && <span className="tabular-nums">{e.managementBody}</span>,
              ],
              [
                t("contacts.contactForm.unit"),
                e.processingUnit && <span className="tabular-nums">{e.processingUnit}</span>,
              ],
              [
                t("contacts.contactForm.message3"),
                e.proposingBody && <span className="tabular-nums">{e.proposingBody}</span>,
              ],
            ]}
          />
        </InfoCard>
      )}
    </div>
  );
}

const ALL = "all";

function Documents({ role, rows }: { role: ContactRole; rows: ActivityRow[] }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ActivityKind | typeof ALL>(ALL);
  const kinds = [...new Set(rows.map((r) => r.kind))];
  const shown = kind === ALL ? rows : rows.filter((r) => r.kind === kind);

  if (rows.length === 0)
    return (
      <EmptyState
        message={t("contacts.contactDetail.documents.documents")}
        hint={
          role === "client"
            ? t("contacts.contactDetail.documents.invoicesQuotesHint")
            : t("contacts.contactDetail.documents.invoicesReceivedExpensesHint")
        }
      />
    );

  return (
    <section className="flex animate-rise-in flex-col gap-3 lg:overflow-hidden lg:surface">
      {kinds.length > 1 && (
        <div
          role="group"
          aria-label={t("contacts.contactDetail.documents.typeDocument")}
          className="flex flex-wrap gap-1.5 lg:px-4 lg:pt-3"
        >
          {[ALL, ...kinds].map((k) => (
            <Button
              key={k}
              variant="chip"
              aria-pressed={kind === k}
              onClick={() => setKind(k as ActivityKind | typeof ALL)}
            >
              {k === ALL ? t("common.all") : ACTIVITY_KIND_LABELS[k as ActivityKind]} ·{" "}
              {k === ALL ? rows.length : rows.filter((r) => r.kind === k).length}
            </Button>
          ))}
        </div>
      )}
      <ul className="m-0 flex list-none flex-col overflow-hidden surface px-4 py-0 lg:hidden">
        {shown.map((r, i) => (
          <li
            key={`${r.kind}-${r.id}`}
            className="animate-row-in border-b border-divider last:border-b-0"
            style={{ "--i": i } as CSSProperties}
          >
            <Link
              to={r.path}
              className="flex min-h-11 items-center gap-3 py-3 text-foreground no-underline transition-opacity duration-150 active:opacity-60"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-medium tabular-nums">{r.number}</span>
                <span className="text-sm text-muted-foreground">
                  {ACTIVITY_KIND_LABELS[r.kind]} · {formatDate(r.date)}
                </span>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="amount text-base">{formatEUR(r.total)}</span>
                <Badge tone={r.status.tone}>{r.status.label}</Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto max-lg:hidden">
        <table className="w-full min-w-[640px] border-collapse">
          <thead>
            <tr className={table.headRow}>
              <th className={table.th}>{t("common.date")}</th>
              <th className={table.th}>{t("contacts.contactDetail.documents.type")}</th>
              <th className={table.th}>{t("contacts.contactDetail.documents.number")}</th>
              <th className={table.th}>{t("common.status")}</th>
              <th className={cn(table.th, "text-right")}>{t("common.total")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr
                key={`${r.kind}-${r.id}`}
                className={cn(table.row, "animate-row-in")}
                style={{ "--i": i } as CSSProperties}
              >
                <td className={cn(table.td, "whitespace-nowrap text-muted-foreground")}>{formatDate(r.date)}</td>
                <td className={cn(table.td, "text-sm")}>{ACTIVITY_KIND_LABELS[r.kind]}</td>
                <td className={table.td}>
                  <Link
                    to={r.path}
                    className="block max-w-56 truncate text-sm font-medium text-foreground tabular-nums no-underline hover:text-primary"
                  >
                    {r.number}
                  </Link>
                </td>
                <td className={table.td}>
                  <Badge tone={r.status.tone}>{r.status.label}</Badge>
                </td>
                <td className={cn(table.td, "text-right amount font-semibold")}>{formatEUR(r.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Billing({ role, rows, today }: { role: ContactRole; rows: ActivityRow[]; today: Date }) {
  const { t } = useTranslation();
  const availableYears = useAvailableYears();
  const [period, setPeriod] = useState<Period>(() => defaultPeriod(today));
  const all = summarizeActivity(rows);
  const inPeriod = summarizeActivity(rows, period);
  const kinds: ActivityKind[] =
    role === "client" ? ["invoice", "quote", "deliveryNote", "draft"] : ["purchase", "expense"];

  return (
    <div className="flex flex-col gap-4">
      <InfoCard title={t("contacts.contactDetail.billing.title")} index={0}>
        <div className="flex flex-col gap-3">
          {role === "client" && (
            <Ratio
              label={t("contacts.contactDetail.billing.label")}
              value={all.invoicedOverQuoted}
              help={t("contacts.contactDetail.billing.help")}
              empty={t("contacts.contactDetail.billing.withoutQuotes")}
            />
          )}
          <Ratio
            label={
              role === "client"
                ? t("contacts.contactDetail.billing.collected")
                : t("contacts.contactDetail.billing.paid")
            }
            value={all.settledRatio}
            help={
              role === "client"
                ? t("contacts.contactDetail.billing.invoicesTotalHelp")
                : t("contacts.contactDetail.billing.paidHelp")
            }
            empty={t("contacts.contactDetail.billing.withoutInvoices")}
          />
          {all.outstanding > 0 && (
            <p className="m-0 text-sm">
              <span className="text-muted-foreground">
                {role === "client"
                  ? t("contacts.contactDetail.billing.pendingCollection")
                  : t("contacts.contactDetail.billing.pendingPayment")}
              </span>
              <span className="amount font-semibold">{formatEUR(all.outstanding)}</span>
            </p>
          )}
        </div>
      </InfoCard>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <InfoCard title={t("contacts.contactDetail.billing.related")} index={1}>
          <SummaryTable summary={all} kinds={kinds} />
        </InfoCard>
        <InfoCard title={t("contacts.contactDetail.billing.period", { periodCode: periodCode(period) })} index={2}>
          <PeriodSelect
            value={period}
            onChange={setPeriod}
            years={availableYears}
            today={today}
            className="self-start"
          />
          <MonthlyBars role={role} rows={rows} period={period} />
          <SummaryTable summary={inPeriod} kinds={kinds} />
        </InfoCard>
      </div>
    </div>
  );
}

function Ratio({ label, value, help, empty }: { label: string; value: number | null; help: string; empty: string }) {
  const percent = value === null ? null : Math.round(value * 100);
  return (
    <div className="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[16rem_minmax(0,20rem)_auto]">
      <span className="flex items-center gap-1 text-sm">
        <span>
          {label}: <span className="amount font-semibold">{percent === null ? empty : `${percent} %`}</span>
        </span>
        <HelpTip label={label}>{help}</HelpTip>
      </span>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent ?? 0}
        className="h-2.5 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full animate-reveal-x rounded-full",
            percent !== null && percent >= 80 ? "bg-success" : "bg-warning",
          )}
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
    </div>
  );
}

function SummaryTable({ summary, kinds }: { summary: ActivitySummary; kinds: ActivityKind[] }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className={table.headRow}>
            <th className={table.th}>{t("contacts.contactDetail.summaryTable.document")}</th>
            <th className={cn(table.th, "text-right")}>{t("contacts.contactDetail.summaryTable.number")}</th>
            <th className={cn(table.th, "text-right")}>{t("common.amount")}</th>
          </tr>
        </thead>
        <tbody>
          {kinds.map((k) => (
            <tr key={k} className={table.row}>
              <td className={table.td}>{ACTIVITY_KIND_LABELS[k]}</td>
              <td className={cn(table.td, "text-right amount")}>{summary.byKind[k]?.count ?? 0}</td>
              <td className={cn(table.td, "text-right amount")}>{formatEUR(summary.byKind[k]?.total ?? cents(0))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Invoiced (or spent) per month of the period. */
function MonthlyBars({ role, rows, period }: { role: ContactRole; rows: ActivityRow[]; period: Period }) {
  const { t } = useTranslation();
  const counted: ActivityKind[] = role === "client" ? ["invoice"] : ["purchase", "expense"];
  const months = periodMonths(period).map((m) => ({
    month: m,
    total: rows
      .filter(
        (r) =>
          counted.includes(r.kind) &&
          Number(r.date.slice(0, 4)) === period.year &&
          Number(r.date.slice(5, 7)) - 1 === m,
      )
      .reduce((s, r) => cents(s + r.total), cents(0)),
  }));
  const max = Math.max(...months.map((m) => m.total), 0);
  if (max <= 0)
    return (
      <p className="m-0 text-sm text-muted-foreground">
        {t("contacts.contactDetail.monthlyBars.withoutPeriod", {
          value:
            role === "client"
              ? t("contacts.contactDetail.billedActivity")
              : t("contacts.contactDetail.expenseActivity"),
        })}
      </p>
    );
  return (
    <figure className="m-0 flex flex-col gap-1">
      <figcaption className="text-xs font-medium text-muted-foreground">
        {role === "client"
          ? t("contacts.contactDetail.monthlyBars.month")
          : t("contacts.contactDetail.monthlyBars.month2")}
      </figcaption>
      <ol className="m-0 flex h-32 list-none items-end gap-1.5 p-0">
        {months.map((m, i) => (
          <li key={m.month} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  aria-label={`${dateLabels.monthShort(m.month)}: ${formatEUR(m.total)}`}
                  className={cn(
                    "w-full max-w-10 origin-bottom animate-grow-up rounded-t-sm",
                    role === "client" ? "bg-chart-income" : "bg-chart-expense",
                  )}
                  style={{ height: `${Math.max(2, (m.total / max) * 100)}%`, animationDelay: `${i * 30}ms` }}
                />
              </TooltipTrigger>
              <TooltipContent>
                {dateLabels.monthShort(m.month)} · <span className="amount">{formatEUR(m.total)}</span>
              </TooltipContent>
            </Tooltip>
            <span className="text-2xs text-muted-foreground">{dateLabels.monthShort(m.month)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
