import { t } from "@/i18n";
import type { ClientType } from "@cuentalibre/contracts";
import { Badge, type BadgeProps } from "@cuentalibre/ui/components/badge";
import { Field, GroupedSelect } from "@/features/sales/form-fields";

export function clientTypeLabel(type: ClientType = "unspecified") {
  return t(`contacts.clientType.${type}`);
}

const tones: Record<ClientType, BadgeProps["tone"]> = {
  unspecified: "neutral",
  consumer: "success",
  business: "primary",
  publicAdministration: "warning",
};

export function ClientTypeBadge({ type = "unspecified" }: { type?: ClientType }) {
  return <Badge tone={tones[type]}>{clientTypeLabel(type)}</Badge>;
}

const types: ClientType[] = ["unspecified", "consumer", "business", "publicAdministration"];

export function ClientTypeField({
  value,
  onChange,
  transaction = false,
  bulk = false,
}: {
  value: ClientType | undefined;
  onChange: (value: ClientType) => void;
  transaction?: boolean;
  bulk?: boolean;
}) {
  return (
    <Field
      label={t("contacts.clientType.label")}
      help={bulk ? undefined : transaction ? t("contacts.clientType.transaction") : t("contacts.clientType.help")}
    >
      {(props) => (
        <GroupedSelect
          {...props}
          value={value ?? (bulk ? "" : "unspecified")}
          placeholder={t("contacts.clientType.choose")}
          onChange={(v) => onChange(v as ClientType)}
          groups={[{ options: types.map((value) => ({ value, label: clientTypeLabel(value) })) }]}
        />
      )}
    </Field>
  );
}
