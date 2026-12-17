import { useTranslation } from "react-i18next";
import { useState } from "react";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { Link, useSearchParams } from "react-router";
import { Field } from "@/features/sales/form-fields";
import { MIN_PASSWORD_LENGTH, authErrorMessage, oauthErrorMessage, resetPassword } from "./auth-api";
import { PasswordMeter, newPasswordHint } from "./password-meter";
import { PasswordInput } from "./password-input";
import { AuthButton, AuthForm, AuthLayout, runAction } from "./auth-layout";
import { FORGOT_PASSWORD_PATH, SIGN_IN_PATH, reloadAt } from "./session";

/** Where the emailed link lands, with `?token=`, or `?error=` if it no longer works. */
export function ResetPasswordPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(() =>
    token ? null : oauthErrorMessage(searchParams.get("error") ?? "INVALID_TOKEN"),
  );

  const submit = () =>
    runAction(
      async () => {
        await resetPassword(token!, password);
        setDone(true);
      },
      setPending,
      setError,
      authErrorMessage,
    );

  if (done)
    return (
      <AuthLayout
        title={t("auth.resetPassword.resetPasswordPage.password")}
        description={t("auth.resetPassword.resetPasswordPage.closed")}
      >
        {/* A full load, in case this tab had a session: it has just ended */}
        <AuthButton onClick={() => reloadAt(SIGN_IN_PATH)}>
          {t("auth.resetPassword.resetPasswordPage.message")}
        </AuthButton>
      </AuthLayout>
    );

  return (
    <AuthLayout
      title={t("auth.resetPassword.resetPasswordPage.passwordNew")}
      description={t("auth.resetPassword.resetPasswordPage.description")}
      footer={
        <Link to={FORGOT_PASSWORD_PATH} className={buttonVariants({ variant: "link" })}>
          {t("auth.resetPassword.requestNewLink")}
        </Link>
      }
    >
      {token ? (
        <AuthForm
          onSubmit={submit}
          submitLabel={t("auth.resetPassword.resetPasswordPage.changePassword")}
          pending={pending}
          error={error}
        >
          <Field label={t("auth.resetPassword.resetPasswordPage.passwordNew2")} hint={newPasswordHint(password)}>
            {(props) => (
              <>
                <PasswordInput
                  {...props}
                  autoComplete="new-password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <PasswordMeter password={password} />
              </>
            )}
          </Field>
        </AuthForm>
      ) : (
        <p role="alert" className="m-0 rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </AuthLayout>
  );
}
