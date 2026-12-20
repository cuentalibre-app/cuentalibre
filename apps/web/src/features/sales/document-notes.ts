import type { Contact, NoteBlock, NoteTemplate, SalesDocument } from "@cuentalibre/contracts";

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

export function printedNotes(doc: Pick<SalesDocument, "publicNotes" | "noteBlocks">) {
  return [...(doc.noteBlocks ?? []).map((b) => b.text), doc.publicNotes]
    .map((text) => text.trim())
    .filter(Boolean)
    .join("\n\n");
}
