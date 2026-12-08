import type { Contact } from "@cuentalibre/contracts";
import { describe, expect, it } from "vitest";
import { addNote, hasNote, removeNote, switchClientNotes } from "./notes-model";

const late = { id: "late", title: "Intereses de demora", text: "El retraso en el pago devengará intereses." };
const ip = { id: "ip", title: "Propiedad intelectual", text: "Los derechos no se ceden hasta el pago." };
const templates = [late, ip];
const client = (noteTemplateIds?: string[]): Contact => ({
  id: "c",
  name: "Cliente",
  taxId: "B12345678",
  noteTemplateIds,
});

describe("saved notes in a document", () => {
  it("adds each note as a paragraph, once", () => {
    const notes = addNote(addNote("", late.text), ip.text);
    expect(notes).toBe(`${late.text}\n\n${ip.text}`);
    expect(addNote(notes, late.text)).toBe(notes);
    expect(hasNote(notes, ip.text)).toBe(true);
  });

  it("keeps what the user wrote when adding", () => {
    expect(addNote("Entrega en mano.\n", late.text)).toBe(`Entrega en mano.\n\n${late.text}`);
  });

  it("removes a note and the blank lines it leaves", () => {
    const notes = `Entrega en mano.\n\n${late.text}\n\n${ip.text}`;
    expect(removeNote(notes, late.text)).toBe(`Entrega en mano.\n\n${ip.text}`);
    expect(removeNote(notes, ip.text)).toBe(`Entrega en mano.\n\n${late.text}`);
  });

  it("swaps the previous client's notes for the new client's", () => {
    const notes = `Entrega en mano.\n\n${late.text}`;
    expect(switchClientNotes(notes, client(["late"]), client(["ip"]), templates)).toBe(
      `Entrega en mano.\n\n${ip.text}`,
    );
    expect(switchClientNotes(notes, client(["late"]), client(["late", "ip"]), templates)).toBe(
      `${notes}\n\n${ip.text}`,
    );
    expect(switchClientNotes("", undefined, client(["gone", "late"]), templates)).toBe(late.text);
  });
});
