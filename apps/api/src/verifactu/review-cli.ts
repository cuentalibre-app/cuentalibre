import { activation } from "../db/schema";
import { enrollment } from "./activation";
import { runAdmin } from "./admin-cli";
import { review, reviewSchema } from "./review";

await runAdmin({
  async check(db) {
    await db.select().from(activation).limit(0);
  },
  async prepare(db, env, organizationId) {
    const row = await enrollment(db, organizationId);
    if (
      !row?.requestedBy ||
      row.verificationId ||
      row.declarationId ||
      row.environment !== env.VERIFACTU_ENV ||
      row.proxy !== env.VERIFACTU_PRODUCER_NIF
    )
      throw new Error();
    return {
      organizationId,
      revision: row.revision,
      issuer: row.issuer,
      environment: row.environment,
      decision: "verify",
      proxy: row.proxy,
      power: "IZ860",
      grantRef: "",
      accountRef: "",
      validFrom: "",
      validUntil: "",
    };
  },
  async change(tx, env, raw) {
    const input = reviewSchema.parse(raw);
    if (
      input.environment !== env.VERIFACTU_ENV ||
      (input.decision === "verify" && input.proxy !== env.VERIFACTU_PRODUCER_NIF)
    )
      throw new Error();
    await review(tx, input);
  },
});
