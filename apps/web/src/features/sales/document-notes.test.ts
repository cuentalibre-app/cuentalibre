import { describe, expect, it } from "vitest";
import { availableNotes, changeNoteClient, documentNotes, printedNotes, saveNote } from "./document-notes";
import { salesDocumentSchema } from "@cuentalibre/contracts";

const a = { id: "a", title: "Transfer", text: "Pay by transfer." };
const b = { id: "b", title: "Terms", text: "Terms apply." };
const client = { id: "c", name: "Client", taxId: "", defaultNoteIds: ["a", "b"] };

describe("document notes", () => {
  it("ships seven originals and saves only overrides alongside custom notes", () => {
    const originals = availableNotes([]);
    expect(originals).toHaveLength(7);
    expect(new Set(originals.map((n) => n.title)).size).toBe(7);
    expect(originals.every((n) => n.text && !n.text.startsWith("sales."))).toBe(true);
    const original = originals[0]!;
    const override = { ...original, title: "Updated", text: "Revised" };
    const saved = saveNote([a], override);
    expect(saved).toEqual([a, override]);
    expect(availableNotes(saved)).toEqual([override, ...originals.slice(1), a]);
    expect(saveNote(saved, original)).toEqual([a]);
    expect(changeNoteClient([], { defaultNoteIds: [original.id] }, availableNotes([a]))).toEqual([
      { ...original, fromClient: true },
    ]);
  });
  it("copies defaults once and replaces only untouched defaults on a client change", () => {
    const blocks = changeNoteClient([a], client, [a, b]);
    expect(blocks).toEqual([a, { ...b, fromClient: true }]);
    expect(changeNoteClient(blocks, undefined, [a, b])).toEqual([a]);
    expect(changeNoteClient(blocks, { ...client, defaultNoteIds: ["a"] }, [a, b])).toEqual([a]);
    expect(changeNoteClient([{ ...b, text: "Edited" }], client, [a, b])[0]?.text).toBe("Edited");
  });
  it("prints snapshots without titles before free text and keeps old documents intact", () => {
    const blocks = changeNoteClient([], client, [a, b]);
    expect(printedNotes({ noteBlocks: blocks, publicNotes: "  Thank you. " })).toBe(
      "Pay by transfer.\n\nTerms apply.\n\nThank you.",
    );
    expect(printedNotes({ publicNotes: "Old note" })).toBe("Old note");
  });
  it("lists printed notes with their titles and the free text untitled", () => {
    expect(documentNotes({ noteBlocks: [a, { ...b, text: " " }], publicNotes: " Thank you. " })).toEqual([
      { title: "Transfer", text: "Pay by transfer." },
      { title: "", text: "Thank you." },
    ]);
  });
  it("rejects duplicate template IDs", () => {
    expect(salesDocumentSchema.shape.noteBlocks.safeParse([a, a]).success).toBe(false);
  });
});
