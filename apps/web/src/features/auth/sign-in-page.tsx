import { useTranslation, Trans } from "react-i18next";
import { useEffect, useState } from "react";
import { buttonVariants } from "@cuentalibre/ui/components/button";
import { cn } from "@cuentalibre/ui/lib/cn";
import { Link, useSearchParams } from "react-router";
import { Input } from "@cuentalibre/ui/components/input";
import { Field } from "@/features/sales/form-fields";
import { authErrorMessage, oauthErrorMessage, signIn, signInMethods } from "./auth-api";
import { PasswordInput } from "./password-input";
import { AuthForm, AuthLayout, runAction } from "./auth-layout";
import { GoogleSignIn } from "./google-sign-in";
import { DEMO_PATH, FORGOT_PASSWORD_PATH, SIGN_UP_PATH, leaveDemo, reloadAt, signInQuery } from "./session";

export function SignInPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [searchParams] = useSearchParams();
  // Sent here when the session ended, or from a page that needed one: back there once signed in
  const { expired, back } = signInQuery(searchParams);
  const [pending, setPending] = useState(false);
  // Google sends people back here with ?error= when signing in with it fails
  const [error, setError] = useState(() => oauthErrorMessage(searchParams.get("error")));
  // Resetting a forgotten password needs an instance that sends email
  const [canReset, setCanReset] = useState(false);

  useEffect(() => {
    let active = true;
    void signInMethods().then(({ email }) => active && setCanReset(email));
    return () => {
      active = false;
    };
  }, []);

  const submit = () =>
    runAction(
      async () => {
        await signIn(email.trim(), password);
        leaveDemo();
        reloadAt(back);
      },
      setPending,
      setError,
      authErrorMessage,
    );

  return (
    <AuthLayout
      title={expired ? t("auth.signIn.signInPage.session") : t("auth.signIn.signInPage.new")}
      description={expired ? t("auth.signIn.signInPage.sessionWithoutActivity") : undefined}
      footer={
        <>
          <span>
            <Trans
              t={t}
              i18nKey="auth.signIn.signInPage.accountCreateAccount"
              components={{ action: <Link to={SIGN_UP_PATH} className={buttonVariants({ variant: "link" })} /> }}
            />
          </span>
          <a href={DEMO_PATH} className={buttonVariants({ variant: "link" })}>
            {t("auth.tryDemo")}
          </a>
        </>
      }
    >
      <GoogleSignIn intent="sign-in" returnPath={back} onError={setError} />
      <AuthForm onSubmit={submit} submitLabel={t("auth.signIn.signInPage.submitLabel")} pending={pending} error={error}>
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
        <Field
          label={t("auth.signIn.signInPage.password")}
          action={
            canReset && (
              <Link to={FORGOT_PASSWORD_PATH} className={cn(buttonVariants({ variant: "link" }), "text-sm")}>
                {t("auth.forgotPasswordLink.forgotPassword")}
              </Link>
            )
          }
        >
          {(props) => (
            <PasswordInput
              {...props}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          )}
        </Field>
      </AuthForm>
    </AuthLayout>
  );
}
