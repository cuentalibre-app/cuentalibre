import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../lib/cn";

/**
 * The one clickable control. Pick a variant for its weight and a size for where it sits:
 * - default (40px) next to inputs and selects, in toolbars and dialog footers, and in page headers
 *   (which shrink their actions to 32px on desktop);
 * - `sm` (32px) inside a card or a row;
 * - `xl` (52px) for the main action at the foot of a phone screen;
 * - `icon` / `icon-sm` for a button that is only an icon (give it an aria-label).
 * `chip` is a small pill that toggles (aria-pressed) or picks a preset; `link` is inline text.
 * A card's "Ver todas" is a <SeeAllLink>, not a button.
 */
const variants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap no-underline transition-[color,background-color,border-color,opacity,scale] duration-150 ease-out active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary-fill font-semibold text-primary-foreground hover:bg-primary-fill-hover",
        secondary: "border border-border bg-secondary text-secondary-foreground hover:border-input hover:bg-muted",
        ghost: "text-foreground hover:bg-accent",
        destructive: "bg-destructive font-semibold text-destructive-foreground hover:opacity-90",
        chip: "border border-input bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary",
        link: "text-primary underline-offset-2 hover:text-primary-hover hover:underline active:scale-100",
      },
      size: {
        sm: "h-8 px-3 text-base",
        lg: "h-10 px-4 text-md", // default (40px), the height of inputs and selects
        xl: "h-13 rounded-xl px-5 text-md", // primary mobile actions (52px)
        icon: "size-10 px-0",
        "icon-sm": "size-8 px-0 text-muted-foreground hover:text-foreground pointer-coarse:size-10 [&_svg]:size-4",
      },
    },
    compoundVariants: [
      // Chips are pills a notch smaller than a button, whatever the size
      { variant: "chip", class: "h-8 rounded-full px-3 text-sm [&_svg]:size-4" },
      // Links flow with the text around them
      { variant: "link", class: "inline h-auto px-0 text-[length:inherit] whitespace-normal" },
    ],
    defaultVariants: {
      variant: "primary",
      size: "lg",
    },
  },
);

/**
 * The classes merged, so a variant's or size's override (the link's `inline px-0`) replaces the base
 * class it contradicts instead of losing to it in the stylesheet, also on a <Link> styled as a button.
 */
const buttonVariants = (props?: Parameters<typeof variants>[0]) => cn(variants(props));

export type ButtonProps = ComponentProps<"button"> & VariantProps<typeof variants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(variants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
