import { Sparkles } from "lucide-react";
import { cn } from "@cuentalibre/ui/lib/cn";

/** Marks the actions that read a document with AI, in the brand colour so they stand apart from plain uploads. */
export function AiIcon({ className }: { className?: string }) {
  return <Sparkles className={cn("text-primary", className)} strokeWidth={1.8} aria-hidden="true" />;
}
