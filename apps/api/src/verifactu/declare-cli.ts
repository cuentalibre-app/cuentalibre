import { declarationActionSchema } from "@cuentalibre/contracts";
import { eq } from "drizzle-orm";
import { producerProfile, signedDeclaration } from "../db/schema";
import { runAdmin } from "./admin-cli";
import { cloudProducer, subscribe, template } from "./declarations";

await runAdmin({
  async check(db) {
    await db.select().from(producerProfile).limit(0);
    await db.select().from(signedDeclaration).limit(0);
  },
  async prepare(db, env, organizationId) {
    const [profile] = await db
      .select({ revision: producerProfile.revision })
      .from(producerProfile)
      .where(eq(producerProfile.deployment, "cloud"));
    return {
      organizationId,
      revision: profile?.revision ?? null,
      document: { ...template("cloud"), producer: cloudProducer(env), date: "", town: "", country: "" },
      confirm: false,
    };
  },
  async change(tx, env, input) {
    await subscribe(tx, "cloud", env, declarationActionSchema.parse(input), null);
  },
});
