import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Dialog, DialogContent, DialogTitle } from "@cuentalibre/ui/components/dialog";
import { cn } from "@cuentalibre/ui/lib/cn";
import { SITE_URL } from "@/components/legal-links";
import { LogoMark } from "@/components/logo";
import type { Language } from "@/i18n";
import { ANNOUNCEMENT, type Announcement, type Shot } from "./announcements";
import { closeAnnouncement, showNewAnnouncement, useAnnouncementOpen } from "./announcement-store";

const CHANGELOG_URL = `${SITE_URL || "https://cuentalibre.es"}/changelog`;

/** What's new in the latest announced version. Closing it leaves it among the notices. */
export function AnnouncementDialog() {
  const { t } = useTranslation();
  const open = useAnnouncementOpen();
  const done = useRef<HTMLButtonElement>(null);
  const { version } = ANNOUNCEMENT;

  useEffect(() => showNewAnnouncement(), []);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && closeAnnouncement()}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          done.current?.focus({ preventScroll: true });
        }}
        className="gap-0 p-0 sm:max-w-xl sm:pt-0 lg:max-w-[69rem] lg:flex-row lg:overflow-hidden"
      >
        <Stage shots={ANNOUNCEMENT.shots} className="lg:order-last" />
        <div className="flex flex-col px-6 pt-5 pb-6 *:shrink-0 lg:w-[30rem] lg:overflow-y-auto lg:px-10 lg:py-9">
          <DialogTitle className="flex min-h-0 flex-col pr-0">
            <span className="flex items-center gap-2.5 font-brand text-lg font-semibold">
              <LogoMark className="h-5" />
              cuentalibre
            </span>
            <span className="sr-only">{t("announcements.title", { version })}</span>
            <span
              aria-hidden="true"
              className="mt-2 -ml-1 text-[5rem] leading-none tracking-[-0.045em] lg:text-[7.5rem] lg:[@media(height<48rem)]:text-[5rem]"
            >
              {version}
            </span>
          </DialogTitle>
          <News />
          <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row">
            <Button ref={done} onClick={closeAnnouncement}>
              {t("announcements.done")}
            </Button>
            <a
              href={CHANGELOG_URL}
              target="_blank"
              rel="noreferrer"
              className={cn(buttonVariants({ variant: "secondary" }))}
            >
              {t("announcements.changelog")}
            </a>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The news, in the user's language. */
function News() {
  const { i18n } = useTranslation();
  const items = ANNOUNCEMENT.items.map((item) => item[i18n.language as Language]);
  return (
    <ol className="m-0 mt-5 flex list-none flex-col border-t border-divider p-0">
      {items.map((item, index) => (
        <li key={item.title} className="flex gap-4 border-b border-divider py-2.5">
          <span aria-hidden="true" className="w-4 shrink-0 amount text-md text-muted-foreground">
            {index + 1}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="text-md font-medium">{item.title}</span>
            <span className="text-sm text-pretty text-muted-foreground">{item.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** The captures standing at an angle; they swing into place when the window opens. */
export function Stage({ shots, className }: { shots: Announcement["shots"]; className?: string }) {
  const { back, middle, phone } = shots;
  const panel =
    "absolute overflow-hidden rounded-xl border border-border shadow-floating transition-transform duration-700 ease-out";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "relative h-64 overflow-hidden rounded-t-3xl bg-primary-soft perspective-[1600px] sm:h-72 lg:h-auto lg:flex-1 lg:rounded-l-none lg:rounded-r-3xl",
        className,
      )}
    >
      <Capture
        shot={back}
        className={cn(
          panel,
          "top-20 left-[6%] w-[84%] rotate-x-4 -rotate-y-14 rotate-z-1 lg:top-20 lg:left-9 lg:w-[33rem] starting:rotate-y-0",
        )}
      />
      <Capture
        shot={middle}
        className={cn(
          panel,
          "hidden rotate-x-4 -rotate-y-14 rotate-z-1 lg:-bottom-20 lg:left-14 lg:block lg:w-[31rem] starting:rotate-y-0",
        )}
      />
      {/* The other theme, so it stands out from the ones behind */}
      <Capture
        shot={{ light: phone.dark, dark: phone.light }}
        className={cn(
          panel,
          "top-28 right-[7%] w-32 rotate-x-4 -rotate-y-14 rotate-z-1 rounded-2xl sm:w-40 lg:top-auto lg:right-9 lg:-bottom-10 lg:w-60 starting:rotate-y-0",
        )}
      />
    </div>
  );
}

function Capture({ shot, className }: { shot: Shot; className?: string }) {
  return (
    <div className={className}>
      <img src={shot.light} alt="" className="block w-full dark:hidden" />
      <img src={shot.dark} alt="" className="hidden w-full dark:block" />
    </div>
  );
}
