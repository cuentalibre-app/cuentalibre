import { useTranslation, Trans } from "react-i18next";
import { useState } from "react";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { Link } from "react-router";
import { Check } from "lucide-react";
import { Input } from "@cuentalibre/ui/components/input";
import { Field } from "@/features/sales/form-fields";
import { authErrorMessage, requestPasswordReset } from "./auth-api";
import { AuthForm, AuthLayout, runAction } from "./auth-layout";
import { SIGN_IN_PATH } from "./session";

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = () =>
    runAction(
      async () => {
        await requestPasswordReset(email.trim());
        setSentTo(email.trim());
        setPending(false);
      },
      setPending,
      setError,
      authErrorMessage,
    );

  return (
    <AuthLayout
      title={t("auth.forgotPassword.forgotPasswordPage.password")}
      description={t("auth.forgotPassword.forgotPasswordPage.description")}
      footer={
        <Link to={SIGN_IN_PATH} className={buttonVariants({ variant: "link" })}>
          {t("auth.forgotPassword.backToSignIn")}
        </Link>
      }
    >
      {sentTo ? (
        <p role="status" className="m-0 flex gap-2 text-md text-pretty">
          <Check className="mt-1 size-4 shrink-0 text-success" aria-hidden="true" />
          <span>
            <Trans
              t={t}
              i18nKey="auth.forgotPassword.forgotPasswordPage.account"
              values={{ sentTo }}
              components={{ span: <span className="font-medium break-all" /> }}
            />
          </span>
        </p>
      ) : (
        <AuthForm
          onSubmit={submit}
          submitLabel={t("auth.forgotPassword.forgotPasswordPage.send")}
          pending={pending}
          error={error}
        >
          <Field label={t("common.email")}>
            {(props) => (
              <Input
                {...props}
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </Field>
        </AuthForm>
      )}
    </AuthLayout>
  );
}
