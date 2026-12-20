import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { producerSchema } from "@cuentalibre/contracts";
import { checkSpanishTaxId } from "@cuentalibre/core";
import { createDb, type Db, type Tx } from "../db/client";
import { organization } from "../db/schema";
import { loadEnv, type Env } from "../env";
import { applyCommands } from "../sync/write";
import { cloudProducer } from "./declarations";
import { system } from "./record";

interface Tool {
  check: (db: Db) => Promise<void>;
  prepare: (db: Db, env: Env, id: string) => Promise<unknown>;
  change: (tx: Tx, env: Env, input: unknown) => Promise<void>;
}

export async function runAdmin(tool: Tool) {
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
        await tool.check(db);
        console.log(`Cloud ${env.VERIFACTU_ENV} · ${system.version} · ready`);
        return;
      }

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
        console.log(JSON.stringify(await tool.prepare(db, env, organizationId), null, 2));
        return;
      }

      const rollback = new Error("Dry run");
      try {
        await applyCommands(
          db,
          {
            organizationId,
            userId: null,
            activationChange: async (tx) => {
              await tool.change(tx, env, input);
              if (mode === "--dry-run") throw rollback;
            },
          },
          [],
        );
      } catch (error) {
        if (error !== rollback) throw error;
      }
      console.log(mode === "--dry-run" ? "Validated and rolled back." : "Applied.");
    } finally {
      await db.$client.end();
    }
  } catch {
    // Parser and database errors can contain evidence, personal data or credentials.
    console.error(failure);
    process.exitCode = 1;
  }
}
