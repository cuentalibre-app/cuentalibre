import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, Pencil, Plus, Trash2, X } from "lucide-react";
import { newId } from "@cuentalibre/core";
import { isBuiltInNote, type NoteBlock, type NoteTemplate } from "@cuentalibre/contracts";
import { Button } from "@cuentalibre/ui/components/button";
import { Checkbox, Input, Textarea } from "@cuentalibre/ui/components/input";
import { Popover, PopoverContent, PopoverTrigger } from "@cuentalibre/ui/components/popover";
import { currentBackend, localBackend } from "@/data/backend";
import { contactsStore, useContacts } from "@/features/contacts/contacts-store";
import { ConfirmDialog } from "@/features/settings/settings-parts";
import { availableNotes, originalNotes, saveNote } from "./document-notes";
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
  const [deleting, setDeleting] = useState<NoteTemplate | null>(null);
  // Free text is no longer offered; documents that already have it keep the box until saved without it
  const [hasFree, setHasFree] = useState(value !== "");
  if (value && !hasFree) setHasFree(true);
  const clients = useContacts("client");
  const affected = deleting ? clients.filter((c) => c.defaultNoteIds?.includes(deleting.id)) : [];
  const original = editing && originalNotes().find((n) => n.id === editing.id);
  const notes = availableNotes(noteTemplates);
  const deleteTemplate = () => {
    if (!deleting || isBuiltInNote(deleting.id)) return;
    invoiceSettingsStore.update({ noteTemplates: noteTemplates.filter((n) => n.id !== deleting.id) });
    // The API returns the affected clients in the same change feed. The demo has no server.
    if (currentBackend() === localBackend)
      for (const client of affected) {
        const ids = client.defaultNoteIds?.filter((id) => id !== deleting.id);
        contactsStore.update("client", client.id, { defaultNoteIds: ids?.length ? ids : undefined });
      }
  };
  const remove = (id: string) => onBlocks(blocks.filter((b) => b.id !== id));
  const edit = (template: NoteTemplate) => {
    setOpen(false);
    setEditing(template);
  };
  const saveTemplate = () => {
    if (!editing?.title.trim() || !editing.text.trim()) return;
    const template = { id: editing.id || newId(), title: editing.title.trim(), text: editing.text.trim() };
    invoiceSettingsStore.update({ noteTemplates: saveNote(noteTemplates, template) });
    if (!editing.id) onBlocks([...blocks, template]);
    setEditing(null);
  };
  return (
    <Field label={label} help={t("documentHelp")}>
      {(p) => (
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <Button {...p} variant="secondary" className="justify-between" disabled={!!editing}>
                {t("saved")} <ChevronDown aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="start"
              className="max-h-[var(--radix-popover-content-available-height)] w-[var(--radix-popover-trigger-width)] overflow-y-auto p-2"
            >
              {(["builtIn", "custom"] as const).map((group) => {
                const items = notes.filter((n) => isBuiltInNote(n.id) === (group === "builtIn"));
                if (!items.length) return null;
                return (
                  <fieldset key={group} className="min-w-0 border-b border-divider py-1">
                    <legend className="px-2 pt-2 text-xs font-semibold text-muted-foreground">{t(group)}</legend>
                    {items.map((n) => (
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
                        {group === "custom" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={t("deleteTemplate", n)}
                            onClick={() => {
                              setOpen(false);
                              setDeleting(n);
                            }}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </fieldset>
                );
              })}
              <Button
                variant="link"
                className="inline-flex items-center gap-1 px-2 py-2 text-sm"
                onClick={() => edit({ id: "", title: "", text: "" })}
              >
                <Plus aria-hidden="true" />
                {t("create")}
              </Button>
            </PopoverContent>
          </Popover>
          <ConfirmDialog
            open={!!deleting}
            onOpenChange={(v) => !v && setDeleting(null)}
            title={t("confirmDelete", { title: deleting?.title ?? "" })}
            confirmLabel={t("deleteAction")}
            danger
            onConfirm={deleteTemplate}
          >
            {affected.length > 0 && <p className="m-0">{t("affected", { count: affected.length })}</p>}
            <p className="m-0">{t("keepCopies")}</p>
          </ConfirmDialog>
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
              {original && (
                <Button
                  variant="link"
                  className="self-start"
                  disabled={editing.title === original.title && editing.text === original.text}
                  onClick={() => setEditing(original)}
                >
                  {t("restore")}
                </Button>
              )}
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
          {hasFree && (
            <Textarea
              rows={2}
              aria-label={t("free")}
              placeholder={t("free")}
              value={value}
              onChange={(e) => onChange(e.target.value)}
            />
          )}
        </div>
      )}
    </Field>
  );
}
