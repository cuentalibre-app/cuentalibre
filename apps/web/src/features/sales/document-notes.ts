import type { NoteTemplate } from "@cuentalibre/contracts";

// Match whole paragraphs only, including templates with internal line breaks.
function position(value: string, text: string) {
  return text ? ("\n\n" + value + "\n\n").indexOf("\n\n" + text + "\n\n") : -1;
}

export function hasNote(value: string, text: string) {
  return position(value, text.trim()) >= 0;
}

export function toggleNote(value: string, text: string) {
  text = text.trim();
  if (!text) return value;
  const start = position(value, text);
  if (start < 0) return value ? value + "\n\n" + text : text;
  return start === 0 ? value.slice(text.length + 2) : value.slice(0, start - 2) + value.slice(start + text.length);
}

export function clientNotes(value: string, previous: string[], ids: string[] = [], templates: NoteTemplate[]) {
  for (const text of previous) if (hasNote(value, text)) value = toggleNote(value, text);
  const added: string[] = [];
  for (const { id, text } of templates) {
    if (ids.includes(id) && text.trim() && !hasNote(value, text)) {
      value = toggleNote(value, text);
      added.push(text);
    }
  }
  return { publicNotes: value, addedNotes: added };
}
