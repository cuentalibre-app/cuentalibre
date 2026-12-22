import { cn } from "@cuentalibre/ui/lib/cn";
import logoDark from "./logos/verifactu-dark.webp";
import logo from "./logos/verifactu.webp";

/**
 * The VERI*FACTU logo, read aloud as `label`. Its blue is too dark for the dark
 * theme: there a copy with a lighter blue replaces it.
 */
export function VerifactuLogo({ label, className }: { label: string; className?: string }) {
  return (
    <>
      <img src={logo} alt="" width={360} height={85} className={cn("w-auto dark:hidden", className)} />
      <img src={logoDark} alt="" width={360} height={85} className={cn("hidden w-auto dark:block", className)} />
      <span className="sr-only">{label}</span>
    </>
  );
}
