import { useTranslation } from "react-i18next";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { Bell, Check, CircleArrowUp, PackageX, X } from "lucide-react";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from "@cuentalibre/ui/components/popover";
import { cn } from "@cuentalibre/ui/lib/cn";
import { LogoMark } from "@/components/logo";
import { ANNOUNCEMENT } from "@/features/announcements/announcements";
import {
  dismissAnnouncement,
  openAnnouncement,
  useAnnouncementNotice,
} from "@/features/announcements/announcement-store";
import { PRODUCTS_PATH, formatQuantity, productPath, productStock } from "@/features/catalog/catalog-model";
import { useCatalog } from "@/features/catalog/catalog-store";
import { HELP_PATH } from "@/features/settings/settings-model";
import { useUpdate } from "@/lib/update-check";

const STORAGE_KEY = "cuentalibre:read-notifications";

const noticeClass = "relative flex items-start gap-3 rounded-lg px-2.5 py-2.5 hover:bg-muted";
/** Its press area covers the whole notice; the button that removes it stays above. */
const noticeLinkClass = "font-semibold text-foreground no-underline after:absolute after:inset-0 hover:underline";

interface Notice {
  /** Changes with the alarm level, so running out after a read "low" warning notifies again. */
  id: string;
  productId: string;
  title: string;
  stock: number;
  minimum: number;
  out: boolean;
}

function readStored(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Stock alarms of active products and a new self-hosted release, with the ones the user has marked as read. */
function useNotices() {
  const { products, movements } = useCatalog();
  const [read, setRead] = useState(readStored);
  const { available } = useUpdate();
  const updateId = available ? `update:${available}` : undefined;

  const notices = useMemo(
    () =>
      products.flatMap((p): Notice[] => {
        const alarm = p.stock?.alarm;
        if (!p.active || !alarm) return [];
        const s = productStock(p, movements);
        if (!s || !s.alarm || s.alarm === "ok") return [];
        const out = s.alarm === "out";
        return [
          {
            id: `stock:${p.id}:${s.alarm}`,
            productId: p.id,
            title: p.name,
            stock: s.stock,
            minimum: alarm.minUnits,
            out,
          },
        ];
      }),
    [products, movements],
  );

  // Forget reads of alarms that have stopped, so the next time stock runs low it warns again
  useEffect(() => {
    const active = new Set([...notices.map((n) => n.id), updateId]);
    if (read.some((id) => !active.has(id))) setRead(read.filter((id) => active.has(id)));
  }, [notices, updateId, read]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(read));
    } catch {
      // Storage can be unavailable; reads then last until reload
    }
  }, [read]);

  const unread = notices.filter((n) => !read.includes(n.id));
  const update = updateId && !read.includes(updateId) ? { id: updateId, version: available! } : undefined;
  const markRead = (ids: string[]) => setRead((r) => [...new Set([...r, ...ids])]);
  return { unread, update, markRead };
}

/** Bell that opens the pending notices; each one stays until the user marks it as read. */
export function Notifications({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { unread, update, markRead } = useNotices();
  const announced = useAnnouncementNotice();
  const count = unread.length + (update ? 1 : 0) + (announced ? 1 : 0);
  const news = t("announcements.title", { version: ANNOUNCEMENT.version });

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="secondary"
          size="icon"
          aria-label={count ? t("home.notices.unread", { count }) : t("home.notices.title")}
          className={cn("relative", className)}
        >
          <Bell strokeWidth={1.8} aria-hidden="true" />
          {count > 0 && (
            <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-warning px-1 text-2xs font-semibold text-warning-foreground ring-2 ring-background">
              {count}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="flex w-[min(24rem,calc(100vw-2rem))] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-divider px-4 py-3">
          <h2 className="m-0 text-base font-semibold">{t("home.notices.title")}</h2>
          {count > 1 && (
            <Button
              variant="link"
              className="text-sm"
              onClick={() => {
                markRead([...unread.map((n) => n.id), ...(update ? [update.id] : [])]);
                if (announced) dismissAnnouncement();
              }}
            >
              {t("home.notices.readAll")}
            </Button>
          )}
        </div>

        {count === 0 ? (
          <p className="m-0 px-4 py-8 text-center text-sm text-muted-foreground">{t("home.notices.empty")}</p>
        ) : (
          <ul className="m-0 flex max-h-[60vh] list-none flex-col overflow-y-auto p-1.5">
            {announced && (
              <li className={noticeClass}>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-foreground">
                  <LogoMark className="h-4" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5 text-sm">
                  <span className="text-xs font-medium text-muted-foreground">{t("announcements.heading")}</span>
                  <PopoverClose asChild>
                    <button
                      type="button"
                      onClick={openAnnouncement}
                      className={cn(noticeLinkClass, "cursor-pointer border-0 bg-transparent p-0 text-left")}
                    >
                      {news}
                    </button>
                  </PopoverClose>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                  aria-label={`${t("announcements.remove")}: ${news}`}
                  title={t("announcements.remove")}
                  onClick={dismissAnnouncement}
                >
                  <X strokeWidth={2} aria-hidden="true" />
                </Button>
              </li>
            )}
            {update && (
              <li className={noticeClass}>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground">
                  <CircleArrowUp className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                  <span className="text-xs font-medium text-muted-foreground">{t("home.notices.updateHeading")}</span>
                  <PopoverClose asChild>
                    <Link to={HELP_PATH} className={noticeLinkClass}>
                      {t("help.update.available", { version: update.version })}
                    </Link>
                  </PopoverClose>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                  aria-label={t("home.notices.readNamed", { name: t("home.notices.updateHeading") })}
                  title={t("home.notices.read")}
                  onClick={() => markRead([update.id])}
                >
                  <Check strokeWidth={2} aria-hidden="true" />
                </Button>
              </li>
            )}
            {unread.map((n) => (
              <li key={n.id} className={noticeClass}>
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
                  <PackageX className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
                  <span className="text-xs font-medium text-muted-foreground">
                    {n.out ? t("home.notices.outHeading") : t("home.notices.lowHeading")}
                  </span>
                  <PopoverClose asChild>
                    <Link to={productPath(n.productId)} className={noticeLinkClass}>
                      {n.title}
                    </Link>
                  </PopoverClose>
                  <span className={n.out ? "text-destructive" : "text-muted-foreground"}>
                    {n.out
                      ? t("home.notices.out")
                      : t("home.notices.remaining", {
                          stock: formatQuantity(n.stock),
                          minimum: formatQuantity(n.minimum),
                        })}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="relative"
                  aria-label={t("home.notices.readNamed", { name: n.title })}
                  title={t("home.notices.read")}
                  onClick={() => markRead([n.id])}
                >
                  <Check strokeWidth={2} aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="border-t border-divider px-4 py-2.5">
          <PopoverClose asChild>
            <Link to={`${PRODUCTS_PATH}?alarma=1`} className={cn(buttonVariants({ variant: "link" }), "text-sm")}>
              {t("home.notices.viewStock")}
            </Link>
          </PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
}
