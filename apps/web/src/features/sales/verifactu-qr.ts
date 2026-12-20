import { encode } from "uqr";

/** Black and white modules of the QR code of a VERI*FACTU record, row by row, without a margin. */
export function qrModules(url: string): boolean[][] {
  // Order HAC/1177/2024, art. 21: ISO/IEC 18004 with error correction level M
  return encode(url, { ecc: "M", border: 0 }).data;
}

/** The dark modules as horizontal runs, so drawing takes a rectangle per run rather than per module. */
export function qrRuns(modules: boolean[][]): { x: number; y: number; length: number }[] {
  const runs: { x: number; y: number; length: number }[] = [];
  modules.forEach((row, y) => {
    let start = -1;
    row.forEach((dark, x) => {
      if (dark && start < 0) start = x;
      if (!dark && start >= 0) {
        runs.push({ x: start, y, length: x - start });
        start = -1;
      }
    });
    if (start >= 0) runs.push({ x: start, y, length: row.length - start });
  });
  return runs;
}
