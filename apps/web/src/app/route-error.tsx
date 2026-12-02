import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useRouteError } from "react-router";
import { TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { routerBasename } from "@/features/auth/session";

/**
 * What a screen shows when it throws while rendering, in place of the router's developer page:
 * often a stale chunk after a deploy, which a reload fixes.
 */
export function RouteError() {
  const { t } = useTranslation();
  const error = useRouteError();
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <span className="flex size-12 items-center justify-center rounded-xl bg-warning-soft text-warning">
        <TriangleAlert className="size-6" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div className="flex max-w-sm flex-col gap-1.5">
        <h1 className="m-0 text-title font-semibold tracking-tight">{t("common.routeError.title")}</h1>
        <p className="m-0 text-sm text-muted-foreground">{t("common.routeError.description")}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => window.location.reload()}>{t("common.routeError.reload")}</Button>
        {/* A plain link, so the app starts afresh instead of reusing the router that just failed */}
        <a href={routerBasename() ?? "/"} className={cn(buttonVariants({ variant: "secondary" }))}>
          {t("common.routeError.home")}
        </a>
      </div>
    </div>
  );
}
