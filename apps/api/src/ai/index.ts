import type { Env } from "../env";
import { anthropicProvider } from "./anthropic";
import { anthropicChat, openAiChat, type ChatProvider } from "./chat";
import { openAiProvider } from "./openai";
import type { AiConfig, AiProvider } from "./provider";

export type { ChatEvent, ChatProvider, ChatUsage } from "./chat";
export { AiError, type AiProvider, type ModelInput, type TokenUsage } from "./provider";

/*
 * One AI model reads documents and answers the help chat. The provider sits behind this
 * small adapter, configured with `AI_MODEL`, `AI_API_KEY` and `AI_BASE_URL`, so self-hosters
 * bring their own key or a local model. Keys stay on the server.
 */

export type AiProtocol = "openai" | "anthropic";

/**
 * Which API the provider speaks. A base URL on api.anthropic.com speaks Anthropic's,
 * any other speaks OpenAI's (Ollama, OpenRouter, LM Studio…). Without one, an
 * Anthropic key (`sk-ant-`) goes to Anthropic and any other to OpenAI. Never by
 * the model's name: OpenRouter serves `anthropic/claude-…` over OpenAI's protocol.
 */
export function aiProtocol({ apiKey, baseUrl }: Pick<AiConfig, "apiKey" | "baseUrl">): AiProtocol {
  if (baseUrl) return new URL(baseUrl).hostname === "api.anthropic.com" ? "anthropic" : "openai";
  return apiKey?.startsWith("sk-ant-") ? "anthropic" : "openai";
}

type AiEnv = Pick<Env, "AI_MODEL" | "AI_API_KEY" | "AI_BASE_URL">;

/** The model's settings, or null when `AI_MODEL` is unset and AI is off. */
function aiConfig(env: AiEnv, fetcher?: typeof fetch): AiConfig | null {
  if (!env.AI_MODEL) return null;
  return { model: env.AI_MODEL, apiKey: env.AI_API_KEY, baseUrl: env.AI_BASE_URL, fetch: fetcher };
}

/** The provider that reads documents, or null when AI is off. */
export function createAiProvider(env: AiEnv, fetcher?: typeof fetch): AiProvider | null {
  const config = aiConfig(env, fetcher);
  if (!config) return null;
  return aiProtocol(config) === "anthropic" ? anthropicProvider(config) : openAiProvider(config);
}

/** The help chat's provider, or null when AI is off and the chat is hidden. */
export function createChatProvider(env: AiEnv, fetcher?: typeof fetch): ChatProvider | null {
  const config = aiConfig(env, fetcher);
  if (!config) return null;
  return aiProtocol(config) === "anthropic" ? anthropicChat(config) : openAiChat(config);
}
