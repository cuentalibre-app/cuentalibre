import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { Notice } from "@/components/page";
import { API_URL, SIGN_UP_PATH, leaveDemo } from "@/features/auth/session";

/** Where the demo, which has no server, can't do something: says so and points to an account. */
export function DemoNotice({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Notice>
      <p className="m-0">{children}</p>
      {API_URL && (
        // A plain link: it loads the app outside /demo, on the API
        <a href={SIGN_UP_PATH} onClick={leaveDemo} className={cn(buttonVariants({ size: "sm" }), "mt-2.5")}>
          {t("demo.createAccount")}
        </a>
      )}
    </Notice>
  );
}
