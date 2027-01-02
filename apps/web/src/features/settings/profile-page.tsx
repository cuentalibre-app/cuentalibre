import { t } from "@/i18n";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Link } from "react-router";
import { Trans, useTranslation } from "react-i18next";
import { ChevronDown, ImageUp, Languages, Trash2 } from "lucide-react";
import type { Gender, NotificationPrefs, UserProfile } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Input } from "@cuentalibre/ui/components/input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@cuentalibre/ui/components/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@cuentalibre/ui/components/select";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { authErrorMessage, currentUser, deleteAccount, signInMethods } from "@/features/auth/auth-api";
import { ForgotPasswordLink } from "@/features/auth/forgot-password-link";
import { SIGN_IN_PATH, reloadAt, sessionState } from "@/features/auth/session";
import { CheckField, Field, GroupedSelect, Section } from "@/features/sales/form-fields";
import type { Option } from "@/features/sales/sales-model";
import { EXPORT_PATH } from "@/features/transfer/transfer-model";
import { ProfileAvatar } from "./profile-avatar";
import { SaveButton, SettingsHeader, useDraft } from "./settings-parts";
import { TranslateDialog } from "./translate-dialog";
import { useEmailVerified, userFullName, userStore, useUserSettings } from "./user-store";
import { Page } from "@/components/page";
import { resetHelpChat } from "@/features/help-chat/help-chat-store";
import { forgetImports } from "@/features/transfer/import-storage";
import { LANGUAGES, STARTED_LANGUAGES, byProgress, draftProgress, parseLanguage, setLanguage } from "@/i18n";

/** Side of the square the chosen picture is shrunk to: sharp on a retina avatar, some 20 KB as JPEG. */
const AVATAR_SIZE = 256;

/** The picture cut to its centred square and shrunk to AVATAR_SIZE, as a JPEG data URL. */
async function shrinkAvatar(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(AVATAR_SIZE, side);
  const context = canvas.getContext("2d")!;
  // JPEG has no transparency: a transparent logo stays on white
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** Radix Select can't hold an empty value: this stands for it. */
const UNSET = "default";

const GENDERS: Option<Exclude<Gender, "">>[] = [
  {
    value: "male",
    get label() {
      return t("profile.genders.maleLabel");
    },
  },
  {
    value: "female",
    get label() {
      return t("profile.genders.femaleLabel");
    },
  },
];

export function ProfilePage() {
  const { t } = useTranslation();
  const connected = sessionState() === "connected";
  const offersNews = useOffersNews(connected);
  const settings = useUserSettings();
  const profile = useDraft<UserProfile>(settings.profile);
  const notifications = useDraft<NotificationPrefs>(settings.notifications);
  const [showErrors, setShowErrors] = useState(false);
  const errors: ProfileErrors = {
    firstName: profile.draft.firstName.trim() ? undefined : t("profile.errors.enterName"),
  };

  const save = () => {
    if (errors.firstName) return setShowErrors(true);
    if (profile.dirty) userStore.updateProfile(profile.draft);
    if (notifications.dirty) userStore.updateNotifications(notifications.draft);
    setShowErrors(false);
    profile.markSaved();
    notifications.markSaved();
  };
  const saveProps = {
    dirty: profile.dirty || notifications.dirty,
    justSaved: profile.justSaved || notifications.justSaved,
    onSave: save,
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader title={t("profile.profilePage.details")} description={t("profile.profilePage.detailsUser")}>
          <SaveButton {...saveProps} />
        </SettingsHeader>
        <PersonalSection draft={profile.draft} set={profile.set} errors={showErrors ? errors : {}} />
        <LanguageSection />
        {offersNews && <NotificationsSection draft={notifications.draft} set={notifications.set} />}
        <SaveButton {...saveProps} bottom />
        {/* The demo has no account to delete */}
        {connected && <DeleteAccountSection />}
      </Page>
    </TooltipProvider>
  );
}

interface ProfileErrors {
  firstName?: string;
}

/** A section's slice of the page's draft. */
interface DraftProps<T> {
  draft: T;
  set: <K extends keyof T>(key: K, value: T[K]) => void;
}

function PersonalSection({ draft, set, errors }: DraftProps<UserProfile> & { errors: ProfileErrors }) {
  const { t } = useTranslation();
  return (
    <Section title={t("profile.personalSection.details")} index={0}>
      <p className="m-0 text-sm">
        <span className="text-muted-foreground">{t("profile.personalSection.contact")} </span>
        <span className="font-medium">{draft.email}</span>
      </p>
      <AvatarField name={userFullName(draft)} url={draft.avatarUrl} onChange={(url) => set("avatarUrl", url)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("common.name")} required error={errors.firstName}>
          {(p) => (
            <Input
              {...p}
              value={draft.firstName}
              autoComplete="given-name"
              onChange={(e) => set("firstName", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("profile.personalSection.label")}>
          {(p) => (
            <Input
              {...p}
              value={draft.lastName}
              autoComplete="family-name"
              onChange={(e) => set("lastName", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("profile.personalSection.date")}>
          {(p) => (
            <Input
              {...p}
              type="date"
              value={draft.birthDate}
              autoComplete="bday"
              onChange={(e) => set("birthDate", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("common.phone")}>
          {(p) => (
            <Input
              {...p}
              type="tel"
              value={draft.phone}
              autoComplete="tel"
              onChange={(e) => set("phone", e.target.value)}
            />
          )}
        </Field>
        <Field label={t("profile.personalSection.label2")}>
          {(p) => (
            <GroupedSelect
              {...p}
              value={draft.gender || UNSET}
              onChange={(v) => set("gender", v === UNSET ? "" : (v as Gender))}
              groups={[{ options: [{ value: UNSET, label: t("profile.genderUnset") }, ...GENDERS] }]}
            />
          )}
        </Field>
      </div>
    </Section>
  );
}

/** Profile picture, saved with the rest of the page. */
function AvatarField({
  name,
  url,
  onChange,
}: {
  name: string;
  url: string | null;
  onChange: (url: string | null) => void;
}) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");

  const accept = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      onChange(await shrinkAvatar(file));
      setError("");
    } catch {
      setError(t("profile.accept.read"));
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="field-label">{t("profile.avatarField.profile")}</span>
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-16 place-items-center overflow-hidden rounded-full bg-muted-strong text-lg font-semibold">
          <ProfileAvatar name={name} url={url} alt={t("profile.avatarField.profile")} />
        </span>
        <div className="flex flex-wrap gap-2.5">
          <Button variant="secondary" onClick={() => input.current?.click()}>
            <ImageUp aria-hidden="true" />
            {t("profile.avatarField.profile2")}
          </Button>
          {url && (
            <Button variant="secondary" onClick={() => onChange(null)}>
              <Trash2 aria-hidden="true" />
              {t("profile.avatarField.deleteProfile")}
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => void accept(e)}
        />
      </div>
      {error && (
        <p role="alert" className="m-0 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** How much of each unfinished language is translated, once measured. */
function useDraftProgress() {
  const [progress, setProgress] = useState<Map<string, number>>();
  useEffect(() => {
    let active = true;
    draftProgress().then(
      (loaded) => active && setProgress(loaded),
      () => {
        // Offline: the languages still show, without the figures
      },
    );
    return () => {
      active = false;
    };
  }, []);
  return progress;
}

/**
 * The app's language, picked once and kept on this device like the theme, so it applies at once rather than with
 * the page's save. The translate icon lets someone who landed in a language they can't read still find it.
 */
function LanguageSection() {
  const { t, i18n } = useTranslation();
  const progress = useDraftProgress();
  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Languages className="size-5" strokeWidth={1.8} aria-hidden="true" />
          {t("profile.language.title")}
        </span>
      }
      index={1}
    >
      <Field label={t("profile.language.label")} className="sm:max-w-xs">
        {(p) => (
          <Select value={parseLanguage(i18n.language)} onValueChange={(code) => void setLanguage(parseLanguage(code))}>
            <SelectTrigger {...p} className="w-full">
              <span className="min-w-0 flex-1 truncate text-left">
                <SelectValue />
              </span>
              <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
            </SelectTrigger>
            <SelectContent>
              {/* Each language named in itself */}
              {LANGUAGES.map(({ code, name }) => (
                <SelectItem key={code} value={code} lang={code}>
                  {name}
                </SelectItem>
              ))}
              {/* Unfinished ones say how far they are: the rest shows in Spanish */}
              {byProgress(STARTED_LANGUAGES, progress).map(({ code, name }) => (
                <SelectItem key={code} value={code}>
                  <span lang={code}>{name}</span>{" "}
                  {progress && (
                    <span className="ml-1 text-muted-foreground tabular-nums">
                      {t("profile.language.translated", { percent: progress.get(code) })}
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <TranslateDialog progress={progress} />
    </Section>
  );
}

function NotificationsSection({ draft, set }: DraftProps<NotificationPrefs>) {
  const { t } = useTranslation();
  const verified = useEmailVerified();
  return (
    <Section title={t("profile.news.title")} index={2}>
      <CheckField
        label={t("profile.news.promosByEmail")}
        help={verified ? undefined : t("profile.news.verifyFirst")}
        checked={draft.promosByEmail}
        // Only the mailbox's owner may ask for them; leaving is always possible
        disabled={!verified && !draft.promosByEmail}
        onChange={(checked) => set("promosByEmail", checked)}
      />
    </Section>
  );
}

/** Whether the instance sends news by email; the demo shows how it looks. */
function useOffersNews(connected: boolean) {
  const [offers, setOffers] = useState(!connected);
  useEffect(() => {
    if (!connected) return;
    let active = true;
    void signInMethods().then((methods) => active && setOffers(methods.newsletter));
    return () => {
      active = false;
    };
  }, [connected]);
  return offers;
}

function DeleteAccountSection() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Section title={t("profile.deleteAccountSection.deleteAccount")} index={1} defaultOpen={false}>
      <div className="flex max-w-3xl flex-col gap-2 text-muted-foreground">
        <p className="m-0">{t("profile.deleteAccountSection.user")}</p>
        <p className="m-0">
          <Trans
            t={t}
            i18nKey="profile.deleteAccountSection.invoicesBooks"
            components={{
              action: <Link to={EXPORT_PATH} className="font-medium text-primary hover:text-primary-hover" />,
            }}
          />
        </p>
        <p className="m-0">{t("profile.deleteAccountSection.description")}</p>
      </div>
      <Button variant="destructive" className="self-start" onClick={() => setOpen(true)}>
        <Trash2 aria-hidden="true" />
        {t("profile.deleteAccountSection.deleteAccount2")}
      </Button>
      <DeleteAccountDialog open={open} onOpenChange={setOpen} />
    </Section>
  );
}

function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState("");
  // People who only sign in with Google have no password to type
  const [hasPassword, setHasPassword] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let active = true;
    currentUser()
      .then((user) => active && setHasPassword(user.hasPassword))
      .catch(() => {
        // Keep asking for the password; the API answers if it was wrong to.
      });
    return () => {
      active = false;
    };
  }, [open]);

  const change = (next: boolean) => {
    if (pending) return;
    if (!next) {
      setPassword("");
      setError(null);
    }
    onOpenChange(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await deleteAccount(hasPassword ? password : undefined);
      resetHelpChat();
      await forgetImports();
      reloadAt(SIGN_IN_PATH);
    } catch (failure) {
      setError(authErrorMessage(failure));
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="max-w-md">
        <DialogTitle>{t("profile.deleteAccountDialog.deleteAccount")}</DialogTitle>
        <DialogDescription className="m-0">
          {t("profile.deleteAccountDialog.user")}
          {hasPassword && t("profile.deleteAccountDialog.password")}
        </DialogDescription>
        <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
          {hasPassword && (
            <Field label={t("profile.deleteAccountDialog.password2")} action={<ForgotPasswordLink />}>
              {(props) => (
                <Input
                  {...props}
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              )}
            </Field>
          )}
          {error && (
            <p role="alert" className="m-0 rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary" disabled={pending}>
                {t("common.cancel")}
              </Button>
            </DialogClose>
            <Button type="submit" variant="destructive" disabled={pending || (hasPassword && !password)}>
              {pending ? t("profile.deleteAccountDialog.action") : t("profile.deleteAccountDialog.deleteAccount2")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
