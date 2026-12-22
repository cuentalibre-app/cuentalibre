import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { declarationActionSchema, producerSchema } from "@cuentalibre/contracts";
import { checkSpanishTaxId } from "@cuentalibre/core";
import { createDb } from "../db/client";
import { organization, producerProfile, signedDeclaration } from "../db/schema";
import { loadEnv } from "../env";
import { applyCommands } from "../sync/write";
import { cloudProducer, subscribe, template } from "./declarations";
import { system } from "./record";

// Run by the Cloud operator to subscribe the producer's declaration.
let failure = "Invalid CLI arguments. Choose --check, --prepare, --dry-run or --apply.";
try {
  const args = process.argv.slice(2);
  const staging = args[0] === "--staging";
  if (staging) args.shift();
  const mode = z.tuple([z.enum(["--check", "--prepare", "--dry-run", "--apply"])]).parse(args)[0];
  failure = "Check Cloud configuration and the selected environment.";
  const env = loadEnv();
  if (!env.STRIPE_SECRET_KEY || !process.env.DATABASE_URL) throw new Error();
  if (staging && (env.VERIFACTU_ENV !== "test" || env.WEB_ORIGIN !== "https://app-staging.cuentalibre.es"))
    throw new Error();
  const producer = producerSchema.parse(cloudProducer(env));
  if (!checkSpanishTaxId(producer.taxId).valid) throw new Error();

  const db = createDb(env.DATABASE_URL);
  try {
    if (mode === "--check") {
      failure = "Check the database connection and VERI*FACTU migrations.";
      await db.select().from(producerProfile).limit(0);
      await db.select().from(signedDeclaration).limit(0);
      console.log(`Cloud ${env.VERIFACTU_ENV} · ${system.version} · ready`);
    } else {
      failure = "Check the input JSON and organization.";
      const input: unknown = JSON.parse(readFileSync(0, "utf8"));
      const { organizationId } = z.object({ organizationId: z.uuid() }).parse(input);
      const [org] = await db
        .select({ id: organization.id })
        .from(organization)
        .where(eq(organization.id, organizationId));
      if (!org) throw new Error();
      failure = "Check the reviewed input, revision and current configuration.";
      if (mode === "--prepare") {
        if (process.stdout.isTTY) {
          failure = "Redirect the private template to a protected file.";
          throw new Error();
        }
        const [profile] = await db
          .select({ revision: producerProfile.revision })
          .from(producerProfile)
          .where(eq(producerProfile.deployment, "cloud"));
        const draft = {
          organizationId,
          revision: profile?.revision ?? null,
          document: { ...template("cloud"), producer, date: "", town: "", country: "" },
          confirm: false,
        };
        console.log(JSON.stringify(draft, null, 2));
      } else {
        const rollback = new Error("Dry run");
        const activationChange = async (tx: Parameters<typeof subscribe>[0]) => {
          await subscribe(tx, "cloud", env, declarationActionSchema.parse(input), null);
          if (mode === "--dry-run") throw rollback;
        };
        await applyCommands(db, { organizationId, userId: null, activationChange }, []).catch((error: unknown) => {
          if (error !== rollback) throw error;
        });
        console.log(mode === "--dry-run" ? "Validated and rolled back." : "Applied.");
      }
    }
  } finally {
    await db.$client.end();
  }
} catch {
  // Parser and database errors can contain evidence, personal data or credentials.
  console.error(failure);
  process.exitCode = 1;
}
