import type { Contact, NoteTemplate } from "@cuentalibre/contracts";

/*
 * Saved notes are copied into a document's public notes as plain text, one
 * paragraph each, so an issued document keeps the text it was issued with.
 * A saved note counts as included while its text is in the notes.
 */

export const hasNote = (notes: string, text: string) => text.trim() !== "" && notes.includes(text.trim());

/** The notes with the text added as a paragraph of its own, unless it's already there. */
export function addNote(notes: string, text: string): string {
  const note = text.trim();
  if (!note || hasNote(notes, note)) return notes;
  return notes.trim() ? `${notes.trimEnd()}\n\n${note}` : note;
}

/** The notes without the text, and without the blank lines it leaves. */
export function removeNote(notes: string, text: string): string {
  const note = text.trim();
  if (!note) return notes;
  return notes
    .split(note)
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The client's saved notes, in the order they were saved; unknown ids are ignored. */
export const clientNotes = (client: Contact | undefined, templates: NoteTemplate[]) =>
  templates.filter((t) => client?.noteTemplateIds?.includes(t.id));

/** Swaps the saved notes of the previous client for those of the new one, keeping the rest. */
export function switchClientNotes(
  notes: string,
  previous: Contact | undefined,
  next: Contact,
  templates: NoteTemplate[],
): string {
  const kept = clientNotes(next, templates);
  const dropped = clientNotes(previous, templates).filter((t) => !kept.includes(t));
  return kept.reduce(
    (n, t) => addNote(n, t.text),
    dropped.reduce((n, t) => removeNote(n, t.text), notes),
  );
}
