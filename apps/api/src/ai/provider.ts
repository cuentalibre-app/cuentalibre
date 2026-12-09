/*
 * What every provider adapter shares: the input it reads, its interface, and the
 * HTTP call. Errors never carry the document, which may hold personal data.
 */

/**
 * What the model reads: a PDF's text layer, a photo, a PDF without text (a scan), or a
 * message of our own, sent as it is.
 */
export type ModelInput =
  | { kind: "text"; text: string }
  | { kind: "message"; text: string }
  | { kind: "image"; mediaType: string; data: Uint8Array }
  | { kind: "pdf"; data: Uint8Array };

/** What a document was read from: every kind of input but our own messages. */
export type ReadingSource = Exclude<ModelInput["kind"], "message">;
/** A document's input, as `modelInput` prepares it. */
export type DocumentInput = Extract<ModelInput, { kind: ReadingSource }>;

/** Tokens a call took, as the provider reports them; null when it doesn't. */
export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface Completion {
  /** The model's JSON answer, unchecked. */
  answer: unknown;
  usage: TokenUsage | null;
}

export interface AiProvider {
  /** The model's name, as configured: part of the cache key of what it read. */
  model: string;
  /** Asks the model for a JSON answer that should match `schema`, which `name` names to the provider. */
  complete(
    input: ModelInput,
    request: { prompt: string; schema: Record<string, unknown>; name?: string },
  ): Promise<Completion>;
}

/** The provider failed or answered something that isn't the requested JSON. */
export class AiError extends Error {}

export interface AiConfig {
  model: string;
  apiKey?: string;
  baseUrl?: string;
  /** The HTTP client; tests pass a fake provider. */
  fetch?: typeof fetch;
}

/** How long a model may take to read one document. */
export const AI_TIMEOUT_MS = 90_000;

/** Posts JSON to the provider and returns its JSON answer, or throws `AiError` without the document in it. */
export async function postJson(
  fetcher: typeof fetch,
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AiError(`The AI provider couldn't be reached: ${error instanceof Error ? error.message : error}`);
  }
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 500);
    throw new AiError(`The AI provider answered ${response.status}: ${detail}`);
  }
  return response.json().catch(() => {
    throw new AiError("The AI provider's answer isn't JSON.");
  });
}

export const toBase64 = (data: Uint8Array) => Buffer.from(data).toString("base64");

/** A count of tokens from a provider's answer, or null when it isn't one. */
const tokens = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null);

/** The usage a provider reports under these names, or null when it reports none. */
export function usageOf(usage: unknown, input: string, output: string): TokenUsage | null {
  if (!usage || typeof usage !== "object") return null;
  const record = usage as Record<string, unknown>;
  const inputTokens = tokens(record[input]);
  const outputTokens = tokens(record[output]);
  return inputTokens === null || outputTokens === null ? null : { inputTokens, outputTokens };
}
