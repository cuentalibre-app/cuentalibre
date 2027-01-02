import type { ReactNode } from "react";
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
  /** What happened: «No se ha podido guardar». */
  title: string;
  /** Before the list: «Revisa estos campos». */
  lead: string;
  dismissLabel: string;
  onDismiss: () => void;
  /**
   * Floats at the foot of the screen (above the phone's bottom navigation) and leaves room for itself at the end
   * of the page, so it never covers the last button. Off inside a dialog, where it sits in the flow.
   */
  floating?: boolean;
  /** A way out that isn't in a field, such as a button, under the list. */
  children?: ReactNode;
}

/**
 * Brings a control into view and focuses it. On touch screens it only scrolls: focusing a text field would pop up
 * the keyboard over the form.
 */
function reveal(control: HTMLElement) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  control.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
  if (!window.matchMedia("(pointer: coarse)").matches) control.focus({ preventScroll: true });
}

/**
 * Scrolls to a field marked with `data-field` and focuses its invalid control, or the first control in it.
 * A folded section around it (a body named by a collapsed toggle's `aria-controls`) is unfolded first.
 */
export function focusField(field: string) {
  const box = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (!box) return;
  for (let el = box.parentElement; el; el = el.parentElement) {
    if (!el.id) continue;
    document.querySelector<HTMLElement>(`[aria-controls="${CSS.escape(el.id)}"][aria-expanded="false"]`)?.click();
  }
  requestAnimationFrame(() =>
    reveal(
      box.querySelector<HTMLElement>("[aria-invalid=true]") ??
        box.querySelector<HTMLElement>("input, select, textarea, button, [tabindex]") ??
        box,
    ),
  );
}

/**
 * After a failed save, brings the first invalid control into view, once the errors have rendered.
 * `within` narrows the search, such as to an open dialog.
 */
export function revealFirstInvalid(within = "") {
  requestAnimationFrame(() => {
    const control = document.querySelector<HTMLElement>(`${within} [aria-invalid=true]`.trim());
    if (control) reveal(control);
  });
}

/** What a form has left to fix, such as after a failed save, each item a link to its field. Stays until fixed or dismissed. */
export function ErrorSummary({
  items,
  title,
  lead,
  dismissLabel,
  onDismiss,
  floating = true,
  children,
}: ErrorSummaryProps) {
  if (items.length === 0) return null;
  const notice = (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive-soft py-3.5 pr-2 pl-4 text-sm text-destructive",
        floating && "pointer-events-auto w-full max-w-md shadow-floating",
      )}
    >
      <svg
        viewBox="0 0 24 24"
        className="mt-px size-5 shrink-0"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="m15 9-6 6M9 9l6 6" />
      </svg>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="m-0 font-semibold">{title}</p>
        <p className="m-0 text-foreground">
          {lead}:{" "}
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
        {children}
      </div>
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={onDismiss}
        className="-mt-1 grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border-0 bg-transparent text-destructive hover:bg-destructive/10 pointer-coarse:-mt-2 pointer-coarse:size-9"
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
      <div aria-hidden="true" className="h-24 shrink-0" />
      {/* Portalled: the page's entrance animation would make `fixed` relative to the page instead of the window */}
      <Portal.Root className="pointer-events-none fixed inset-x-0 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4 lg:bottom-6">
        {notice}
      </Portal.Root>
    </>
  );
}
