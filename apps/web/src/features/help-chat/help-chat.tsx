import { useTranslation } from "react-i18next";
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { LoaderCircle, SendHorizontal } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { Textarea } from "@cuentalibre/ui/components/input";
import { cn } from "@cuentalibre/ui/lib/cn";
import { LogoMark } from "@/components/logo";
import { DemoNotice } from "@/components/demo-notice";
import { Notice } from "@/components/page";
import { sessionState } from "@/features/auth/session";
import { askHelpChat, useHelpChat, type HelpMessage } from "./help-chat-store";
import { splitLinks } from "./links";

/** Questions people ask while finding their way around, to start with a tap. */
const SUGGESTIONS = [
  "help.chat.suggestions.rectifyInvoice",
  "help.chat.suggestions.closeQuarter",
  "help.chat.suggestions.recordExpense",
  "help.chat.suggestions.importInvoices",
] as const;

/** The conversation and its composer, shared by the desktop panel and the phone's sheet. */
export function HelpChat({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { messages, pending, error } = useHelpChat();
  const end = useRef<HTMLDivElement>(null);

  const last = messages.at(-1);
  // Keep the latest message in view as the conversation and the answer grow
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, last?.text, pending, error]);

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pt-4">
        {messages.length === 0 ? (
          <Welcome />
        ) : (
          <ol className="m-0 flex list-none flex-col gap-4 p-0 pb-4" aria-live="polite">
            {messages.map((message) => (
              <Message key={message.id} message={message} />
            ))}
            {pending && last?.role === "user" && (
              <li className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                {t("help.chat.searching")}
              </li>
            )}
            {error && (
              <li>
                {sessionState() === "demo" ? (
                  <DemoNotice>{t("help.chat.demoRestriction")}</DemoNotice>
                ) : (
                  <Notice tone="warning">{error}</Notice>
                )}
              </li>
            )}
          </ol>
        )}
        <div ref={end} />
      </div>
      <Composer disabled={pending} />
    </div>
  );
}

function Welcome() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-1 flex-col justify-end gap-5 pb-4">
      <div className="flex flex-col gap-2">
        <LogoMark className="h-7 self-start text-foreground" />
        <h2 className="m-0 text-lg font-semibold tracking-tight">{t("help.chat.greeting")}</h2>
        <p className="m-0 text-sm text-muted-foreground">{t("help.chat.instructions")}</p>
      </div>
      <ul className="m-0 flex list-none flex-col items-start gap-2 p-0" aria-label={t("help.chat.faq")}>
        {SUGGESTIONS.map((suggestion) => (
          <li key={suggestion}>
            <Button
              variant="chip"
              className="h-auto min-h-8 py-1.5 text-left whitespace-normal"
              onClick={() => askHelpChat(t(suggestion))}
            >
              {t(suggestion)}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Message({ message }: { message: HelpMessage }) {
  if (message.role === "user") {
    return (
      <li className="flex justify-end">
        <p className="m-0 max-w-[85%] rounded-xl rounded-br-sm bg-muted px-3.5 py-2 text-base whitespace-pre-wrap">
          {message.text}
        </p>
      </li>
    );
  }
  return (
    <li>
      <p className="m-0 text-base leading-relaxed break-words whitespace-pre-wrap">
        {splitLinks(message.text).map((part, i) =>
          "href" in part ? (
            <a
              key={i}
              href={part.href}
              target="_blank"
              rel="noreferrer"
              className="text-primary underline underline-offset-2 hover:text-primary-hover"
            >
              {part.href}
            </a>
          ) : (
            part.text
          ),
        )}
      </p>
    </li>
  );
}

function Composer({ disabled }: { disabled: boolean }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const canSend = !disabled && text.trim().length > 0;

  function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!canSend) return;
    void askHelpChat(text);
    setText("");
  }

  // Enter sends, Shift+Enter breaks the line; not while an IME is composing a word
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
  }

  return (
    <form onSubmit={submit} className="flex shrink-0 flex-col gap-2 px-4 pt-2 pb-3">
      <div className="relative">
        <Textarea
          autoGrow
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={t("help.chat.questionPlaceholder")}
          aria-label={t("help.chat.question")}
          // Over a phone keyboard the sheet can be left with little height: the field gives way
          // (it scrolls sooner) so the send button and the notice below it stay in view
          className="block max-h-[min(10rem,calc(var(--visible-height,100dvh)/4))] [overflow-y:auto] pr-12"
        />
        <Button
          type="submit"
          size="icon-sm"
          disabled={!canSend}
          aria-label={t("help.chat.send")}
          className="absolute right-1.25 bottom-1.25 size-8 rounded-full bg-brand-mark text-background shadow-sm hover:bg-brand-mark hover:text-background hover:brightness-110 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none pointer-coarse:size-8 [&_svg]:size-4"
        >
          <SendHorizontal fill="currentColor" strokeWidth={1.5} className="translate-x-px" aria-hidden="true" />
        </Button>
      </div>
      {/* Required (EU AI Act art. 50): say it is an AI, and that it gives no tax advice */}
      <p className="m-0 text-xs text-muted-foreground">{t("help.chat.aiNotice")}</p>
    </form>
  );
}
