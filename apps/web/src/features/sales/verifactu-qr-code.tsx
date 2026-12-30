import { qrModules, qrRuns } from "./verifactu-qr";

/** The record's QR code, black on white in both themes so phones can read it from the screen. */
export default function VerifactuQrCode({ url, label }: { url: string; label: string }) {
  const modules = qrModules(url);
  const size = modules.length + 4;
  const path = qrRuns(modules)
    .map((run) => `M${run.x} ${run.y}h${run.length}v1h-${run.length}z`)
    .join("");
  return (
    <svg
      viewBox={`-2 -2 ${size} ${size}`}
      role="img"
      aria-label={label}
      className="size-24 rounded-md"
      shapeRendering="crispEdges"
    >
      <rect x={-2} y={-2} width={size} height={size} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
