import { currentDeclaration, localProfile } from "./verifactu/declarations";
import { serve } from "@hono/node-server";
import { createAiProvider, createChatProvider } from "./ai";
import { loadHelpPrompt } from "./ai/help-guide";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { createBilling } from "./billing";
import { startRetention } from "./billing/retention-job";
import { createDb } from "./db/client";
import { createAccountMailer, createMailer } from "./email/mailer";
import { emailHandler } from "./email/messages";
import { loadEnv } from "./env";
import { handleUncaughtErrors, startErrorReporting, stopErrorReporting } from "./error-reporting";
import { storedActivation, verifiedGrant } from "./verifactu/activation";
import type { Authority } from "./verifactu/authority";
import { certificateConfig, localCredentials } from "./verifactu/certificate";
import { startReminders } from "./verifactu/reminders";
import { deliveryHandler } from "./verifactu/worker";
import { startWorker } from "./outbox/worker";
import { createNewsletter } from "./newsletter";
import { createStorage } from "./storage";

const env = loadEnv();
startErrorReporting(env);
handleUncaughtErrors();
const db = createDb(env.DATABASE_URL);
const storage = createStorage(env);
const mailer = createMailer(env);
const accountMailer = createAccountMailer(env);
const billing = createBilling(env);
const chatProvider = createChatProvider(env);
const newsletter = createNewsletter(env);
const localConfig = !billing && !env.STRIPE_SECRET_KEY && certificateConfig(env);
// #269 must supply a current declaration before either deployment can issue.
const authority: Authority | null = localConfig
  ? {
      deployment: "selfHosted",
      environment: localConfig.environment,
      local: localCredentials(localConfig),
      activation: async () => null,
      profile: localProfile,
      declaration: (tx) => currentDeclaration(tx, "selfHosted", env),
    }
  : billing && env.VERIFACTU_PRODUCER_NIF && env.VERIFACTU_PRODUCER_NAME
    ? {
        deployment: "cloud",
        env,
        proxy: env.VERIFACTU_PRODUCER_NIF,
        // The operator credential comes from the restricted Cloud provider (#263).
        operator: async () => null,
        declaration: (tx) => currentDeclaration(tx, "cloud", env),
        grant: verifiedGrant,
        activation: async () => null,
      }
    : null;
if (authority) authority.activation = storedActivation(authority);
const app = createApp({
  authority,
  db,
  auth: createAuth(db, env, accountMailer, newsletter),
  env,
  storage,
  mailer,
  accountMailer,
  billing,
  newsletter,
  ai: createAiProvider(env),
  chat: chatProvider && {
    provider: chatProvider,
    prompt: loadHelpPrompt(env.AI_CHAT_DOCS_DIR),
    dailyQuestions: env.AI_CHAT_DAILY_QUESTIONS,
  },
});

const stopReminders =
  localConfig && accountMailer ? startReminders(db, accountMailer, env.HA_AVISOS_WEBHOOK) : async () => {};
const stopWorker = startWorker(db, {
  verifactu: deliveryHandler(db, authority, env.HA_AVISOS_WEBHOOK),
  email: emailHandler(db, storage, mailer),
});

// Only Cloud deletes organizations left read-only too long: self-hosted ones never go read-only
const stopRetention = billing
  ? startRetention({ db, storage, billing, mailer: accountMailer, webOrigin: env.WEB_ORIGIN })
  : async () => {};

const server = serve(
  {
    fetch: app.fetch,
    port: env.PORT,
    // A slow client can't hold a connection: its headers must arrive within 15 seconds and
    // the whole request, a 10 MB upload included, within two minutes.
    serverOptions: { headersTimeout: 15_000, requestTimeout: 120_000 },
  },
  (info) => {
    console.log(`API listening on http://localhost:${info.port}/v1`);
  },
);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () =>
    server.close(
      () =>
        void Promise.all([stopWorker(), stopReminders(), stopRetention(), stopErrorReporting()]).then(() =>
          process.exit(0),
        ),
    ),
  );
}
