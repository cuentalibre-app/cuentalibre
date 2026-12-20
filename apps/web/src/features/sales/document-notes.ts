import {
  BUILT_IN_NOTE_IDS,
  isBuiltInNote,
  type Contact,
  type NoteBlock,
  type NoteTemplate,
  type SalesDocument,
} from "@cuentalibre/contracts";
import { t } from "@/i18n";

export function originalNotes(): NoteTemplate[] {
  return BUILT_IN_NOTE_IDS.map((id) => ({
    id,
    title: t(`sales.salesForm.noteLibrary.${id}.title`),
    text: t(`sales.salesForm.noteLibrary.${id}.text`),
  }));
}

/** Settings contain custom notes and only the built-ins the organization has changed. */
export function availableNotes(saved: NoteTemplate[]) {
  return [
    ...originalNotes().map((original) => saved.find((n) => n.id === original.id) ?? original),
    ...saved.filter((n) => !isBuiltInNote(n.id)),
  ];
}

export function saveNote(saved: NoteTemplate[], note: NoteTemplate) {
  const original = originalNotes().find((n) => n.id === note.id);
  if (original && original.title === note.title && original.text === note.text)
    return saved.filter((n) => n.id !== note.id);
  return saved.some((n) => n.id === note.id) ? saved.map((n) => (n.id === note.id ? note : n)) : [...saved, note];
}

export function changeNoteClient(
  blocks: NoteBlock[],
  client: Pick<Contact, "defaultNoteIds"> | undefined,
  templates: NoteTemplate[],
): NoteBlock[] {
  const manual = blocks.filter((b) => !b.fromClient);
  const defaults = templates.filter(
    (t) => client?.defaultNoteIds?.includes(t.id) && !manual.some((b) => b.id === t.id),
  );
  return [...manual, ...defaults.map((t) => ({ ...t, fromClient: true as const }))];
}

/** The notes a document prints, in order: each chosen note with its title, then the free text untitled. */
export function documentNotes(
  doc: Pick<SalesDocument, "publicNotes" | "noteBlocks">,
): { title: string; text: string }[] {
  return [...(doc.noteBlocks ?? []), { title: "", text: doc.publicNotes }]
    .map((n) => ({ title: n.title.trim(), text: n.text.trim() }))
    .filter((n) => n.text);
}

/** The printed notes as plain text, for formats without titles (Facturae). */
export function printedNotes(doc: Pick<SalesDocument, "publicNotes" | "noteBlocks">) {
  return documentNotes(doc)
    .map((n) => n.text)
    .join("\n\n");
}
