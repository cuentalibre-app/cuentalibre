import { useTranslation } from "react-i18next";
import { useState, type CSSProperties } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { newId } from "@cuentalibre/core";
import type { Tag } from "@cuentalibre/contracts";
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
import { cn } from "@cuentalibre/ui/lib/cn";
import { table } from "@cuentalibre/ui/lib/table";
import { Field } from "@/features/sales/form-fields";
import { EmptyState, IconAction } from "@/features/sales/list-parts";
import { ConfirmDialog, SettingsHeader } from "./settings-parts";
import { TagChip, tagStyle } from "./tag-chip";
import { TAG_SWATCHES, nextTagColor, tagsStore, useTags } from "./tags-store";
import { Page } from "@/components/page";

function TagDialog({ tag, onOpenChange }: { tag: Tag | null; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(tag?.name ?? "");
  const [color, setColor] = useState(() => tag?.color ?? nextTagColor());
  const [submitted, setSubmitted] = useState(false);
  const clash = tagsStore.find(name);
  const nameError = !name.trim()
    ? t("settings.tags.nameError.nameTag")
    : clash && clash.id !== tag?.id
      ? t("settings.tags.nameError.tagName")
      : undefined;

  const save = () => {
    setSubmitted(true);
    if (nameError) return;
    const values = { name: name.trim(), color };
    if (tag) tagsStore.update(tag.id, values);
    else tagsStore.add({ id: newId(), ...values });
    onOpenChange(false);
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogTitle>
          {tag ? t("settings.tags.tagDialog.editTag") : t("settings.tags.tagDialog.createNewTag")}
        </DialogTitle>
        <DialogDescription>{t("settings.tags.tagDialog.tagsInvoicesQuotes")}</DialogDescription>
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Field
            label={t("common.name")}
            required
            error={submitted ? nameError : undefined}
            hint={tag ? t("settings.tags.tagDialog.namePreviousHint") : undefined}
          >
            {(p) => <Input {...p} autoFocus value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}
          </Field>
          <Field label={t("settings.tags.tagDialog.label")}>
            {(p) => (
              <div className="flex flex-wrap items-center gap-2">
                {TAG_SWATCHES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-label={t("settings.tags.tagDialog.ariaLabel", { s })}
                    aria-pressed={color === s}
                    onClick={() => setColor(s)}
                    className={cn(
                      "size-8 cursor-pointer rounded-full border border-border p-0 transition-[scale] duration-150 active:scale-95",
                      color === s && "outline-2 outline-offset-2 outline-ring",
                    )}
                    // A sample of the color itself
                    style={{ backgroundColor: s }}
                  />
                ))}
                <span className="flex h-10 items-center gap-2 rounded-lg border border-input bg-background px-2">
                  <input
                    {...p}
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="size-7 cursor-pointer rounded-sm border-0 bg-transparent p-0"
                  />
                  <span className="text-sm uppercase tabular-nums">{color}</span>
                </span>
              </div>
            )}
          </Field>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {t("settings.tags.tagDialog.view")}
            <span className="rounded-full tag-color px-2.5 text-sm leading-7 font-medium" style={tagStyle(color)}>
              {name.trim() || t("settings.tags.tagDialog.tag")}
            </span>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{t("common.cancel")}</Button>
            </DialogClose>
            <Button type="submit">{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TagsPage() {
  const { t } = useTranslation();
  const tags = useTags();
  const [editing, setEditing] = useState<Tag | "new" | null>(null);
  const [removing, setRemoving] = useState<Tag | null>(null);
  const sorted = [...tags].sort((a, b) => a.name.localeCompare(b.name, "es"));

  const swatch = (t: Tag) => (
    <span className="flex items-center gap-2">
      <span
        className="size-5 rounded-sm border border-border"
        style={{ backgroundColor: t.color }}
        aria-hidden="true"
      />
      <span className="text-sm uppercase tabular-nums">{t.color}</span>
    </span>
  );
  const operations = (tag: Tag) => (
    <span className="flex justify-end gap-0.5">
      <IconAction
        action={{ label: t("settings.tags.editTag", { name: tag.name }), icon: Pencil, run: () => setEditing(tag) }}
      />
      <IconAction
        action={{ label: t("settings.tags.deleteTag", { name: tag.name }), icon: Trash2, run: () => setRemoving(tag) }}
      />
    </span>
  );

  return (
    <TooltipProvider delayDuration={300} skipDelayDuration={300}>
      <Page>
        <SettingsHeader
          title={t("settings.tags.tagsPage.tags")}
          description={t("settings.tags.tagsPage.tagsInvoicesQuotes")}
        >
          <Button className="max-lg:size-10 max-lg:px-0" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" />
            <span className="max-lg:sr-only">{t("settings.tags.tagsPage.newTag")}</span>
          </Button>
        </SettingsHeader>

        {sorted.length === 0 ? (
          <div className="surface">
            <EmptyState message={t("settings.tags.tagsPage.tags2")} hint={t("settings.tags.tagsPage.hint")} />
          </div>
        ) : (
          <>
            <div className="relative hidden overflow-x-auto surface md:block">
              <table className="w-full min-w-[40rem] border-collapse">
                <thead>
                  <tr className={table.headRow}>
                    <th scope="col" className={table.th}>
                      {t("settings.tags.tagsPage.message")}
                    </th>
                    <th scope="col" className={table.th}>
                      {t("settings.tags.tagsPage.nameTag")}
                    </th>
                    <th scope="col" className={table.th}>
                      {t("settings.tags.tagsPage.view")}
                    </th>
                    <th scope="col" className={cn(table.th, "w-0")}>
                      <span className="sr-only">{t("settings.tags.tagsPage.operations")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((t, i) => (
                    <tr key={t.id} className={cn(table.row, "animate-row-in")} style={{ "--i": i } as CSSProperties}>
                      <td className={table.td}>{swatch(t)}</td>
                      <td className={cn(table.td, "font-medium")}>{t.name}</td>
                      <td className={table.td}>
                        <TagChip name={t.name} className="px-2.5 text-xs leading-6" />
                      </td>
                      <td className={cn(table.td, "whitespace-nowrap")}>{operations(t)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="m-0 flex list-none flex-col gap-2 p-0 md:hidden">
              {sorted.map((t) => (
                <li key={t.id} className="flex items-center gap-3 surface py-2 pr-2 pl-4">
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                    <TagChip name={t.name} className="max-w-full truncate px-2.5 text-sm leading-7" />
                    {swatch(t)}
                  </div>
                  {operations(t)}
                </li>
              ))}
            </ul>
            <p className="m-0 text-sm text-muted-foreground">
              {sorted.length} {sorted.length === 1 ? "etiqueta" : "etiquetas"}
            </p>
          </>
        )}

        {editing && (
          <TagDialog
            key={editing === "new" ? "new" : editing.id}
            tag={editing === "new" ? null : editing}
            onOpenChange={(open) => !open && setEditing(null)}
          />
        )}
        <ConfirmDialog
          open={removing !== null}
          onOpenChange={(open) => !open && setRemoving(null)}
          title={t("settings.tags.tagsPage.deleteTag")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={() => removing && tagsStore.remove(removing.id)}
        >
          <p className="m-0">{t("settings.tags.tagsPage.description", { name: removing?.name })}</p>
        </ConfirmDialog>
      </Page>
    </TooltipProvider>
  );
}
