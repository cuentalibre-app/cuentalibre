import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { declarationSchema, declarationText, type Declarations, type Declaration } from "@cuentalibre/contracts";
import { checkSpanishTaxId, verifactuToday } from "@cuentalibre/core";
import { Button } from "@cuentalibre/ui/components/button";
import { Input, Textarea } from "@cuentalibre/ui/components/input";
import { currentBackend } from "@/data/backend";
import { formatDate } from "@/lib/format";
import { useSettings } from "./settings-store";
import { fullName, addressLine } from "./settings-model";

export function DeclarationSection({ onSigned }: { onSigned: () => void }) {
  const { t } = useTranslation();
  const api = currentBackend().declarations;
  const { profile } = useSettings();
  const [data, set] = useState<Declarations>();
  const [failed, fail] = useState(false);
  const [busy, wait] = useState(false);
  const [draft, edit] = useState<Declaration["producer"] & Pick<Declaration, "date" | "town" | "country">>();
  const [review, show] = useState(false);
  useEffect(() => {
    let active = true;
    if (api)
      void api().then(
        (result) => {
          if (active) set(result);
        },
        () => {
          if (active) fail(true);
        },
      );
    return () => {
      active = false;
    };
  }, [api]);
  if (!data || !api) return failed ? <p role="alert">{t("declaration.error")}</p> : null;
  const today = verifactuToday(new Date());
  const parsed =
    draft &&
    declarationSchema.safeParse({
      ...data.template,
      producer: { name: draft.name, address: draft.address, taxId: draft.taxId },
      date: draft.date,
      town: draft.town,
      country: draft.country,
    });
  const doc =
    parsed?.success && checkSpanishTaxId(parsed.data.producer.taxId).valid && parsed.data.date <= today
      ? parsed.data
      : null;
  const signed = data.history.find((d) => d.id === data.current);
  const previous = data.history.filter((d) => d.id !== data.current);
  const entry = (item: Declarations["history"][number]) => (
    <details key={item.id} className="min-w-0">
      <summary className="cursor-pointer font-medium wrap-anywhere">
        {item.systemName} {item.version} · {formatDate(item.date)} · {item.producer.name}
      </summary>
      <p className="wrap-anywhere whitespace-pre-line">{item.written}</p>
      <Button
        type="button"
        variant="secondary"
        onClick={async () => {
          const { declarationPdf } = await import("./declaration-pdf");
          declarationPdf(item.written).save("verifactu-" + item.version + "-" + item.id + ".pdf");
        }}
      >
        {t("declaration.pdf")}
      </Button>
    </details>
  );
  return (
    <section className="flex min-w-0 flex-col gap-4 surface p-5 text-sm" aria-label={t("declaration.title")}>
      <h2 className="m-0 text-base font-semibold">{t("declaration.title")}</h2>
      {signed ? entry(signed) : <span>{t("declaration.missing", { version: data.template.version })}</span>}
      {previous.length > 0 && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">{t("declaration.history")}</summary>
          <div className="mt-3 grid gap-3">{previous.map(entry)}</div>
        </details>
      )}
      {data.editable && !draft && (
        <Button
          type="button"
          className="self-start"
          variant="secondary"
          onClick={() =>
            edit({ name: "", taxId: "", address: "", ...data.producer, date: today, town: "", country: "España" })
          }
        >
          {t("declaration.start")}
        </Button>
      )}
      {draft && (
        <>
          <p className="m-0">{t("declaration.scope")}</p>
          {!review && (
            <>
              <Button
                type="button"
                variant="secondary"
                className="self-start"
                onClick={() => {
                  if (window.confirm(t("declaration.confirmCopy")))
                    edit({
                      ...draft,
                      name: fullName(profile),
                      taxId: profile.taxId,
                      address: [
                        addressLine(profile),
                        profile.province !== profile.city ? profile.province : "",
                        profile.country,
                      ]
                        .filter(Boolean)
                        .join(", "),
                    });
                }}
              >
                {t("declaration.copy")}
              </Button>
              <div className="grid gap-3 sm:grid-cols-2">
                {(["name", "taxId", "address", "date", "town", "country"] as const).map((key) => (
                  <label key={key} className={key === "address" ? "sm:col-span-2" : ""}>
                    {t(`declaration.${key}`)}
                    {key === "address" ? (
                      <Textarea
                        autoGrow
                        rows={2}
                        className="mt-1"
                        value={draft.address}
                        onChange={(e) => edit({ ...draft, address: e.target.value.replace(/\r?\n/g, " ") })}
                      />
                    ) : (
                      <Input
                        className="mt-1 min-w-0"
                        type={key === "date" ? "date" : "text"}
                        max={key === "date" ? today : undefined}
                        value={draft[key]}
                        onChange={(e) =>
                          edit({ ...draft, [key]: key === "taxId" ? e.target.value.toUpperCase() : e.target.value })
                        }
                      />
                    )}
                  </label>
                ))}
              </div>
            </>
          )}
          {review && data.history.length > 0 && <strong>{t("declaration.renew")}</strong>}
          {review && doc && <p className="m-0 wrap-anywhere whitespace-pre-line">{declarationText(doc)}</p>}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={!doc || busy}
              onClick={async () => {
                if (!doc) return;
                if (!review) {
                  show(true);
                  return;
                }
                wait(true);
                fail(false);
                try {
                  set(
                    await api({
                      organizationId: data.organizationId,
                      document: doc,
                      revision: data.history[0]?.id ?? null,
                      confirm: true,
                    }),
                  );
                  edit(undefined);
                  show(false);
                  onSigned();
                } catch {
                  fail(true);
                } finally {
                  wait(false);
                }
              }}
            >
              {t(review ? "declaration.sign" : "declaration.review")}
            </Button>
            <Button
              type="button"
              disabled={busy}
              variant="secondary"
              onClick={() => {
                if (review) show(false);
                else edit(undefined);
              }}
            >
              {t(review ? "declaration.back" : "declaration.cancel")}
            </Button>
          </div>
        </>
      )}
      {failed && <span role="alert">{t("declaration.error")}</span>}
    </section>
  );
}
