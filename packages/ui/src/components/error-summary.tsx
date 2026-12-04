import { Portal } from "radix-ui";
import { cn } from "../lib/cn";

export interface ErrorSummaryItem {
  /** The `data-field` of the element around the field, which this item scrolls to and focuses. */
  field: string;
  /** What to check, in a few words: «cliente», «fecha». */
  label: string;
}

interface ErrorSummaryProps {
  items: ErrorSummaryItem[];
  /** Before the list: «Revisa». */
  title: string;
  dismissLabel: string;
  onDismiss: () => void;
  /**
   * Floats at the foot of the screen (above the phone's bottom navigation) and leaves room for itself at the end
   * of the page, so it never covers the last button. Off inside a dialog, where it sits in the flow.
   */
  floating?: boolean;
}

/** Scrolls to a field marked with `data-field` and focuses its invalid control, or the first control in it. */
export function focusField(field: string) {
  const box = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (!box) return;
  const control =
    box.querySelector<HTMLElement>("[aria-invalid=true]") ??
    box.querySelector<HTMLElement>("input, select, textarea, button, [tabindex]") ??
    box;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  control.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  control.focus({ preventScroll: true });
}

/** What a failed save left to fix, each item a link to its field. Stays until fixed or dismissed. */
export function ErrorSummary({ items, title, dismissLabel, onDismiss, floating = true }: ErrorSummaryProps) {
  if (items.length === 0) return null;
  const notice = (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive-soft py-2 pr-1.5 pl-3 text-sm text-destructive",
        floating && "pointer-events-auto w-full max-w-xl shadow-floating",
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="mt-0.5 size-4 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </svg>
      <p className="m-0 min-w-0 flex-1">
        <span className="font-medium">{title}:</span>{" "}
        {items.map((item, i) => (
          <span key={item.field}>
            {i > 0 && <span aria-hidden="true"> · </span>}
            <button
              type="button"
              onClick={() => focusField(item.field)}
              className="cursor-pointer border-0 bg-transparent p-0 text-left text-destructive underline decoration-destructive/40 underline-offset-2 hover:decoration-destructive"
            >
              {item.label}
            </button>
          </span>
        ))}
      </p>
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={onDismiss}
        className="-my-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-destructive hover:bg-destructive/10 pointer-coarse:-my-2 pointer-coarse:size-9"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
  if (!floating) return notice;
  return (
    <>
      {/* Room at the end of the page, so the notice doesn't cover the last button */}
      <div aria-hidden="true" className="h-16 shrink-0" />
      {/* Portalled: the page's entrance animation would make `fixed` relative to the page instead of the window */}
      <Portal.Root className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-6">
        {notice}
      </Portal.Root>
    </>
  );
}
