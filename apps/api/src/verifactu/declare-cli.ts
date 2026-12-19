import { readFileSync } from "node:fs";
import { declarationActionSchema } from "@cuentalibre/contracts";
import { createDb } from "../db/client";
import { loadEnv } from "../env";
import { applyCommands } from "../sync/write";
import { subscribe } from "./declarations";

const env = loadEnv();
if (!env.STRIPE_SECRET_KEY) throw new Error("Cloud only");
let raw: unknown;
try {
  raw = JSON.parse(readFileSync(0, "utf8"));
} catch {
  throw new Error("Invalid declaration JSON");
}
const parsed = declarationActionSchema.safeParse(raw);
if (!parsed.success) throw new Error("Invalid declaration");
const input = parsed.data;
const db = createDb(env.DATABASE_URL);
try {
  await applyCommands(
    db,
    {
      organizationId: input.organizationId,
      userId: null,
      activationChange: (tx) => subscribe(tx, "cloud", env, input, null),
    },
    [],
  );
} catch {
  throw new Error("Declaration could not be stored. Verify the reviewed document, revision and configuration.");
} finally {
  await db.$client.end();
}
