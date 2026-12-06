import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import {
  ArrowDownWideNarrow,
  Bot,
  Building2,
  ClipboardList,
  Cloud,
  FilePen,
  FileDown,
  FileText,
  FileUp,
  FolderOpen,
  KeyRound,
  LifeBuoy,
  Landmark,
  MailPlus,
  Package,
  Percent,
  ReceiptText,
  Tags,
  UserRound,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@cuentalibre/ui/components/badge";
import { cn } from "@cuentalibre/ui/lib/cn";
import { CATALOG_SETTINGS_PATH } from "@/features/catalog/catalog-model";
import { EXPORT_PATH, IMPORT_PATH } from "@/features/transfer/transfer-model";
import { useUpdate } from "@/lib/update-check";
import { planHeadline, planState, type PlanState } from "./billing-model";
import { useBilling } from "./billing-store";
import {
  ACCESS_PATH,
  API_KEYS_PATH,
  BILLING_PATH,
  BUSINESS_PATH,
  businessName,
  CONTACT_SETTINGS_PATH,
  DELIVERY_NOTE_SETTINGS_PATH,
  DRAFT_SETTINGS_PATH,
  EMAIL_TEMPLATES_PATH,
  FILES_PATH,
  HELP_PATH,
  INVOICE_SETTINGS_PATH,
  PAYMENT_METHODS_PATH,
  PREFERENCES_PATH,
  PROFILE_PATH,
  profitTaxLabel,
  QUOTE_SETTINGS_PATH,
  TAGS_PATH,
  TAX_SETTINGS_PATH,
  USERS_PATH,
} from "./settings-model";
import { useSettings } from "./settings-store";

/*
 * Settings has one list of pages, grouped. Wide screens keep it as a menu beside the open page;
 * narrower ones show it as the index at /configuracion, and each page has a back link to it.
 */

export interface SettingsEntry {
  title: string;
  to: string;
  icon: LucideIcon;
  /** What's set now, shown under the title in the phone list. */
  summary?: string;
}

export interface SettingsGroup {
  title: string;
  entries: SettingsEntry[];
}

export function useSettingsGroups(): SettingsGroup[] {
  const { t } = useTranslation();
  const update = useUpdate();
  const { profile, tax, paymentMethods } = useSettings();
  const activeMethods = paymentMethods.filter((m) => m.active).length;

  return [
    {
      title: t("settings.groups.user"),
      entries: [
        { title: "Datos personales", to: PROFILE_PATH, icon: UserRound },
        { title: "Credenciales de acceso", to: ACCESS_PATH, icon: KeyRound },
      ],
    },
    {
      title: t("settings.groups.business"),
      entries: [
        {
          title: "Datos de la empresa",
          to: BUSINESS_PATH,
          icon: Building2,
          summary: [businessName(profile), profile.taxId].filter(Boolean).join(" · "),
        },
        {
          title: "Impuestos",
          to: TAX_SETTINGS_PATH,
          icon: Percent,
          summary: profitTaxLabel(profile.kind, tax.incomeTaxMethod),
        },
        {
          title: "Formas de cobro y pago",
          to: PAYMENT_METHODS_PATH,
          icon: Landmark,
          summary: `${activeMethods} ${activeMethods === 1 ? "activa" : "activas"}`,
        },
        { title: "Usuarios", to: USERS_PATH, icon: Users },
      ],
    },
    {
      title: t("settings.groups.documents"),
      entries: [
        { title: "Facturas", to: INVOICE_SETTINGS_PATH, icon: ReceiptText },
        { title: "Facturas borrador", to: DRAFT_SETTINGS_PATH, icon: FilePen },
        { title: "Presupuestos", to: QUOTE_SETTINGS_PATH, icon: FileText },
        { title: "Albaranes", to: DELIVERY_NOTE_SETTINGS_PATH, icon: ClipboardList },
        { title: "Plantillas de correo", to: EMAIL_TEMPLATES_PATH, icon: MailPlus },
      ],
    },
    {
      title: t("settings.groups.records"),
      entries: [
        { title: "Clientes y proveedores", to: CONTACT_SETTINGS_PATH, icon: UsersRound },
        { title: "Catálogo", to: CATALOG_SETTINGS_PATH, icon: Package },
        { title: "Etiquetas", to: TAGS_PATH, icon: Tags },
        { title: "Archivos", to: FILES_PATH, icon: FolderOpen },
      ],
    },
    {
      title: t("settings.groups.other"),
      entries: [
        { title: "Filtros de listados", to: PREFERENCES_PATH, icon: ArrowDownWideNarrow },
        { title: "Exportaciones", to: EXPORT_PATH, icon: FileDown },
        { title: "Importaciones", to: IMPORT_PATH, icon: FileUp },
        { title: "API y agentes", to: API_KEYS_PATH, icon: Bot },
        {
          title: t("help.title"),
          to: HELP_PATH,
          icon: LifeBuoy,
          summary: update.available ? t("help.update.available", { version: update.available }) : undefined,
        },
      ],
    },
  ];
}

/**
 * Wide enough for the settings menu beside the app's own menu and the open page, with room left for the
 * widest settings table (users). Matches the `min-[90rem]:` classes below.
 */
const WIDE = "(min-width: 90rem)";
const subscribeToWide = (onChange: () => void) => {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

export function useSettingsMenuShown() {
  return useSyncExternalStore(
    subscribeToWide,
    () => window.matchMedia(WIDE).matches,
    () => true,
  );
}

/** The menu is narrow: the plan's name without the product's, which the badge's state follows. */
const MENU_TITLES: Record<PlanState, string> = {
  trial: "Prueba",
  trialEnded: "Prueba",
  active: "Cloud",
  cancelled: "Cloud",
  pastDue: "Cloud",
  subscriptionEnded: "Cloud",
};

/** The plan in one line at the top of the menu: its name and state, opening its page. */
function PlanLink() {
  const billing = useBilling();
  if (!billing) return null;
  const { title, badge, short, tone } = planHeadline(billing);
  return (
    <Link
      to={BILLING_PATH}
      title={title}
      className="mx-1 flex min-w-0 items-center gap-2.5 rounded-lg border border-border py-1.5 pr-2 pl-1.5 text-sm text-foreground no-underline transition-colors hover:bg-muted"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md tag-cloud">
        <Cloud className="size-4" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <span className="truncate font-medium">{MENU_TITLES[planState(billing)]}</span>
      <Badge tone={tone} className="ml-auto shrink-0" title={badge}>
        {short ?? badge}
      </Badge>
    </Link>
  );
}

function SettingsMenu({ className }: { className?: string }) {
  const { t } = useTranslation();
  const groups = useSettingsGroups();
  return (
    <nav
      aria-label={t("settings.title")}
      className={cn(
        // Pinned to the top of the main panel and as tall as its visible box, so it doesn't move while the
        // page scrolls and a long menu scrolls on its own
        "sticky top-0 flex h-[calc(100dvh-var(--banners-h,0px)-1rem-2px)] w-60 shrink-0 flex-col gap-5 self-start overflow-y-auto overscroll-contain border-r border-divider px-3 pt-5 pb-6",
        className,
      )}
    >
      <p className="m-0 px-2.5 text-title font-semibold tracking-tight">{t("settings.title")}</p>
      <PlanLink />
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-1">
          <h2 className="m-0 px-2.5 pb-0.5 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {group.title}
          </h2>
          <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
            {group.entries.map((entry) => (
              <li key={entry.to}>
                <NavLink
                  to={entry.to}
                  className={({ isActive }) =>
                    cn(
                      "flex h-8.5 items-center gap-2.5 rounded-md px-2.5 text-sm whitespace-nowrap text-foreground no-underline transition-colors hover:bg-muted",
                      isActive && "bg-muted font-medium",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <entry.icon
                        className={cn("size-4 shrink-0", isActive ? "text-foreground" : "text-muted-foreground")}
                        strokeWidth={1.8}
                        aria-hidden="true"
                      />
                      {entry.title}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Every settings page: the menu beside it on wide screens; alone, with its back link, on narrower ones. */
export function SettingsLayout() {
  const { pathname } = useLocation();
  return (
    // On wide screens the main panel's bottom padding moves from under the menu to under the open page,
    // so a short page with the full-height menu doesn't scroll
    <div className="min-[90rem]:-mb-20 min-[90rem]:flex">
      <SettingsMenu className="max-[90rem]:hidden" />
      {/* Keyed by path so the open page plays its entrance while the menu stays put */}
      <div key={pathname} className="min-w-0 flex-1 animate-page-in min-[90rem]:pb-20">
        <Outlet />
      </div>
    </div>
  );
}
