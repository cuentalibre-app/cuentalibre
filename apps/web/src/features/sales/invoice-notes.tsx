import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Pencil, Plus, X } from "lucide-react";
import { newId } from "@cuentalibre/core";
import type { NoteBlock, NoteTemplate } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Checkbox, Input, Textarea } from "@cuentalibre/ui/components/input";
import { Popover, PopoverContent, PopoverTrigger } from "@cuentalibre/ui/components/popover";
import { Field } from "./form-fields";
import { invoiceSettingsStore, useInvoiceSettings } from "./invoice-settings";

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  blocks: NoteBlock[];
  onBlocks: (blocks: NoteBlock[]) => void;
}

export function InvoiceNotes({ label, value, onChange, blocks, onBlocks }: Props) {
  const { t } = useTranslation(undefined, { keyPrefix: "sales.salesForm.invoiceNotes" });
  const { noteTemplates } = useInvoiceSettings();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<NoteTemplate | null>(null);
  const remove = (id: string) => onBlocks(blocks.filter((b) => b.id !== id));
  const edit = (template: NoteTemplate) => {
    setOpen(false);
    setEditing(template);
  };
  const saveTemplate = () => {
    if (!editing?.title.trim() || !editing.text.trim()) return;
    const template = { id: editing.id || newId(), title: editing.title.trim(), text: editing.text.trim() };
    invoiceSettingsStore.update({
      noteTemplates: editing.id
        ? noteTemplates.map((n) => (n.id === template.id ? template : n))
        : [...noteTemplates, template],
    });
    if (!editing.id) onBlocks([...blocks, template]);
    setEditing(null);
  };
  return (
    <Field label={label} help={t("documentHelp")}>
      {(p) => (
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button variant="secondary" className="justify-between" disabled={!!editing}>
                {t("saved")} <ChevronDown aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] overflow-y-auto p-2"
            >
              {noteTemplates.map((n) => (
                <div key={n.id} className="flex items-center gap-1">
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-muted">
                    <Checkbox
                      checked={blocks.some((b) => b.id === n.id)}
                      onChange={(e) => (e.target.checked ? onBlocks([...blocks, { ...n }]) : remove(n.id))}
                    />
                    <span className="wrap-anywhere">{n.title}</span>
                  </label>
                  <Button variant="ghost" size="icon" aria-label={t("edit", n)} onClick={() => edit(n)}>
                    <Pencil aria-hidden="true" />
                  </Button>
                </div>
              ))}
              <Button variant="link" onClick={() => edit({ id: "", title: "", text: "" })}>
                <Plus aria-hidden="true" />
                {t("create")}
              </Button>
            </PopoverContent>
          </Popover>
          {editing && (
            <div className="flex flex-col gap-2 rounded-xl bg-muted p-3">
              <strong className="text-sm">{t(editing.id ? "editTemplate" : "newTemplate")}</strong>
              <Input
                aria-label={t("titleNote")}
                placeholder={t("titlePlaceholder")}
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              />
              <Textarea
                rows={3}
                aria-label={t("descriptionNote")}
                placeholder={t("descriptionNote")}
                value={editing.text}
                onChange={(e) => setEditing({ ...editing, text: e.target.value })}
              />
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="secondary" size="sm" onClick={() => setEditing(null)}>
                  {t("action")}
                </Button>
                <Button size="sm" disabled={!editing.title.trim() || !editing.text.trim()} onClick={saveTemplate}>
                  {t(editing.id ? "update" : "action2")}
                </Button>
              </div>
            </div>
          )}
          {blocks.map((block) => (
            <div key={block.id}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium wrap-anywhere">{block.title}</span>
                <Button variant="ghost" size="icon" aria-label={t("remove", block)} onClick={() => remove(block.id)}>
                  <X aria-hidden="true" />
                </Button>
              </div>
              <Textarea
                rows={3}
                aria-label={block.title}
                value={block.text}
                onChange={(e) =>
                  onBlocks(
                    blocks.map((b) => (b.id === block.id ? { id: b.id, title: b.title, text: e.target.value } : b)),
                  )
                }
              />
            </div>
          ))}
          <Textarea
            {...p}
            rows={2}
            placeholder={t("free")}
            className="flex-1"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </div>
      )}
    </Field>
  );
}
