import { z } from "zod";

export const SUPPORT_MESSAGE_MAX_LENGTH = 5000;

/** What a message to support is about. */
export const supportKindSchema = z.enum(["question", "suggestion", "problem"]);
export type SupportKind = z.infer<typeof supportKindSchema>;

/**
 * A message to the people behind the instance, sent from the app's help page. `version` is the
 * app's (`1.3.9`, or a commit's short hash) and `screen` the path it was sent from.
 */
export const supportMessageSchema = z.object({
  kind: supportKindSchema,
  message: z.string().trim().min(1).max(SUPPORT_MESSAGE_MAX_LENGTH),
  version: z.string().max(40).optional(),
  screen: z.string().max(200).optional(),
});
export type SupportMessage = z.infer<typeof supportMessageSchema>;
