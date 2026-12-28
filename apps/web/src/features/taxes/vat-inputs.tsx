import { Input } from "@cuentalibre/ui/components/input";
import { parseEuros } from "@/lib/format";

export function VatAmount({
  label,
  value,
  onChange,
  signed = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  signed?: boolean;
}) {
  const amount = parseEuros(value);
  return (
    <label className="flex min-w-0 flex-col gap-1 text-sm">
      {label}
      <Input
        inputMode="decimal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={value !== "" && (amount === null || (!signed && amount < 0))}
        className="w-full amount"
      />
    </label>
  );
}
