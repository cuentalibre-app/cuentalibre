import { t } from "@/i18n";
import { cn } from "@cuentalibre/ui/lib/cn";
import { MIN_PASSWORD_LENGTH } from "./auth-api";
import { passwordStrength, type PasswordStrength } from "./password-strength";

const LEVELS: Record<PasswordStrength, { label: string; advice?: string; bar: string; text: string }> = {
  0: {
    get label() {
      return t("auth.passwordMeter.levels.0Label");
    },
    get advice() {
      return t("auth.passwordMeter.levels.0Advice", { MIN_PASSWORD_LENGTH });
    },
    bar: "bg-destructive",
    text: "text-destructive",
  },
  1: {
    get label() {
      return t("auth.passwordMeter.levels.1Label");
    },
    get advice() {
      return t("auth.passwordMeter.levels.1Advice");
    },
    bar: "bg-destructive",
    text: "text-destructive",
  },
  2: {
    get label() {
      return t("auth.passwordMeter.levels.2Label");
    },
    get advice() {
      return t("auth.passwordMeter.levels.2Advice");
    },
    bar: "bg-warning",
    text: "text-warning",
  },
  3: {
    get label() {
      return t("auth.passwordMeter.levels.3Label");
    },
    bar: "bg-success",
    text: "text-success",
  },
  4: {
    get label() {
      return t("auth.passwordMeter.levels.4Label");
    },
    bar: "bg-success",
    text: "text-success",
  },
};

/** The hint under a new password: the minimum length, then advice to make it harder to guess. */
export function newPasswordHint(password: string) {
  return password
    ? LEVELS[passwordStrength(password)].advice
    : t("auth.passwordMeter.newPasswordHint.message", { MIN_PASSWORD_LENGTH });
}

/** Four bars and a word for how hard the new password is to guess; nothing until something is typed. */
export function PasswordMeter({ password }: { password: string }) {
  if (!password) return null;
  const strength = passwordStrength(password);
  const level = LEVELS[strength];
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-1 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((step) => (
          <span
            key={step}
            className={cn(
              "h-1 flex-1 rounded-full transition-colors",
              step <= Math.max(strength, 1) ? level.bar : "bg-muted",
            )}
          />
        ))}
      </div>
      <span role="status" className={cn("text-xs font-medium", level.text)}>
        {level.label}
      </span>
    </div>
  );
}
