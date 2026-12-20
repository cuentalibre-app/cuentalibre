import { describe, expect, it } from "vitest";
import { changeNoteClient, printedNotes } from "./document-notes";
import { salesDocumentSchema } from "@cuentalibre/contracts";

const a = { id: "a", title: "Transfer", text: "Pay by transfer." };
const b = { id: "b", title: "Terms", text: "Terms apply." };
const client = { id: "c", name: "Client", taxId: "", defaultNoteIds: ["a", "b"] };

describe("document notes", () => {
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
  it("rejects duplicate template IDs", () => {
    expect(salesDocumentSchema.shape.noteBlocks.safeParse([a, a]).success).toBe(false);
  });
});
