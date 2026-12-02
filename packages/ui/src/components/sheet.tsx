import type { ComponentProps } from "react";
import { Dialog as Primitive } from "radix-ui";
import { cn } from "../lib/cn";
import { useDragToDismiss, useMergedRefs } from "../lib/drag-to-dismiss";
import { ClosedKeyboardGuard, keepAboveKeyboard, withClosedKeyboard } from "../lib/touch-keyboard";
import { ModalCloseButton, ModalHandle, modalOverlayClass, modalPanelClass, modalTitleClass } from "./dialog";

export const Sheet = Primitive.Root;
export const SheetTrigger = Primitive.Trigger;
export const SheetClose = Primitive.Close;

/**
 * Panel that slides up from the bottom of a phone screen, docked to its edge so nothing behind shows
 * under it, with the same look as a dialog:
 * grab handle, title and round close button. Scrolls on its own when its content is taller than the screen,
 * and a finger dragging it down closes it.
 */
export function SheetContent({
  title,
  className,
  bodyClassName,
  children,
  ref,
  onOpenAutoFocus,
  ...props
}: ComponentProps<typeof Primitive.Content> & {
  title: string;
  /** Classes for the scrolling body, such as handing the scroll to content that scrolls on its own. */
  bodyClassName?: string;
}) {
  const panelRef = useMergedRefs(ref, useDragToDismiss<HTMLDivElement>(), keepAboveKeyboard);
  return (
    <Primitive.Portal>
      <Primitive.Overlay className={modalOverlayClass} />
      <Primitive.Content
        ref={panelRef}
        aria-describedby={undefined}
        className={cn(
          modalPanelClass,
          "fixed inset-x-0 bottom-(--keyboard-inset,0px) max-h-[min(85dvh,calc(var(--visible-height,100dvh)-1rem))] rounded-b-none border-x-0 border-b-0 transition-[bottom,max-height] duration-250 ease-out motion-reduce:transition-none pb-[max(0.75rem,var(--safe-bottom,env(safe-area-inset-bottom)))] data-[state=closed]:animate-sheet-out data-[state=open]:animate-sheet-in",
          className,
        )}
        onOpenAutoFocus={withClosedKeyboard(onOpenAutoFocus)}
        {...props}
      >
        <ModalHandle className="mt-2.5" />
        <div className="flex shrink-0 items-center justify-between gap-4 px-6 pt-3.5 pb-2">
          <Primitive.Title className={modalTitleClass}>{title}</Primitive.Title>
          <ModalCloseButton />
        </div>
        <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-4", bodyClassName)}>
          {children}
        </div>
        <ClosedKeyboardGuard />
      </Primitive.Content>
    </Primitive.Portal>
  );
}
