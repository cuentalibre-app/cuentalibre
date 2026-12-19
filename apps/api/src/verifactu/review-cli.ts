import { readFileSync } from "node:fs";
import { createDb } from "../db/client";
import { loadEnv } from "../env";
import { applyCommands } from "../sync/write";
import { review, reviewSchema } from "./review";

const input = reviewSchema.parse(JSON.parse(readFileSync(0, "utf8")));
const db = createDb(loadEnv().DATABASE_URL);
try {
  await applyCommands(
    db,
    { organizationId: input.organizationId, userId: null, activationChange: (tx) => review(tx, input) },
    [],
  );
} finally {
  await db.$client.end();
}
