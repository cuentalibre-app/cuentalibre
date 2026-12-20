import { expect, it } from "vitest";
import { clientNotes, hasNote, toggleNote } from "./document-notes";
it("preserves free text and other paragraphs when toggling multiline templates", () => {
  const value = "Uno más\n\nUno\n\nDos\nTres";
  expect(toggleNote(value, "Uno")).toBe("Uno más\n\nDos\nTres");
  expect(toggleNote(value, "Uno más")).toBe("Uno\n\nDos\nTres");
  expect(hasNote(value, "Dos")).toBe(false);
  expect(toggleNote(value, "Dos\nTres")).toBe("Uno más\n\nUno");
});
it("switches defaults without removing manual or edited paragraphs", () => {
  const notes = ["A", "B", "C"].map((id) => ({ id, title: id, text: id }));
  const first = clientNotes("A", [], ["A", "B", "gone"], notes);
  expect(first.publicNotes).toBe("A\n\nB");
  expect(clientNotes(first.publicNotes, first.addedNotes, ["C"], notes).publicNotes).toBe("A\n\nC");
  expect(clientNotes("A\n\nB!", first.addedNotes, [], notes).publicNotes).toBe("A\n\nB!");
});
