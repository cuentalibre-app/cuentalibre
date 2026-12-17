import { t } from "@/i18n";
import { useTranslation, Trans } from "react-i18next";
import { useCallback, useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Trash2 } from "lucide-react";
import type { ApiKey, CreatedApiKey } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Input } from "@cuentalibre/ui/components/input";
import { TooltipProvider } from "@cuentalibre/ui/components/tooltip";
import { SITE_URL } from "@/components/legal-links";
import { ApiError } from "@/data/api";
import { currentBackend } from "@/data/backend";
import { API_URL } from "@/features/auth/session";
import { Field, GroupedSelect, Section } from "@/features/sales/form-fields";
import { copyText } from "@/lib/clipboard";
import { formatDate } from "@/lib/format";
import { SettingsHeader } from "./settings-parts";
import { Page } from "@/components/page";

const EXPIRY = [
  {
    value: "never",
    get label() {
      return t("settings.apiKeys.expiry.neverLabel");
    },
  },
  {
    value: "30",
    get label() {
      return t("settings.apiKeys.expiry.code30Label");
    },
  },
  {
    value: "90",
    get label() {
      return t("settings.apiKeys.expiry.code90Label");
    },
  },
  {
    value: "365",
    get label() {
      return t("settings.apiKeys.expiry.code365Label");
    },
  },
];

const day = (iso: string | null) => (iso ? formatDate(iso.slice(0, 10)) : "—");

/** API keys for scripts and agents: each one acts as you in this company. */
export function ApiKeysPage() {
  const { t } = useTranslation();
  const api = currentBackend().apiKeys;
  const [keys, setKeys] = useState<ApiKey[] | null>(null);
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("never");
  const [created, setCreated] = useState<CreatedApiKey | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api
      ?.list()
      .then(setKeys)
      .catch(() => setError(t("settings.apiKeys.load.message")));
  }, [t, api]);
  useEffect(load, [load]);

  const create = async () => {
    if (!api || !name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const key = await api.create({
        name: name.trim(),
        ...(expiry !== "never" && { expiresInDays: Number(expiry) }),
      });
      setCreated(key);
      setCopied(false);
      setName("");
      load();
    } catch (failure) {
      setError(
        failure instanceof ApiError && failure.code === "too_many_api_keys"
          ? t("settings.apiKeys.create.message")
          : t("settings.apiKeys.create.createKey"),
      );
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (key: ApiKey) => {
    if (!api || !window.confirm(t("settings.apiKeys.revoke.key", { name: key.name }))) return;
    await api.revoke(key.id).catch(() => setError(t("settings.apiKeys.revoke.key2")));
    if (created?.id === key.id) setCreated(null);
    load();
  };

  const copy = async (text: string) => {
    if (await copyText(text)) setCopied(true);
  };

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.apiKeys.apiKeysPage.title")}
          description={t("settings.apiKeys.apiKeysPage.description")}
        />

        {!api ? (
          <p className="m-0 max-w-3xl rounded-lg bg-muted px-4 py-3 text-sm">
            {t("settings.apiKeys.apiKeysPage.account")}
          </p>
        ) : (
          <>
            <Section title={t("settings.apiKeys.apiKeysPage.newKey")} index={0}>
              <p className="m-0 max-w-3xl text-sm text-muted-foreground">{t("settings.apiKeys.apiKeysPage.keyName")}</p>
              <form
                className="grid items-end gap-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto]"
                onSubmit={(e) => {
                  e.preventDefault();
                  void create();
                }}
              >
                <Field label={t("common.name")} required>
                  {(p) => (
                    <Input
                      {...p}
                      maxLength={32}
                      placeholder={t("settings.apiKeys.apiKeysPage.banksPlaceholder")}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  )}
                </Field>
                <Field label={t("settings.apiKeys.apiKeysPage.label")}>
                  {(p) => <GroupedSelect {...p} value={expiry} onChange={setExpiry} groups={[{ options: EXPIRY }]} />}
                </Field>
                <Button type="submit" disabled={busy || !name.trim()}>
                  {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
                  {t("settings.apiKeys.apiKeysPage.createKey")}
                </Button>
              </form>

              {created && (
                <div role="status" className="flex flex-col gap-2 rounded-xl bg-success-soft px-3.5 py-3 text-sm">
                  <strong className="font-semibold text-success">
                    {t("settings.apiKeys.apiKeysPage.key", { name: created.name })}
                  </strong>
                  <p className="m-0">{t("settings.apiKeys.apiKeysPage.description2")}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 rounded-md border border-border bg-card px-3 py-2 font-mono text-xs break-all">
                      {created.key}
                    </code>
                    <Button variant="secondary" onClick={() => void copy(created.key)}>
                      {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                      {copied ? t("settings.apiKeys.apiKeysPage.action") : t("common.copy")}
                    </Button>
                  </div>
                </div>
              )}
              {error && (
                <p role="alert" className="m-0 rounded-xl bg-destructive-soft px-3.5 py-3 text-sm text-destructive">
                  {error}
                </p>
              )}
            </Section>

            <Section title={t("settings.apiKeys.apiKeysPage.title2")} index={1}>
              {keys === null ? (
                <p className="m-0 text-sm text-muted-foreground">{t("settings.apiKeys.apiKeysPage.description3")}</p>
              ) : keys.length === 0 ? (
                <p className="m-0 text-sm text-muted-foreground">{t("settings.apiKeys.apiKeysPage.createdKey")}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col divide-y divide-border p-0">
                  {keys.map((key) => (
                    <li key={key.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0">
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="font-medium">{key.name}</span>
                        <span className="text-xs text-muted-foreground">
                          <Trans
                            t={t}
                            i18nKey="settings.apiKeys.apiKeysPage.message"
                            values={{
                              start: key.start,
                              day: day(key.createdAt),
                              value: key.lastUsedAt
                                ? t("settings.apiKeys.apiKeysPage.lastUsedOn", { day: day(key.lastUsedAt) })
                                : t("settings.apiKeys.apiKeysPage.neverUsed"),
                              value2: key.expiresAt
                                ? t("settings.apiKeys.apiKeysPage.expiresOn", { day: day(key.expiresAt) })
                                : t("settings.apiKeys.apiKeysPage.noExpiry"),
                            }}
                            components={{ span: <span className="font-mono" /> }}
                          />
                        </span>
                      </div>
                      <Button variant="secondary" size="sm" onClick={() => void revoke(key)}>
                        <Trash2 aria-hidden="true" />
                        {t("settings.apiKeys.apiKeysPage.action2")}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title={t("settings.apiKeys.apiKeysPage.title3")} index={2}>
              <p className="m-0 max-w-3xl text-sm text-muted-foreground">
                <Trans
                  t={t}
                  i18nKey="settings.apiKeys.apiKeysPage.key2"
                  components={{
                    code: <code className="font-mono" />,
                    link: (
                      <a
                        href={`${API_URL}/v1/openapi.json`}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-primary no-underline hover:text-primary-hover"
                      />
                    ),
                  }}
                />
                {SITE_URL && (
                  <>
                    <Trans
                      t={t}
                      i18nKey="settings.apiKeys.apiKeysPage.description4"
                      components={{
                        link: (
                          <a
                            href={`${SITE_URL}/docs/agentes`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-primary no-underline hover:text-primary-hover"
                          />
                        ),
                        link2: (
                          <a
                            href={`${SITE_URL}/docs/api`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-primary no-underline hover:text-primary-hover"
                          />
                        ),
                      }}
                    />
                  </>
                )}
              </p>
              <pre className="m-0 overflow-x-auto rounded-lg bg-muted px-4 py-3 font-mono text-xs">
                {`curl ${API_URL ?? ""}/v1/sales-documents?from=2026-01-01 \\\n  -H "Authorization: Bearer fsk_…"`}
              </pre>
            </Section>
          </>
        )}
      </Page>
    </TooltipProvider>
  );
}
