import { useLayoutEffect, useRef } from "react";

/*
 * On a phone, focusing a text field raises the keyboard over half the screen. A dialog or sheet
 * that opens with its first field focused shows up already covered, so on touch screens it opens
 * with the panel focused instead and the keyboard waits for a tap on the field.
 * Mouse and keyboard users keep the focus on the first field, ready to type.
 */

const NOT_TYPED = new Set(["checkbox", "radio", "button", "submit", "reset", "file", "range", "color", "image"]);

export const isTouchScreen = () => window.matchMedia("(pointer: coarse)").matches;

function raisesKeyboard(element: Element | null): boolean {
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLInputElement) return !NOT_TYPED.has(element.type);
  return element instanceof HTMLElement && element.isContentEditable;
}

/** Moves the focus from a field inside the panel to the panel itself, before the keyboard shows. */
function lowerKeyboard(panel: HTMLElement) {
  if (raisesKeyboard(document.activeElement) && panel.contains(document.activeElement)) {
    panel.focus({ preventScroll: true });
  }
}

/**
 * Wraps a panel's `onOpenAutoFocus`: the caller's handler runs first, then on touch screens
 * the panel keeps the focus rather than the first field.
 */
export function withClosedKeyboard(onOpenAutoFocus?: (event: Event) => void) {
  return (event: Event) => {
    onOpenAutoFocus?.(event);
    if (!isTouchScreen()) return;
    const panel = event.currentTarget as HTMLElement;
    if (!event.defaultPrevented) {
      event.preventDefault();
      panel.focus({ preventScroll: true });
    }
    lowerKeyboard(panel);
  };
}

/**
 * A field with `autoFocus` takes the focus as it mounts, before the panel's `onOpenAutoFocus`
 * (which then never fires). Rendered last inside the panel, this undoes it on touch screens
 * for fields that are not our `Input` or `Textarea`, which already skip `autoFocus` there.
 */
export function ClosedKeyboardGuard() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current?.parentElement?.closest<HTMLElement>("[role=dialog]");
    if (panel && isTouchScreen()) lowerKeyboard(panel);
  }, []);
  return <span ref={ref} hidden />;
}

/**
 * Callback ref that keeps a panel docked to the bottom of the screen sitting on top of the
 * keyboard. iOS doesn't shrink the layout viewport when the keyboard opens, and while it's open
 * it scrolls the page to the field and drags fixed elements along, so no formula over the
 * viewport sizes holds. Instead this measures where the panel's bottom landed against where the
 * visible area ends (both in layout-viewport coordinates) and moves it by the difference, on
 * every viewport resize or scroll. The panel reads `--keyboard-inset` (its bottom) and
 * `--visible-height` (its height limit). Over the keyboard there's no home indicator to clear,
 * so `--safe-bottom` drops the safe-area inset meanwhile.
 */
export function keepAboveKeyboard(el: HTMLElement | null) {
  const viewport = window.visualViewport;
  if (!el || !viewport) return;
  let inset = 0;
  const update = () => {
    // Where the panel rests: without the slide-in or drag transform, and as if the eased move
    // to the last inset were over
    const style = getComputedStyle(el);
    const shift = style.transform === "none" ? 0 : new DOMMatrixReadOnly(style.transform).m42;
    const easing = inset - (parseFloat(style.bottom) || 0);
    const bottom = el.getBoundingClientRect().bottom - shift - easing;
    const next = Math.max(0, Math.round(inset + bottom - (viewport.offsetTop + viewport.height)));
    el.style.setProperty("--visible-height", `${viewport.height}px`);
    if (next === inset) return;
    inset = next;
    el.style.setProperty("--keyboard-inset", `${inset}px`);
    if (inset > 0) el.style.setProperty("--safe-bottom", "0px");
    else el.style.removeProperty("--safe-bottom");
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  window.addEventListener("scroll", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
    window.removeEventListener("scroll", update);
  };
}
