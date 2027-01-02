import { useTranslation } from "react-i18next";
import { ExternalLink, HeartHandshake } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@cuentalibre/ui/components/dialog";
import { DRAFT_LANGUAGES, LANGUAGES, byProgress } from "@/i18n";
import { REPO_URL } from "@/lib/support";

const ROW = "flex min-h-12 items-center gap-3 px-4 py-2";

/** Opens the list of languages with how much of each is translated; an unfinished one leads to its GitHub issue. */
export function TranslateDialog({ progress }: { progress: Map<string, number> | undefined }) {
  const { t } = useTranslation();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" className="self-start">
          <HeartHandshake aria-hidden="true" />
          {t("profile.language.translate")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogTitle>{t("profile.language.translate")}</DialogTitle>
        <DialogDescription>{t("profile.language.translateHelp")}</DialogDescription>
        <LanguageList progress={progress} />
      </DialogContent>
    </Dialog>
  );
}

function LanguageList({ progress }: { progress: Map<string, number> | undefined }) {
  return (
    <ul className="m-0 list-none divide-y divide-border overflow-hidden rounded-2xl border border-border p-0">
      {LANGUAGES.map(({ code, name }) => (
        <li key={code} className={ROW}>
          <LanguageProgress code={code} name={name} percent={100} />
          {/* Keeps the bars aligned with the rows that have a link */}
          <span className="size-4 shrink-0" aria-hidden="true" />
        </li>
      ))}
      {byProgress(DRAFT_LANGUAGES, progress).map(({ code, name, issue }) => (
        <li key={code}>
          <a
            href={`${REPO_URL}/issues/${issue}`}
            target="_blank"
            rel="noreferrer"
            className={`${ROW} text-foreground no-underline -outline-offset-2 transition-colors hover:bg-muted`}
          >
            <LanguageProgress code={code} name={name} percent={progress?.get(code)} />
            <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  );
}

function LanguageProgress({ code, name, percent }: { code: string; name: string; percent: number | undefined }) {
  const { t } = useTranslation();
  return (
    <>
      <span lang={code} className="min-w-0 flex-1 font-medium">
        {name}
      </span>
      <span className="text-sm whitespace-nowrap text-muted-foreground tabular-nums">
        {percent !== undefined && t("profile.language.translated", { percent })}
      </span>
      <span aria-hidden="true" className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-muted-strong sm:w-32">
        <span className="block h-full rounded-full bg-primary" style={{ width: `${percent ?? 0}%` }} />
      </span>
    </>
  );
}
