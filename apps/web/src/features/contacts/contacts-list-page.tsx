import { t } from "@/i18n";
import { useTranslation } from "react-i18next";
import { useMemo, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router";
import {
  UsersRound,
  ArrowLeftRight,
  Contact as ContactIcon,
  Copy,
  Download,
  Eye,
  FilePlus2,
  Paperclip,
  Pencil,
  Plus,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { countryOf, SPAIN, sumBy, type Cents } from "@cuentalibre/core";
import type { Contact, ContactRole } from "@cuentalibre/contracts";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { SearchField } from "@cuentalibre/ui/components/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { formatEUR } from "@cuentalibre/ui/lib/format";
import { table } from "@cuentalibre/ui/lib/table";
import { HelpTip, Page, PageHeader, Toolbar } from "@/components/page";
import { useExpenses } from "@/features/purchases/expenses-store";
import { NEW_EXPENSE_PATH } from "@/features/purchases/expenses-model";
import { NEW_PURCHASE_PATH } from "@/features/purchases/purchases-model";
import { usePurchaseInvoices } from "@/features/purchases/purchases-store";
import { TagsField } from "@/features/sales/document-editor";
import { GroupedSelect } from "@/features/sales/form-fields";
import {
  FiltersButton,
  ToolbarButton,
  FiltersSheet,
  ActionsMenu,
  MoreActionsTrigger,
  EmptyState,
  IconAction,
  SortHeader,
  downloadCsv,
  pickFiles,
  type Action,
  useIsDesktop,
} from "@/features/sales/list-parts";
import { KINDS } from "@/features/sales/sales-model";
import { useSalesDocuments } from "@/features/sales/sales-store";
import { TagChips } from "@/features/settings/tag-chip";
import { attachFile } from "@/data/files";
import { customFieldLabels } from "./contact-settings-store";
import { contactActivity, type ActivityRow } from "./contacts-activity";
import { ROLES, contactPath, downloadVCard, editContactPath, formatAddress } from "./contacts-model";
import { ClientTypeField, clientTypeLabel } from "./client-type";
import { contactsStore, useContacts } from "./contacts-store";

const ALL = "all";

interface Row {
  contact: Contact;
  address: string;
  /** Short location for the table: "Bilbao, Bizkaia". */
  place: string;
  activity: ActivityRow[];
  /** Invoiced over the contact's whole history (clients: issued invoices; suppliers: invoices and expenses). */
  billed: Cents;
}

interface Filters {
  query: string;
  country: string;
  province: string;
  tag: string;
}

const NO_FILTERS: Filters = { query: "", country: ALL, province: ALL, tag: ALL };

function matches(r: Row, f: Filters): boolean {
  const q = f.query.trim().toLowerCase();
  const c = r.contact;
  return (
    (f.country === ALL || countryOf(c) === f.country) &&
    (f.province === ALL || (c.province ?? "") === f.province) &&
    (f.tag === ALL || (c.tags ?? []).includes(f.tag)) &&
    (!q ||
      [c.name, c.taxId, r.address, c.phone, c.mobile, c.email, c.notes, c.custom1, c.custom2]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q)))
  );
}

export function ContactsListPage({ role }: { role: ContactRole }) {
  const { t } = useTranslation();
  const desktop = useIsDesktop();
  const config = ROLES[role];
  const today = useMemo(() => new Date(), []);
  const contacts = useContacts(role);
  const sales = useSalesDocuments();
  const purchases = usePurchaseInvoices();
  const expenses = useExpenses();
  const [filters, setFilters] = useState(NO_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [sort, setSort] = useState(DEFAULT_SORT);
  const [classifying, setClassifying] = useState(false);
  const [tagging, setTagging] = useState<Contact | null>(null);

  const allRows = useMemo(
    () =>
      contacts.map((contact): Row => {
        const activity = contactActivity(role, contact.id, { sales, purchases, expenses }, today);
        const billedKinds = role === "client" ? ["invoice"] : ["purchase", "expense"];
        return {
          contact,
          address: formatAddress(contact),
          place: [contact.city, contact.province !== contact.city ? contact.province : undefined]
            .filter(Boolean)
            .join(", "),
          activity,
          billed: sumBy(
            activity.filter((a) => billedKinds.includes(a.kind)),
            (a) => a.total,
          ),
        };
      }),
    [contacts, role, sales, purchases, expenses, today],
  );

  const rows = useMemo(
    () =>
      sortRows(
        allRows.filter((r) => matches(r, filters)),
        sort,
      ),
    [allRows, filters, sort],
  );

  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }));
  const extraFilters = (["country", "province", "tag"] as const).filter((k) => filters[k] !== NO_FILTERS[k]).length;
  const filtered = extraFilters > 0 || filters.query.trim() !== "";

  const distinct = (values: (string | undefined)[]) =>
    [...new Set(values.filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "es"));
  const countries = distinct(contacts.map(countryOf));
  const provinces = distinct(contacts.map((c) => c.province));
  const tags = distinct(contacts.flatMap((c) => c.tags ?? []));

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <PageHeader
          title={config.title}
          inline={
            <HelpTip side="bottom">
              {role === "client"
                ? t("contacts.contactsList.contactsListPage.helpClients")
                : t("contacts.contactsList.contactsListPage.helpSuppliers")}
            </HelpTip>
          }
          actions={
            <Link to={config.newPath} className={cn(buttonVariants(), "hidden lg:inline-flex")}>
              <Plus strokeWidth={2} aria-hidden="true" />
              {t("contacts.contactsList.contactsListPage.new", { lowerCase: config.singular.toLowerCase() })}
            </Link>
          }
        />

        <section
          aria-label={t("contacts.contactsList.contactsListPage.list", { lowerCase: config.title.toLowerCase() })}
          className="flex animate-rise-in flex-col lg:overflow-hidden lg:surface"
          style={{ "--i": 1 } as CSSProperties}
        >
          <Toolbar>
            <SearchField
              value={filters.query}
              onChange={(e) => set("query", e.target.value)}
              placeholder={
                desktop ? t("contacts.contactsList.contactsListPage.nameTaxIdPhonePlaceholder") : t("common.search")
              }
              aria-label={t("common.search")}
            />
            <FiltersButton
              open={showFilters}
              controls="contact-filters"
              count={extraFilters}
              onToggle={() => setShowFilters((s) => !s)}
            />
            {role === "client" && (
              <ToolbarButton
                icon={UsersRound}
                text={t("contacts.clientType.short")}
                label={t("contacts.clientType.bulk")}
                disabled={!rows.length}
                onClick={() => setClassifying(true)}
              />
            )}
            <ToolbarButton
              icon={Download}
              text={t("contacts.contactsList.contactsListPage.text")}
              label={t("contacts.contactsList.contactsListPage.download")}
              className="lg:ml-auto"
              disabled={rows.length === 0}
              onClick={() => exportCsv(role, rows)}
            />
          </Toolbar>

          <FiltersSheet open={showFilters} onOpenChange={setShowFilters} results={rows.length}>
            <div
              id="contact-filters"
              className="grid gap-3 sm:grid-cols-3 lg:animate-fade-in lg:grid-cols-[repeat(3,minmax(0,16rem))_auto] lg:items-end lg:border-y lg:border-border lg:bg-muted/50 lg:px-4 lg:py-3 lg:[&_:is(input,button)]:text-base"
            >
              {(
                [
                  ["country", t("common.country"), countries, t("common.all")],
                  ["province", t("common.province"), provinces, t("contacts.contactsList.contactsListPage.message")],
                  [
                    "tag",
                    t("contacts.contactsList.contactsListPage.tag"),
                    tags,
                    tags.length
                      ? t("contacts.contactsList.contactsListPage.message")
                      : t("contacts.contactsList.contactsListPage.withoutTags"),
                  ],
                ] as const
              ).map(([key, label, values, allLabel]) => (
                <label key={key} className="flex min-w-0 flex-col gap-1">
                  <span className="field-label">{label}</span>
                  <GroupedSelect
                    id={`filter-${key}`}
                    value={filters[key]}
                    onChange={(v) => set(key, v)}
                    disabled={values.length === 0}
                    groups={[
                      { options: [{ value: ALL, label: allLabel }, ...values.map((v) => ({ value: v, label: v }))] },
                    ]}
                  />
                </label>
              ))}
              <Button
                variant="secondary"
                onClick={() => setFilters((f) => ({ ...NO_FILTERS, query: f.query }))}
                className="justify-self-start"
              >
                <X strokeWidth={1.8} aria-hidden="true" />
                {t("common.clearFilters")}
              </Button>
            </div>
          </FiltersSheet>

          {rows.length === 0 ? (
            <EmptyState
              message={
                filtered
                  ? t("contacts.contactsList.contactsListPage.message2", { lowerCase: config.singular.toLowerCase() })
                  : t("contacts.contactsList.contactsListPage.message3", { lowerCase: config.title.toLowerCase() })
              }
              hint={
                filtered
                  ? t("contacts.contactsList.contactsListPage.hint")
                  : t("contacts.contactsList.contactsListPage.createHint", {
                      value:
                        role === "client"
                          ? t("contacts.contactsList.clientDocuments")
                          : t("contacts.contactForm.supplierDocuments"),
                    })
              }
              action={
                !filtered && (
                  <Link to={config.newPath} className={cn(buttonVariants({ variant: "secondary" }), "mt-3")}>
                    <Plus strokeWidth={2} aria-hidden="true" />
                    {t("contacts.contactsList.contactsListPage.new", { lowerCase: config.singular.toLowerCase() })}
                  </Link>
                )
              }
            />
          ) : (
            <>
              <ContactsTable role={role} rows={rows} sort={sort} onSort={setSort} onTags={setTagging} />
              <ContactsList role={role} rows={rows} onTags={setTagging} />
            </>
          )}
        </section>
      </Page>

      {role === "client" && classifying && <ClassifyClients rows={rows} onClose={() => setClassifying(false)} />}
      <TagsDialog role={role} contact={tagging} onClose={() => setTagging(null)} />
    </TooltipProvider>
  );
}

type SortKey = "name" | "taxId" | "place" | "phone" | "email" | "billed";
type SortDir = "asc" | "desc";
interface Sort {
  key: SortKey;
  dir: SortDir;
}

const DEFAULT_SORT: Sort = { key: "name", dir: "asc" };

const byText = (a = "", b = "") => {
  // Empty values go last whichever the direction
  if (!a !== !b) return a ? -1 : 1;
  return a.localeCompare(b, "es", { numeric: true, sensitivity: "base" });
};

const COMPARE: Record<SortKey, (a: Row, b: Row) => number> = {
  name: (a, b) => byText(a.contact.name, b.contact.name),
  taxId: (a, b) => byText(a.contact.taxId, b.contact.taxId),
  place: (a, b) => byText(a.place, b.place),
  phone: (a, b) => byText(a.contact.phone ?? a.contact.mobile, b.contact.phone ?? b.contact.mobile),
  email: (a, b) => byText(a.contact.email, b.contact.email),
  billed: (a, b) => a.billed - b.billed,
};

function sortRows(rows: Row[], sort: Sort): Row[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => sign * COMPARE[sort.key](a, b) || byText(a.contact.name, b.contact.name));
}

function nextSort(current: Sort, key: SortKey): Sort {
  if (current.key === key) return { key, dir: current.dir === "asc" ? "desc" : "asc" };
  return { key, dir: key === "billed" ? "desc" : "asc" };
}

function ContactsTable({
  role,
  rows,
  sort,
  onSort,
  onTags,
}: {
  role: ContactRole;
  rows: Row[];
  sort: Sort;
  onSort: (sort: Sort) => void;
  onTags: (contact: Contact) => void;
}) {
  const { t } = useTranslation();
  const th = cn(table.th, "px-2.5");
  const td = cn(table.td, "px-2.5");
  const { wideOnly } = table;
  // Columns marked `wide` only show when the page is wide, so the table fits on small laptops
  const columns: { key: SortKey; label: string; numeric?: boolean; wide?: boolean }[] = [
    { key: "name", label: t("common.name") },
    { key: "taxId", label: t("common.taxId") },
    { key: "place", label: t("common.address"), wide: true },
    { key: "phone", label: t("common.phone"), wide: true },
    { key: "email", label: t("common.email") },
    {
      key: "billed",
      label: role === "client" ? t("contacts.contactsList.billedLabel") : t("contacts.contactsList.billedLabel2"),
      numeric: true,
    },
  ];
  return (
    <div className="hidden overflow-x-auto lg:block">
      <table className="w-full border-collapse @5xl:min-w-[980px]">
        <thead>
          <tr className={table.headRow}>
            {columns.map((c) => (
              <SortHeader
                key={c.key}
                label={c.label}
                numeric={c.numeric}
                dir={sort.key === c.key ? sort.dir : null}
                onClick={() => onSort(nextSort(sort, c.key))}
                className={cn(th, c.wide && wideOnly)}
              />
            ))}
            <th scope="col" className={cn(th, "text-center")}>
              {t("common.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const c = r.contact;
            return (
              <tr key={c.id} className={cn(table.row, "animate-row-in")} style={{ "--i": i } as CSSProperties}>
                <td className={td}>
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      to={contactPath(role, c.id)}
                      title={c.name}
                      className="block max-w-48 truncate font-medium text-foreground no-underline hover:text-primary @5xl:max-w-64"
                    >
                      {c.name}
                    </Link>
                    <TagChips tags={c.tags} />
                  </div>
                </td>
                <td className={cn(td, "whitespace-nowrap tabular-nums")}>{c.taxId}</td>
                <td className={cn(td, wideOnly, "text-sm")}>
                  <span className="block max-w-56 truncate" title={r.address}>
                    {r.place || countryOf(c)}
                  </span>
                  {r.place && countryOf(c) !== SPAIN && (
                    <span className="block text-xs text-muted-foreground">{countryOf(c)}</span>
                  )}
                </td>
                <td className={cn(td, wideOnly, "text-sm whitespace-nowrap")}>
                  {c.phone || c.mobile ? (
                    <a
                      href={`tel:${(c.phone || c.mobile)!.replace(/\s/g, "")}`}
                      className="text-foreground no-underline hover:text-primary"
                    >
                      {c.phone || c.mobile}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className={cn(td, "text-sm")}>
                  {c.email ? (
                    <a
                      href={`mailto:${c.email}`}
                      title={c.email}
                      className="block max-w-40 truncate text-foreground no-underline hover:text-primary @5xl:max-w-52"
                    >
                      {c.email}
                    </a>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className={cn(td, "text-right")}>
                  <span className={cn("amount", r.billed === 0 && "text-muted-foreground")}>{formatEUR(r.billed)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {r.activity.length === 1
                      ? t("contacts.contactsList.contactsTable.document")
                      : t("contacts.contactsList.contactsTable.documents", { length: r.activity.length })}
                  </span>
                </td>
                <td className={cn(td, "px-1.5 first:pl-1.5 last:pr-1.5")}>
                  <QuickActions role={role} row={r} onTags={onTags} />
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-border bg-muted font-semibold">
            <td colSpan={2} className={cn(td, "text-sm text-muted-foreground")}>
              {rows.length} {rows.length === 1 ? ROLES[role].singular.toLowerCase() : ROLES[role].title.toLowerCase()}
            </td>
            <td colSpan={2} className={cn(td, wideOnly)} />
            <td className={td} />
            <td className={cn(td, "text-right amount")}>{formatEUR(sumBy(rows, (r) => r.billed))}</td>
            <td className={td} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function ContactsList({ role, rows, onTags }: { role: ContactRole; rows: Row[]; onTags: (contact: Contact) => void }) {
  return (
    <ul className="m-0 flex list-none flex-col overflow-hidden surface px-4 py-0 lg:hidden">
      {rows.map((r, i) => (
        <li
          key={r.contact.id}
          className="flex animate-row-in items-center gap-1 border-b border-divider"
          style={{ "--i": i } as CSSProperties}
        >
          <Link
            to={contactPath(role, r.contact.id)}
            className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-3 text-foreground no-underline transition-opacity duration-150 active:opacity-60"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate font-medium">{r.contact.name}</span>
              <span className="truncate text-sm text-muted-foreground">
                <span className="tabular-nums">{r.contact.taxId}</span>
                {r.place && ` · ${r.place}`}
              </span>
            </div>
            <span className={cn("amount text-base", r.billed === 0 && "text-muted-foreground")}>
              {formatEUR(r.billed)}
            </span>
          </Link>
          <RowActions role={role} row={r} onTags={onTags} />
        </li>
      ))}
      <li className="py-3 text-sm text-muted-foreground">
        {rows.length} {rows.length === 1 ? ROLES[role].singular.toLowerCase() : ROLES[role].title.toLowerCase()}
      </li>
    </ul>
  );
}

/** Operations on a contact, shared by the list and the sheet. */
export function useContactActions(
  role: ContactRole,
  contact: Contact,
  documents: number,
  onTags?: (c: Contact) => void,
) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const config = ROLES[role];
  const opposite = ROLES[config.opposite];
  const attachments = contact.attachments ?? [];

  const attach: Action = {
    label:
      attachments.length > 0
        ? t("contacts.contactsList.attach.attachFiles", { length: attachments.length })
        : t("contacts.contactsList.attach.attachFiles2"),
    icon: Paperclip,
    run: () =>
      pickFiles((files) => {
        if (files.length === 0) return;
        const added = files.map(attachFile);
        contactsStore.update(role, contact.id, { attachments: [...attachments, ...added] });
      }),
  };

  const view: Action = {
    label: t("contacts.contactsList.view.view"),
    icon: Eye,
    run: () => navigate(contactPath(role, contact.id)),
  };

  const newDocument: Action =
    role === "client"
      ? {
          label: t("contacts.contactsList.newDocument.newInvoice"),
          icon: FilePlus2,
          run: () => navigate(`${KINDS.invoice.newPath}?cliente=${contact.id}`),
        }
      : {
          label: t("contacts.contactsList.newDocument.newInvoiceReceived"),
          icon: FilePlus2,
          run: () => navigate(`${NEW_PURCHASE_PATH}?proveedor=${contact.id}`),
        };

  const secondaryDocuments: Action[] =
    role === "client"
      ? [
          {
            label: t("contacts.contactsList.secondaryDocuments.newQuote"),
            icon: FilePlus2,
            run: () => navigate(`${KINDS.quote.newPath}?cliente=${contact.id}`),
          },
          {
            label: t("contacts.contactsList.secondaryDocuments.new"),
            icon: FilePlus2,
            run: () => navigate(`${KINDS.deliveryNote.newPath}?cliente=${contact.id}`),
          },
        ]
      : [
          {
            label: t("contacts.contactsList.secondaryDocuments.newExpense"),
            icon: FilePlus2,
            run: () => navigate(`${NEW_EXPENSE_PATH}?proveedor=${contact.id}`),
          },
        ];

  const remove: Action = {
    label: t("contacts.contactsList.remove.deleteContact"),
    icon: Trash2,
    danger: true,
    run: () => {
      if (documents > 0) {
        window.alert(
          t("contacts.contactsList.remove.delete", {
            name: contact.name,
            value: documents === 1 ? "1 documento" : `${documents} documentos`,
          }),
        );
        return;
      }
      if (window.confirm(t("contacts.contactsList.remove.delete2", { noun: config.noun, name: contact.name }))) {
        contactsStore.remove(role, contact.id);
        navigate(config.path);
      }
    },
  };

  const groups: Action[][] = [
    [
      view,
      {
        label: t("contacts.contactsList.groups.editContact"),
        icon: Pencil,
        run: () => navigate(editContactPath(role, contact.id)),
      },
    ],
    [newDocument, ...secondaryDocuments],
    [
      attach,
      { label: t("contacts.contactsList.groups.tags"), icon: Tags, run: onTags ? () => onTags(contact) : undefined },
      { label: t("contacts.contactsList.groups.download"), icon: ContactIcon, run: () => downloadVCard(contact) },
      {
        label: t("contacts.contactsList.groups.create"),
        icon: Copy,
        run: () => navigate(`${config.newPath}?desde=${contact.id}`),
      },
      {
        label: t("contacts.contactsList.groups.copy", { lowerCase: opposite.singular.toLowerCase() }),
        icon: ArrowLeftRight,
        run: () => navigate(`${opposite.newPath}?desde=${contact.id}&de=opuesto`),
      },
    ],
    [remove],
  ];

  return { attach, view, newDocument, groups, attachments: attachments.length };
}

function QuickActions({ role, row, onTags }: { role: ContactRole; row: Row; onTags: (c: Contact) => void }) {
  const { t } = useTranslation();
  const { attach, newDocument, groups, attachments } = useContactActions(
    role,
    row.contact,
    row.activity.length,
    onTags,
  );
  return (
    <div className="flex items-center justify-center gap-0.5">
      <IconAction action={attach} badge={attachments} />
      <IconAction action={newDocument} />
      <ActionsMenu
        groups={groups}
        trigger={
          <MoreActionsTrigger
            label={t("contacts.contactsList.quickActions.label", { name: row.contact.name })}
            tooltip
          />
        }
      />
    </div>
  );
}

function RowActions({ role, row, onTags }: { role: ContactRole; row: Row; onTags: (c: Contact) => void }) {
  const { t } = useTranslation();
  const { groups } = useContactActions(role, row.contact, row.activity.length, onTags);
  return (
    <ActionsMenu
      groups={groups}
      trigger={<MoreActionsTrigger label={t("contacts.contactsList.rowActions.label", { name: row.contact.name })} />}
    />
  );
}

function ClassifyClients({ rows, onClose }: { rows: Row[]; onClose: () => void }) {
  const [selected, setSelected] = useState(new Set<string>());
  const [value, setValue] = useState<Contact["clientType"]>();
  const all = rows.every(({ contact }) => selected.has(contact.id));
  const targets = rows.filter(
    ({ contact }) => selected.has(contact.id) && (contact.clientType ?? "unspecified") !== value,
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogTitle>{t("contacts.clientType.bulk")}</DialogTitle>
        <DialogDescription>{t("contacts.clientType.bulkHelp")}</DialogDescription>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            checked={all}
            onChange={() => setSelected(new Set(all ? [] : rows.map((r) => r.contact.id)))}
          />
          {t("contacts.clientType.all")}
        </label>
        <div className="max-h-[35dvh] divide-y divide-border overflow-y-auto">
          {rows.map(({ contact }) => (
            <label key={contact.id} className="flex cursor-pointer items-center gap-3 py-2 text-sm">
              <input
                type="checkbox"
                checked={selected.has(contact.id)}
                onChange={() => {
                  const next = new Set(selected);
                  if (next.has(contact.id)) next.delete(contact.id);
                  else next.add(contact.id);
                  setSelected(next);
                }}
              />
              <span className="min-w-0 break-words">
                {contact.name}
                <span className="block text-xs text-muted-foreground">
                  {contact.taxId} · {clientTypeLabel(contact.clientType)}
                </span>
              </span>
            </label>
          ))}
        </div>
        <ClientTypeField bulk value={value} onChange={setValue} />
        <DialogFooter>
          <Button variant="secondary" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            disabled={!value || !targets.length}
            onClick={() => {
              if (value)
                contactsStore.classify(
                  targets.map((r) => r.contact.id),
                  value,
                );
              onClose();
            }}
          >
            {t("contacts.clientType.apply", { count: value ? targets.length : selected.size })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Gestionar etiquetas" without leaving the list. */
export function TagsDialog({
  role,
  contact,
  onClose,
}: {
  role: ContactRole;
  contact: Contact | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={!!contact} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        {contact && <TagsEditor key={contact.id} role={role} contact={contact} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function TagsEditor({ role, contact, onClose }: { role: ContactRole; contact: Contact; onClose: () => void }) {
  const { t } = useTranslation();
  const [tags, setTags] = useState(contact.tags ?? []);
  const used = [...new Set(contactsStore.all(role).flatMap((c) => c.tags ?? []))]
    .filter((t) => !tags.includes(t))
    .sort();
  return (
    <>
      <DialogTitle>{t("contacts.contactsList.tagsEditor.tags")}</DialogTitle>
      <DialogDescription>{contact.name}</DialogDescription>
      <TagsField tags={tags} onChange={setTags} />
      {used.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-sm text-muted-foreground">{t("contacts.contactsList.tagsEditor.message")}</span>
          {used.map((t) => (
            <Button key={t} variant="chip" onClick={() => setTags([...tags, t])}>
              + {t}
            </Button>
          ))}
        </div>
      )}
      <DialogFooter>
        <Button variant="secondary" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button
          onClick={() => {
            contactsStore.update(role, contact.id, { tags: tags.length ? tags : undefined });
            onClose();
          }}
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </>
  );
}

function exportCsv(role: ContactRole, rows: Row[]) {
  downloadCsv(
    [
      t("common.name"),
      t("common.taxId"),
      t("common.address"),
      t("common.postalCode"),
      t("common.city"),
      t("common.province"),
      t("common.country"),
      t("common.phone"),
      t("contacts.contactsList.exportCsv.message"),
      t("common.email"),
      t("contacts.contactForm.label3"),
      t("contacts.contactsList.exportCsv.tags"),
      ...customFieldLabels(),
      t("contacts.contactsList.exportCsv.notes"),
      role === "client" ? t("contacts.contactsList.billedLabel") : t("contacts.contactsList.billedLabel2"),
    ],
    rows.map(({ contact: c, billed }) => [
      c.name,
      c.taxId,
      c.address ?? "",
      c.postalCode ?? "",
      c.city ?? "",
      c.province ?? "",
      countryOf(c),
      c.phone ?? "",
      c.mobile ?? "",
      c.email ?? "",
      c.website ?? "",
      (c.tags ?? []).join(", "),
      c.custom1 ?? "",
      c.custom2 ?? "",
      c.notes ?? "",
      billed,
    ]),
    ROLES[role].title.toLowerCase(),
  );
}
