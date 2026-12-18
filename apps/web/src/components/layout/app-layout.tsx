import { useTranslation } from "react-i18next";
import { useLayoutEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router";
import { AnnouncementDialog } from "@/features/announcements/announcement-dialog";
import { DemoBanner } from "@/features/auth/session-gate";
import { VerifyEmailBanner } from "@/features/auth/verify-email-banner";
import { CertificateProvider, CertificateBanner } from "@/features/settings/certificate-status";
import { ReadOnlyBanner } from "@/features/settings/read-only-banner";
import { SubscribedNotice } from "@/features/settings/subscribed-notice";
import { FirstRunTour } from "@/features/tour/first-run-tour";
import { HelpChatPanel } from "@/features/help-chat/help-chat-panel";
import { HelpChatSheet } from "@/features/help-chat/help-chat-sheet";
import { HelpChatFab } from "@/features/help-chat/help-chat-toggle";
import { useHelpChatAvailable } from "@/features/help-chat/help-chat-store";
import { SETTINGS_PATH } from "@/features/settings/settings-model";
import { BottomNav } from "./bottom-nav";
import { CommandErrorNotice } from "./command-error-notice";
import { Sidebar } from "./sidebar";
import { useSidebarCollapsed } from "./use-sidebar-collapsed";

/**
 * Keeps the notices pinned on top while the page scrolls and publishes their height as
 * --banners-h, so sticky things (sidebar, help chat) and anchors sit below them.
 */
function Banners() {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--banners-h", `${el.offsetHeight}px`));
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--banners-h");
    };
  }, []);

  return (
    <div ref={ref} className="sticky top-0 z-30">
      <DemoBanner />
      <ReadOnlyBanner />
      <CertificateBanner />
      <SubscribedNotice />
      <VerifyEmailBanner />
      <CommandErrorNotice />
    </div>
  );
}

export function AppLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { collapsed, canExpand, toggle } = useSidebarCollapsed();
  const helpChat = useHelpChatAvailable();

  return (
    <CertificateProvider>
      <Banners />
      {/* On wide screens the row fills the window and the main panel scrolls inside it, keeping its corners */}
      <div className="relative isolate flex min-h-[calc(100dvh-var(--banners-h,0px))] bg-canvas lg:h-[calc(100dvh-var(--banners-h,0px))]">
        <a
          href="#main"
          className="sr-only z-20 rounded-lg bg-primary-fill px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("navigation.skipToContent")}
        </a>
        <Sidebar className="hidden lg:flex" collapsed={collapsed} onToggle={canExpand ? toggle : undefined} />
        <main
          id="main"
          className="@container min-w-0 flex-1 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:my-2 lg:mr-2 lg:overflow-y-auto lg:rounded-xl lg:border lg:border-border lg:bg-background lg:pb-20"
        >
          {/*
           * Keyed by path so each page plays its entrance; query changes (e.g. ?periodo) don't. Settings pages
           * share one key, so their menu stays put while the settings layout animates the open page
           */}
          <div key={pathname.startsWith(`${SETTINGS_PATH}/`) ? SETTINGS_PATH : pathname} className="animate-page-in">
            <Outlet />
          </div>
        </main>
        {helpChat && <HelpChatPanel className="max-lg:hidden" />}
        {helpChat && <HelpChatFab className="max-lg:hidden" />}
        <BottomNav className="lg:hidden" />
      </div>
      {helpChat && <HelpChatSheet />}
      <FirstRunTour />
      <AnnouncementDialog />
    </CertificateProvider>
  );
}
