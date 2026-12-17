import { t } from "@/i18n";
import { useTranslation, Trans } from "react-i18next";
import { useEffect, useState, type ComponentType, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import { Check, KeyRound, ShieldCheck } from "lucide-react";
import type { LinkedProvider } from "@cuentalibre/contracts";
import { Badge } from "@cuentalibre/ui/components/badge";
import { Button } from "@cuentalibre/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import {
  authErrorMessage,
  changePassword,
  createPassword,
  currentUser,
  linkGoogle,
  linkedAccounts,
  MIN_PASSWORD_LENGTH,
  oauthErrorMessage,
  signInMethods,
  unlinkAccount,
  type LinkedAccount,
} from "@/features/auth/auth-api";
import { VerifyEmailDialog } from "@/features/auth/email-code";
import { ForgotPasswordLink } from "@/features/auth/forgot-password-link";
import { PasswordMeter, newPasswordHint } from "@/features/auth/password-meter";
import { AppleLogo, GoogleLogo } from "@/features/auth/provider-logos";
import { sessionState } from "@/features/auth/session";
import { Field, Section } from "@/features/sales/form-fields";
import { ACCESS_PATH } from "./settings-model";
import { ConfirmDialog, SettingsHeader } from "./settings-parts";
import { userStore, useUserSettings } from "./user-store";
import { Page } from "@/components/page";

const PROVIDERS: { value: LinkedProvider; name: string; Logo: ComponentType<{ className?: string }> }[] = [
  {
    value: "google",
    get name() {
      return t("settings.access.providers.name");
    },
    Logo: GoogleLogo,
  },
  {
    value: "apple",
    get name() {
      return t("settings.access.providers.name2");
    },
    Logo: AppleLogo,
  },
];

const dateFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" });

export function AccessPage() {
  const { t } = useTranslation();
  const { profile, access } = useUserSettings();
  const connected = sessionState() === "connected";
  const [twoFactorOpen, setTwoFactorOpen] = useState(false);
  const [disableOpen, setDisableOpen] = useState(false);
  const [unlink, setUnlink] = useState<LinkedProvider | null>(null);
  const [linking, setLinking] = useState<LinkedProvider | null>(null);
  const [notice, setNotice] = useState("");

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.access.accessPage.access")}
          description={t("settings.access.accessPage.description")}
        />

        {notice && (
          <p role="status" className="m-0 flex items-center gap-2 text-sm text-success">
            <Check className="size-4" aria-hidden="true" />
            {notice}
          </p>
        )}

        <Section title={t("settings.access.accessPage.detailsAccess")} index={0}>
          <dl className="m-0 flex flex-col divide-y divide-divider">
            {connected ? (
              <AccountEmailRow />
            ) : (
              <Row label={t("settings.access.accessPage.email")}>
                <span className="font-medium break-all">{profile.email}</span>
              </Row>
            )}
            {connected ? (
              <AccountPasswordRow />
            ) : (
              <PasswordRow
                changedAt={access.passwordChangedAt}
                change={async () => {
                  userStore.updateAccess({ passwordChangedAt: new Date().toISOString().slice(0, 10) });
                }}
              />
            )}
            {/* Only a mock-up: hidden on real accounts until the API asks for the code when signing in */}
            {!connected && (
              <Row
                label={t("settings.access.accessPage.code")}
                action={
                  access.twoFactor ? (
                    <Button variant="secondary" onClick={() => setDisableOpen(true)}>
                      {t("common.deactivate")}
                    </Button>
                  ) : (
                    <Button variant="secondary" onClick={() => setTwoFactorOpen(true)}>
                      <ShieldCheck aria-hidden="true" />
                      {t("common.activate")}
                    </Button>
                  )
                }
              >
                <Badge tone={access.twoFactor ? "success" : "neutral"} className="self-start">
                  {access.twoFactor ? t("settings.access.accessPage.badge") : t("settings.access.accessPage.badge2")}
                </Badge>
                <span className="text-sm text-muted-foreground">{t("settings.access.accessPage.code2")}</span>
              </Row>
            )}
          </dl>
        </Section>

        {connected ? (
          <LinkedAccountsSection />
        ) : (
          <Section title={t("settings.access.accessPage.accounts")} index={1}>
            <p className="m-0 max-w-3xl text-muted-foreground">{t("settings.access.accessPage.account")}</p>
            <ul className="m-0 flex list-none flex-col divide-y divide-divider p-0">
              {PROVIDERS.map(({ value, name, Logo }) => {
                const email = access.linked[value];
                return (
                  <ProviderRow
                    key={value}
                    name={name}
                    logo={<Logo className="size-5" />}
                    email={email}
                    action={
                      email ? (
                        <Button variant="secondary" onClick={() => setUnlink(value)}>
                          {t("settings.access.unlink")}
                        </Button>
                      ) : (
                        <Button variant="secondary" onClick={() => setLinking(value)}>
                          {t("settings.access.link")}
                        </Button>
                      )
                    }
                  />
                );
              })}
            </ul>
          </Section>
        )}
      </Page>

      <TwoFactorDialog
        open={twoFactorOpen}
        onOpenChange={setTwoFactorOpen}
        email={profile.email}
        onEnabled={() => {
          userStore.updateAccess({ twoFactor: true });
          setNotice(t("settings.access.notices.twoFactorOn"));
        }}
      />
      <ConfirmDialog
        open={disableOpen}
        onOpenChange={setDisableOpen}
        title={t("settings.access.accessPage.code3")}
        confirmLabel={t("settings.access.accessPage.confirmLabel")}
        danger
        onConfirm={() => {
          userStore.updateAccess({ twoFactor: false });
          setNotice(t("settings.access.notices.twoFactorOff"));
        }}
      >
        <p className="m-0">{t("settings.access.accessPage.password")}</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={unlink !== null}
        onOpenChange={(open) => !open && setUnlink(null)}
        title={t("settings.access.accessPage.title", {
          value: unlink === "apple" ? t("settings.access.appleAccount") : t("settings.access.googleAccount"),
        })}
        confirmLabel={t("settings.access.accessPage.confirmLabel2")}
        danger
        onConfirm={() => {
          if (!unlink) return;
          const linked = { ...access.linked };
          delete linked[unlink];
          userStore.updateAccess({ linked });
          setNotice(t("settings.access.notices.unlinked"));
        }}
      >
        <p className="m-0">{t("settings.access.accessPage.description2")}</p>
      </ConfirmDialog>
      <LinkDialog
        provider={linking}
        defaultEmail={profile.email}
        onOpenChange={(open) => !open && setLinking(null)}
        onLinked={(provider, email) => {
          userStore.updateAccess({ linked: { ...access.linked, [provider]: email } });
          setNotice(t("settings.access.notices.linked"));
        }}
      />
    </TooltipProvider>
  );
}

/**
 * The user's email, and whether it is verified, with a way to verify it with a
 * code. Verifying it lets Google link itself to the account when signing in.
 */
function AccountEmailRow() {
  const { t } = useTranslation();
  const [state, setState] = useState<{ email: string; verified: boolean; canSend: boolean } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([currentUser(), signInMethods()])
      .then(
        ([user, methods]) =>
          active && setState({ email: user.email, verified: user.emailVerified, canSend: methods.email }),
      )
      .catch((failure: unknown) => active && setError(authErrorMessage(failure)));
    return () => {
      active = false;
    };
  }, []);

  // Instances that can't send email don't verify, so there is nothing to say about it
  const showStatus = state && (state.verified || state.canSend);

  return (
    <Row
      label={t("settings.access.accountEmailRow.email")}
      action={
        state &&
        !state.verified &&
        state.canSend && (
          <Button variant="secondary" onClick={() => setVerifying(true)}>
            {t("settings.access.verifyEmail")}
          </Button>
        )
      }
    >
      <span className="font-medium break-all">{state?.email ?? "…"}</span>
      {showStatus && (
        <Badge tone={state.verified ? "success" : "warning"} className="self-start">
          {state.verified ? t("settings.access.accountEmailRow.badge") : t("settings.access.accountEmailRow.without")}
        </Badge>
      )}
      {showStatus && !state.verified && (
        <span className="text-sm text-muted-foreground">{t("settings.access.accountEmailRow.without2")}</span>
      )}
      {notice && (
        <span role="status" className="flex items-center gap-2 text-sm text-success">
          <Check className="size-4" aria-hidden="true" />
          {notice}
        </span>
      )}
      {error && (
        <span role="alert" className="rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
          {error}
        </span>
      )}
      {state && (
        <VerifyEmailDialog
          email={state.email}
          open={verifying}
          onOpenChange={setVerifying}
          onVerified={(email) => {
            setState({ ...state, email, verified: true });
            setNotice(t("settings.access.notices.emailVerified"));
            userStore.emailVerified(email);
          }}
        />
      )}
    </Row>
  );
}

/** The user's real password, if they have one: people who only sign in with Google don't. */
function AccountPasswordRow() {
  const { t } = useTranslation();
  const [state, setState] = useState<{ hasPassword: boolean; changedAt: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState(false);

  useEffect(() => {
    let active = true;
    currentUser()
      .then((user) => active && setState({ hasPassword: user.hasPassword, changedAt: user.passwordChangedAt }))
      .catch((failure: unknown) => active && setError(authErrorMessage(failure)));
    return () => {
      active = false;
    };
  }, []);

  if (state?.hasPassword) {
    return (
      <PasswordRow
        notice={created ? t("settings.access.notices.passwordCreated") : ""}
        changedAt={state.changedAt}
        change={async (current, next) => {
          await changePassword(current, next);
          setState({ hasPassword: true, changedAt: new Date().toISOString() });
        }}
      />
    );
  }
  return (
    <Row
      label={t("settings.access.accountPasswordRow.password")}
      action={
        state && (
          <Button variant="secondary" onClick={() => setCreating(true)}>
            <KeyRound aria-hidden="true" />
            {t("settings.access.createPassword")}
          </Button>
        )
      }
    >
      <span className="text-muted-foreground">{state ? t("settings.access.accountPasswordRow.password2") : "…"}</span>
      {state && (
        <span className="text-sm text-muted-foreground">{t("settings.access.accountPasswordRow.message")}</span>
      )}
      {error && (
        <span role="alert" className="rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
          {error}
        </span>
      )}
      <PasswordDialog
        creating
        open={creating}
        onOpenChange={setCreating}
        change={(_, next) => createPassword(next)}
        onChanged={() => {
          setState({ hasPassword: true, changedAt: new Date().toISOString() });
          setCreated(true);
        }}
      />
    </Row>
  );
}

function PasswordRow({
  changedAt,
  change,
  notice: initialNotice = "",
}: {
  changedAt: string | null;
  change: (current: string, next: string) => Promise<void>;
  /** What to say when it shows, such as that the password was just created. */
  notice?: string;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState(initialNotice);
  return (
    <Row
      label={t("settings.access.passwordRow.password")}
      action={
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <KeyRound aria-hidden="true" />
          {t("settings.access.changePassword")}
        </Button>
      }
    >
      <span className="font-mono tracking-widest" aria-label={t("settings.access.passwordRow.password2")}>
        ••••••••
      </span>
      {changedAt && (
        <span className="text-sm text-muted-foreground">
          {t("settings.access.passwordRow.message", { format: dateFormat.format(new Date(changedAt)) })}
        </span>
      )}
      {notice && (
        <span role="status" className="flex items-center gap-2 text-sm text-success">
          <Check className="size-4" aria-hidden="true" />
          {notice}
        </span>
      )}
      <PasswordDialog
        open={open}
        onOpenChange={setOpen}
        change={change}
        onChanged={() => setNotice(t("settings.access.notices.passwordChanged"))}
      />
    </Row>
  );
}

/** The user's real sign-in methods, from the API: for now, Google. */
function LinkedAccountsSection() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [state, setState] = useState<{ google: boolean; email: string; accounts: LinkedAccount[] } | null>(null);
  const [unlinkOpen, setUnlinkOpen] = useState(false);
  const [pending, setPending] = useState(false);
  // Google sends people back here with ?vinculada=google, or ?error= if linking failed
  const [notice, setNotice] = useState(
    searchParams.get("vinculada") ? t("settings.access.linkedAccountsSection.account") : "",
  );
  const [error, setError] = useState(() => oauthErrorMessage(searchParams.get("error")));

  useEffect(() => {
    if (searchParams.size) setSearchParams({}, { replace: true, preventScrollReset: true });
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    let active = true;
    Promise.all([signInMethods(), currentUser(), linkedAccounts()])
      .then(([methods, user, accounts]) => active && setState({ google: methods.google, email: user.email, accounts }))
      .catch((failure: unknown) => active && setError(authErrorMessage(failure)));
    return () => {
      active = false;
    };
  }, []);

  const google = state?.accounts.find((account) => account.providerId === "google");

  const link = async () => {
    setPending(true);
    setError(null);
    try {
      await linkGoogle(ACCESS_PATH);
    } catch (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
    }
  };

  const unlink = async () => {
    if (!google || !state) return;
    setError(null);
    setNotice("");
    try {
      await unlinkAccount(google.id);
      setState({ ...state, accounts: state.accounts.filter((account) => account.id !== google.id) });
      setNotice(t("settings.access.unlinkAccount"));
    } catch (failure) {
      setError(authErrorMessage(failure));
    }
  };

  return (
    <Section title={t("settings.access.linkedAccountsSection.accounts")} index={1}>
      <p className="m-0 max-w-3xl text-muted-foreground">{t("settings.access.linkedAccountsSection.account2")}</p>
      {notice && (
        <p role="status" className="m-0 flex items-center gap-2 text-sm text-success">
          <Check className="size-4" aria-hidden="true" />
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="m-0 max-w-3xl rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      {state && (state.google || google) && (
        <ul className="m-0 flex list-none flex-col p-0">
          <ProviderRow
            name="Google"
            logo={<GoogleLogo className="size-5" />}
            email={google ? state.email : undefined}
            action={
              google ? (
                <Button variant="secondary" onClick={() => setUnlinkOpen(true)}>
                  {t("settings.access.unlink")}
                </Button>
              ) : (
                <Button variant="secondary" disabled={pending} onClick={() => void link()}>
                  {pending ? t("auth.emailCode.message") : t("settings.access.link")}
                </Button>
              )
            }
          />
        </ul>
      )}
      {state && !state.google && !google && (
        <p className="m-0 text-sm text-muted-foreground">{t("settings.access.linkedAccountsSection.access")}</p>
      )}
      <ConfirmDialog
        open={unlinkOpen}
        onOpenChange={setUnlinkOpen}
        title={t("settings.access.linkedAccountsSection.account3")}
        confirmLabel={t("settings.access.linkedAccountsSection.confirmLabel")}
        danger
        onConfirm={() => void unlink()}
      >
        <p className="m-0">{t("settings.access.linkedAccountsSection.description")}</p>
      </ConfirmDialog>
    </Section>
  );
}

/** A sign-in provider: its logo, and the email it is linked with or that it isn't linked. */
function ProviderRow({
  name,
  logo,
  email,
  action,
}: {
  name: string;
  logo: ReactNode;
  email: string | undefined;
  action: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <li className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-border bg-background">
        {logo}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="font-medium">{name}</span>
        <span className="text-sm break-all text-muted-foreground">
          {email ?? t("settings.access.providerRow.without")}
        </span>
      </div>
      <div className="shrink-0">{action}</div>
    </li>
  );
}

function Row({ label, action, children }: { label: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
      <dt className="text-sm font-medium text-muted-foreground sm:w-56 sm:shrink-0">{label}</dt>
      <dd className="m-0 flex min-w-0 flex-1 flex-col gap-1">{children}</dd>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

function DialogActions({ submitLabel, disabled }: { submitLabel: string; disabled?: boolean }) {
  const { t } = useTranslation();
  return (
    <DialogFooter>
      <DialogClose asChild>
        <Button variant="secondary">{t("common.cancel")}</Button>
      </DialogClose>
      <Button type="submit" disabled={disabled}>
        {submitLabel}
      </Button>
    </DialogFooter>
  );
}

/** Changes the password, or with `creating`, gives one to a user who has none, without asking for it. */
function PasswordDialog({
  open,
  onOpenChange,
  change: changeTo,
  onChanged,
  creating = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  change: (current: string, next: string) => Promise<void>;
  onChanged: () => void;
  creating?: boolean;
}) {
  const { t } = useTranslation();
  const title = creating ? t("settings.access.title.createPassword") : t("settings.access.title.changePassword");
  const empty = { current: "", next: "", repeat: "" };
  const [form, setForm] = useState(empty);
  const [submitted, setSubmitted] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const errors = {
    current: form.current || creating ? undefined : t("settings.access.errors.enterPassword"),
    next: !form.next
      ? t("settings.access.errors.enterNewPassword")
      : form.next.length < MIN_PASSWORD_LENGTH
        ? t("settings.access.errors.next", { MIN_PASSWORD_LENGTH })
        : form.next === form.current && !creating
          ? t("settings.access.errors.next2")
          : undefined,
    repeat: form.repeat === form.next ? undefined : t("settings.access.errors.repeat"),
  };
  const visible: Partial<typeof errors> = submitted ? errors : {};

  const change = (open: boolean) => {
    if (!open) {
      setForm(empty);
      setSubmitted(false);
      setError(null);
    }
    onOpenChange(open);
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (errors.current || errors.next || errors.repeat) return;
    setPending(true);
    setError(null);
    try {
      await changeTo(form.current, form.next);
      onChanged();
      change(false);
    } catch (failure) {
      setError(authErrorMessage(failure));
    }
    setPending(false);
  };
  const field = (key: keyof typeof empty, label: string, autoComplete: string, hint?: string, action?: ReactNode) => (
    <Field label={label} required error={visible[key]} hint={hint} action={action}>
      {(p) => (
        <>
          <Input
            {...p}
            type="password"
            autoComplete={autoComplete}
            value={form[key]}
            onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
          />
          {key === "next" && <PasswordMeter password={form.next} />}
        </>
      )}
    </Field>
  );

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-md">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {creating
            ? t("settings.access.passwordDialog.dialogDescription")
            : t("settings.access.passwordDialog.session")}
        </DialogDescription>
        <form noValidate onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
          {!creating &&
            field(
              "current",
              t("settings.access.passwordDialog.password"),
              "current-password",
              undefined,
              <ForgotPasswordLink />,
            )}
          {field("next", t("settings.access.passwordDialog.newPassword"), "new-password", newPasswordHint(form.next))}
          {field("repeat", t("settings.access.passwordDialog.newPassword2"), "new-password")}
          {error && (
            <p role="alert" className="m-0 rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogActions
            submitLabel={
              pending
                ? creating
                  ? t("settings.access.passwordDialog.submitLabel")
                  : t("settings.access.passwordDialog.submitLabel2")
                : title
            }
            disabled={pending}
          />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Mock setup: a code is "sent" to the email and any six digits confirm it until there is a backend. */
function TwoFactorDialog({
  open,
  onOpenChange,
  email,
  onEnabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  email: string;
  onEnabled: () => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const error = /^\d{6}$/.test(code) ? undefined : t("settings.access.error.code");

  const change = (open: boolean) => {
    if (!open) {
      setCode("");
      setSubmitted(false);
    }
    onOpenChange(open);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (error) return;
    onEnabled();
    change(false);
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t("settings.access.twoFactorDialog.code")}</DialogTitle>
        <DialogDescription>
          <Trans
            t={t}
            i18nKey="settings.access.twoFactorDialog.code2"
            values={{ email }}
            components={{ strong: <strong className="font-semibold text-foreground" /> }}
          />
        </DialogDescription>
        <form noValidate onSubmit={submit} className="flex flex-col gap-4">
          <Field label={t("settings.access.twoFactorDialog.code3")} required error={submitted ? error : undefined}>
            {(p) => (
              <Input
                {...p}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="font-mono tracking-[0.3em]"
              />
            )}
          </Field>
          <DialogActions submitLabel={t("settings.access.twoFactorDialog.submitLabel")} />
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Stands in for the provider's sign-in window until there is a backend. */
function LinkDialog({
  provider,
  defaultEmail,
  onOpenChange,
  onLinked,
}: {
  provider: LinkedProvider | null;
  defaultEmail: string;
  onOpenChange: (open: boolean) => void;
  onLinked: (provider: LinkedProvider, email: string) => void;
}) {
  const { t } = useTranslation();
  const name = provider === "apple" ? "Apple" : "Google";
  return (
    <Dialog open={provider !== null} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t("settings.access.linkDialog.account", { name })}</DialogTitle>
        <DialogDescription>{t("settings.access.linkDialog.dialogDescription", { name })}</DialogDescription>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary">{t("common.cancel")}</Button>
          </DialogClose>
          <Button
            onClick={() => {
              if (provider) onLinked(provider, defaultEmail);
              onOpenChange(false);
            }}
          >
            {t("settings.access.linkDialog.action", { name })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
