import type { Backend } from "./backend";

/*
 * The backend of the demo: data lives only in memory and every change is
 * accepted. The demo has no server, so its screens show the server's features
 * as the app does and say they need an account when used, or leave them out.
 */
export const demoBackend = {
  send: () => Promise.resolve(),
} satisfies Backend;

/** Server features the demo doesn't have. */
const notInDemo = [
  "upload",
  "fileUrl",
  "files",
  "sendEmail",
  "emailsOf",
  "emailSender",
  "apiKeys",
  "billing",
  "extractPurchase",
  "extractionUsage",
  "helpChat",
  "writeToSupport",
  "members",
] as const satisfies readonly (keyof Backend)[];

// Fails typecheck when Backend gains a feature the demo hasn't decided on: add it to demoBackend or to notInDemo.
type Undecided = Exclude<keyof Backend, keyof typeof demoBackend | (typeof notInDemo)[number]>;
export const demoCoversBackend: [Undecided] extends [never] ? true : Undecided = true;
