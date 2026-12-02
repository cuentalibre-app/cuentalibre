import { useTranslation } from "react-i18next";
import { BotMessageSquare } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { HELP_CHAT_FAB_ID, HELP_CHAT_PANEL_ID } from "./help-chat-panel";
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
 * Opens the assistant on desktop: a round button in the bottom-right corner that the floating window
 * grows out of, hidden while the window is open (it closes from its own header).
 */
export function HelpChatFab({ className }: { className?: string }) {
  const { t } = useTranslation();
  const available = useHelpChatAvailable();
  const { open } = useHelpChat();
  if (!available) return null;

  return (
    <TooltipProvider delayDuration={200}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            id={HELP_CHAT_FAB_ID}
            type="button"
            aria-label={t("common.assistant")}
            aria-expanded={open}
            aria-controls={HELP_CHAT_PANEL_ID}
            onClick={toggleHelpChat}
            tabIndex={open ? -1 : undefined}
            className={cn(
              "fixed right-6 bottom-6 z-20 flex size-12 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground shadow-floating",
              "transition-[scale,opacity,background-color] duration-200 ease-out hover:bg-muted active:scale-95 motion-reduce:transition-none",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              open && "pointer-events-none scale-75 opacity-0",
              className,
            )}
          >
            <BotMessageSquare className="size-5" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent side="left">{t("common.assistant")}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
