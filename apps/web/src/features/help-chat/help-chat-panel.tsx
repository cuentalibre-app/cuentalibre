import { useTranslation } from "react-i18next";
import { useEffect, useRef } from "react";
import { SquarePen, X } from "lucide-react";
import { Button } from "@cuentalibre/ui/components/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@cuentalibre/ui/components/tooltip";
import { cn } from "@cuentalibre/ui/lib/cn";
import { HelpChat } from "./help-chat";
import { resetHelpChat, setHelpChatOpen, useHelpChat } from "./help-chat-store";

export const HELP_CHAT_PANEL_ID = "help-chat-panel";
export const HELP_CHAT_FAB_ID = "help-chat-fab";

/**
 * The assistant on desktop: a window floating over the bottom-right corner, growing out of the round
 * button that opens it. It never takes room from the page, and the page stays usable while it is open.
 */
export function HelpChatPanel({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { open, messages } = useHelpChat();
  const panel = useRef<HTMLElement>(null);

  // Opening puts the cursor in the question box; closing hands focus back to the button
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open) panel.current?.querySelector("textarea")?.focus({ preventScroll: true });
    else if (wasOpen.current && panel.current?.contains(document.activeElement)) {
      document.getElementById(HELP_CHAT_FAB_ID)?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <aside
      ref={panel}
      id={HELP_CHAT_PANEL_ID}
      aria-label={t("common.assistant")}
      inert={!open}
      onKeyDown={(e) => e.key === "Escape" && setHelpChatOpen(false)}
      className={cn(
        // Anchored where the button sits, so it grows out of it and shrinks back into it
        "fixed right-6 bottom-6 z-30 flex w-[25rem] origin-bottom-right flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-floating",
        "h-[min(40rem,calc(100dvh-var(--banners-h,0px)-3rem))]",
        "transition-[scale,translate,opacity] motion-reduce:transition-none",
        open
          ? "translate-y-0 scale-100 opacity-100 duration-300 ease-(--ease-out)"
          : "pointer-events-none translate-y-2 scale-[0.6] opacity-0 duration-200 ease-(--ease-in-out)",
        className,
      )}
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-divider pr-2 pl-4">
        <h2 className="m-0 text-md font-semibold tracking-tight">{t("common.assistant")}</h2>
        <TooltipProvider delayDuration={200}>
          <div className="flex items-center gap-0.5">
            {messages.length > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("help.chat.newConversation")}
                    onClick={resetHelpChat}
                  >
                    <SquarePen strokeWidth={1.8} aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="bottom">{t("help.chat.newConversation")}</TooltipContent>
              </Tooltip>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("help.chat.close")}
                  onClick={() => setHelpChatOpen(false)}
                >
                  <X strokeWidth={1.8} aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom">{t("common.close")}</TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </div>
      <HelpChat />
    </aside>
  );
}
