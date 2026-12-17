import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { Page, PageHeader } from "@/components/page";

/** Stand-in for sections that aren't built yet. */
export function PlaceholderPage({
  titleKey = "common.pageNotFound",
  create = false,
}: {
  titleKey?:
    `navigation.labels.${keyof typeof import("@/i18n/locales/es.json").navigation.labels}` | "common.pageNotFound";
  create?: boolean;
}) {
  const { t } = useTranslation();
  const label = t(titleKey);
  return (
    <Page>
      <PageHeader
        title={create ? t("common.createNamed", { name: label.toLocaleLowerCase() }) : label}
        description={t("common.unavailableSection")}
      />
      <Link to="/" className={buttonVariants({ variant: "secondary", className: "self-start" })}>
        {t("common.backHome")}
      </Link>
    </Page>
  );
}
