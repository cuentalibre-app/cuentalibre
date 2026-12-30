import { published } from "./env";

/** With E2E_REVISION, waits until the address serves that commit, so the previous version isn't the one tested. */
export default async function waitForRevision() {
  const revision = process.env.E2E_REVISION;
  if (!published || !revision) return;
  for (let attempt = 0; attempt < 30; attempt++) {
    const html = await fetch(`${published}/`).then(
      (response) => response.text(),
      () => "",
    );
    if (html.includes(`content="${revision}"`)) return;
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  throw new Error(`${published} doesn't serve ${revision}`);
}
