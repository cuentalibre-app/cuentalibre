// Runs `drizzle-kit generate`, then deletes every snapshot but the latest. drizzle-kit only diffs
// the schema against the latest snapshot and the migrator reads just the journal and the SQL, so
// older snapshots are dead weight (about 110 KB each); their history stays in git.
import { spawnSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";

const { status } = spawnSync("drizzle-kit", ["generate", ...process.argv.slice(2)], {
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (status !== 0) process.exit(status ?? 1);

const meta = new URL("./drizzle/meta/", import.meta.url);
const snapshots = readdirSync(meta)
  .filter((name) => name.endsWith("_snapshot.json"))
  .sort();
for (const name of snapshots.slice(0, -1)) rmSync(new URL(name, meta));
