import { expect, it } from "vitest";
import { localizedNews } from "./announcements";

it("shows the news in Spanish when a draft language doesn't have it", () => {
  const es = { title: "Novedad", detail: "" };
  const en = { title: "News", detail: "" };
  expect(localizedNews({ es, en }, "en")).toBe(en);
  expect(localizedNews({ es, en }, "gl")).toBe(es);
});
