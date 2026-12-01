import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router";
import { ExternalLink, Loader2 } from "lucide-react";
import { SUPPORT_MESSAGE_MAX_LENGTH, type SupportKind } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import { Textarea } from "@cuentalibre/ui/components/input";
import { SegmentedControl } from "@cuentalibre/ui/components/segmented-control";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { SITE_URL } from "@/components/legal-links";
import { Notice, Page } from "@/components/page";
import { currentBackend } from "@/data/backend";
import { signInMethods } from "@/features/auth/auth-api";
import { Field, Section } from "@/features/sales/form-fields";
import { APP_VERSION } from "@/lib/app-version";
import novedades from "../../../../site/src/content/docs/novedades.md?raw";
import { parseInline, parseReleaseNotes, releaseNotesFor } from "./release-notes";
import { SettingsHeader } from "./settings-parts";

const notes = releaseNotesFor(parseReleaseNotes(novedades), APP_VERSION);

/** What's new in this version, which version runs, and a form to write to support (on Cloud). */
export function HelpPage() {
  const { t } = useTranslation();
  const [canWrite, setCanWrite] = useState(false);
  useEffect(() => {
    let active = true;
    // Only cuentalibre Cloud, the instance that bills, has a support team to write to
    void signInMethods().then(
      ({ billing }) => active && setCanWrite(billing && Boolean(currentBackend().writeToSupport)),
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader title={t("help.title")} description={t("help.description")} />

        {notes && (
          <Section
            title={t("help.news.title")}
            index={0}
            action={APP_VERSION && <Badge tone="neutral">{t("help.news.yourVersion", { version: APP_VERSION })}</Badge>}
          >
            <div className="flex flex-col gap-3">
              <h3 className="m-0 text-base font-semibold">{notes.title}</h3>
              <ul className="m-0 flex list-disc flex-col gap-1.5 pl-5">
                {notes.items.map((item) => (
                  <li key={item}>
                    <Inline markdown={item} />
                  </li>
                ))}
              </ul>
              {SITE_URL && (
                <a
                  href={`${SITE_URL}/docs/novedades`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 self-start text-sm font-medium"
                >
                  {t("help.news.all")}
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </Section>
        )}

        {canWrite && (
          <Section title={t("help.contact.title")} index={1}>
            <ContactForm />
          </Section>
        )}
      </Page>
    </TooltipProvider>
  );
}

function Inline({ markdown }: { markdown: string }) {
  return parseInline(markdown).map((run, i) =>
    "bold" in run ? (
      <strong key={i}>{run.bold}</strong>
    ) : "link" in run ? (
      <a
        key={i}
        href={run.href.startsWith("/") && SITE_URL ? SITE_URL + run.href : run.href}
        target="_blank"
        rel="noreferrer"
      >
        {run.link}
      </a>
    ) : (
      run.text
    ),
  );
}

function ContactForm() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [kind, setKind] = useState<SupportKind>("question");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");

  const send = async (event: FormEvent) => {
    event.preventDefault();
    setState("sending");
    try {
      await currentBackend().writeToSupport!({ kind, message, version: APP_VERSION, screen: pathname });
      setMessage("");
      setState("sent");
    } catch {
      setState("failed");
    }
  };

  if (state === "sent")
    return (
      <div className="flex flex-col items-start gap-3">
        <Notice tone="success" role="status" className="self-stretch">
          {t("help.contact.sent")}
        </Notice>
        <Button variant="secondary" onClick={() => setState("idle")}>
          {t("help.contact.another")}
        </Button>
      </div>
    );

  const options = (["question", "suggestion", "problem"] as const).map((value) => ({
    value,
    label: t(`help.contact.kinds.${value}`),
  }));
  return (
    <form onSubmit={send} className="flex flex-col gap-4">
      <SegmentedControl
        label={t("help.contact.kind")}
        options={options}
        value={kind}
        onChange={setKind}
        className="self-start"
      />
      <Field label={t("help.contact.message")} error={state === "failed" ? t("help.contact.failed") : undefined}>
        {(props) => (
          <Textarea
            {...props}
            rows={6}
            required
            maxLength={SUPPORT_MESSAGE_MAX_LENGTH}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" className="self-end max-sm:self-stretch" disabled={state === "sending" || !message.trim()}>
        {state === "sending" && <Loader2 className="animate-spin" aria-hidden="true" />}
        {state === "sending" ? t("help.contact.sending") : t("help.contact.send")}
      </Button>
    </form>
  );
}
