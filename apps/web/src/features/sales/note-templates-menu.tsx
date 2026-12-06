import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { NoteTemplate } from "@cuentalibre/contracts";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@cuentalibre/ui/components/dropdown-menu";
import { selectTriggerClass } from "@cuentalibre/ui/components/select";
import { cn } from "@cuentalibre/ui/lib/cn";

/**
 * Picks any number of saved notes. The button names the chosen ones; `children`
 * go at the end of the list, for actions on the notes themselves.
 */
export function NoteTemplatesMenu({
  templates,
  isChecked,
  onCheckedChange,
  placeholder,
  children,
  ...trigger
}: {
  templates: NoteTemplate[];
  isChecked: (template: NoteTemplate) => boolean;
  onCheckedChange: (template: NoteTemplate, checked: boolean) => void;
  placeholder: string;
  children?: ReactNode;
  id?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  const chosen = templates.filter(isChecked);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(selectTriggerClass, "w-full min-w-0")} {...trigger}>
        <span className={cn("min-w-0 flex-1 truncate", !chosen.length && "text-muted-foreground")}>
          {chosen.length ? chosen.map((t) => t.title).join(", ") : placeholder}
        </span>
        <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) max-w-[calc(100vw-2rem)]">
        {templates.length === 0 && (
          <p className="m-0 px-3 py-2 text-sm text-muted-foreground">No hay notas guardadas.</p>
        )}
        {templates.map((t) => (
          <DropdownMenuCheckboxItem
            key={t.id}
            checked={isChecked(t)}
            onCheckedChange={(checked) => onCheckedChange(t, checked)}
            // Stays open, to pick several in a row
            onSelect={(e) => e.preventDefault()}
          >
            <span className="min-w-0 truncate">{t.title}</span>
          </DropdownMenuCheckboxItem>
        ))}
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
