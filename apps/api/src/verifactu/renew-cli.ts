import { createDb } from "../db/client";
import { loadEnv } from "../env";
import { renew } from "./declarations";
import { system } from "./record";

// Run by the deploy workflows after restarting the API. Their logs are public, so it prints no
// producer data and no database errors.
const messages = {
  none: "No declaration to renew: an operator subscribes the first one.",
  current: `The declaration of ${system.version} is already subscribed.`,
  renewed: `Subscribed the declaration of ${system.version}.`,
  otherProducer: "The producer's NIF is missing or has changed: an operator has to subscribe the declaration.",
};

try {
  const env = loadEnv();
  if (!env.STRIPE_SECRET_KEY || !process.env.DATABASE_URL) throw new Error();
  const db = createDb(env.DATABASE_URL);
  try {
    const result = await db.transaction((tx) => renew(tx, env));
    console.log(messages[result]);
    if (result === "otherProducer") process.exitCode = 1;
  } finally {
    await db.$client.end();
  }
} catch {
  console.error("Could not renew the declaration. Check the Cloud configuration and the database.");
  process.exitCode = 1;
}
