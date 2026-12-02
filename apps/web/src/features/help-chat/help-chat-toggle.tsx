import { useTranslation } from "react-i18next";
import { BotMessageSquare } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { HELP_CHAT_PANEL_ID } from "./help-chat-panel";
import { toggleHelpChat, useHelpChat, useHelpChatAvailable } from "./help-chat-store";

/** Opens the assistant on phones, from beside each page's title, as a sheet over the page. */
export function HelpChatToggle({ className }: { className?: string }) {
  const { t } = useTranslation();
  const available = useHelpChatAvailable();
  const { open } = useHelpChat();
  if (!available) return null;

  return (
    <Button
      variant="secondary"
      size="icon"
      aria-label={t("common.assistant")}
      aria-expanded={open}
      aria-controls={HELP_CHAT_PANEL_ID}
      onClick={toggleHelpChat}
      className={className}
    >
      <BotMessageSquare strokeWidth={1.8} aria-hidden="true" />
    </Button>
  );
}

/**
 * Opens the assistant on desktop: a tab on the right edge of the screen, out of the page's way,
 * that hides while the panel is open (the panel closes from its own header).
 */
export function HelpChatTab({ className }: { className?: string }) {
  const { t } = useTranslation();
  const available = useHelpChatAvailable();
  const { open } = useHelpChat();
  if (!available) return null;

  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={HELP_CHAT_PANEL_ID}
      onClick={toggleHelpChat}
      tabIndex={open ? -1 : undefined}
      className={cn(
        "fixed top-1/2 right-0 z-20 flex -translate-y-1/2 cursor-pointer items-center gap-2 rounded-l-lg border border-r-0 border-border bg-background py-3 pr-1.5 pl-2 text-sm font-medium text-muted-foreground shadow-floating [writing-mode:vertical-rl]",
        "transition-[translate,opacity,color,padding] duration-200 ease-out hover:pl-3 hover:text-foreground motion-reduce:transition-none",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        open && "pointer-events-none translate-x-full opacity-0",
        className,
      )}
    >
      <BotMessageSquare className="size-4 rotate-90" strokeWidth={1.8} aria-hidden="true" />
      {t("common.assistant")}
    </button>
  );
}
