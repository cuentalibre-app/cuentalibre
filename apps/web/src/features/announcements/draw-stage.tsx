import { createRoot } from "react-dom/client";
import { Stage } from "./announcement-dialog";
import { ANNOUNCEMENTS } from "./announcements";

/** Loaded in the page by scripts/announcement-shots.ts, never by the app, to draw the changelog's picture with the window's own component. */
export function drawStage(shots: Record<"back" | "middle" | "phone", string>) {
  const cover = document.createElement("div");
  cover.id = "announcement-stage";
  cover.className = "fixed top-0 left-0 z-100 flex h-130 w-190 bg-background";
  document.body.append(cover);
  const same = (src: string) => ({ light: src, dark: src });
  createRoot(cover).render(
    <Stage
      shots={{ back: same(shots.back), middle: same(shots.middle), phone: same(shots.phone) }}
      className="bg-primary-soft lg:rounded-none"
    />,
  );
  return ANNOUNCEMENTS[0].version;
}
