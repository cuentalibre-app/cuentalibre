import { describe, expect, it } from "vitest";
import { qrModules, qrRuns } from "./verifactu-qr";

const url =
  "https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?nif=89890001K&numserie=12345678%26G33&fecha=01-01-2024&importe=241.40";

describe("VERI*FACTU QR code", () => {
  it("encodes the checker link in a square without a margin", () => {
    const modules = qrModules(url);
    expect(modules.length).toBeGreaterThanOrEqual(21);
    expect(modules.every((row) => row.length === modules.length)).toBe(true);
    // Finder pattern in the top left corner, so there is no quiet zone inside
    expect(modules[0]!.slice(0, 7).every(Boolean)).toBe(true);
  });

  it("draws exactly the dark modules as runs", () => {
    const modules = qrModules(url);
    const drawn = modules.map((row) => row.map(() => false));
    for (const { x, y, length } of qrRuns(modules)) for (let i = 0; i < length; i++) drawn[y]![x + i] = true;
    expect(drawn).toEqual(modules);
  });
});
