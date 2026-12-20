import { t } from "@/i18n";
import type { ClientType } from "@cuentalibre/contracts";
import { Field, GroupedSelect } from "@/features/sales/form-fields";

export function clientTypeLabel(type: ClientType = "unspecified") {
  return t(`contacts.clientType.${type}`);
}

const types: ClientType[] = ["unspecified", "consumer", "professional", "company", "publicAdministration"];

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
