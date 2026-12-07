import { beforeEach, describe, expect, it } from "vitest";
import { createAiProvider } from "./ai";
import { columnsMessage } from "./ai/columns";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { accountMailer, createOrganization, db, env, mailer, signUp, storage, type Client } from "./test/harness";

/** A fake model: records what it was sent and replies with `reply`. */
const provider = {
  requests: [] as Record<string, unknown>[],
  reply: (): Response => new Response(null, { status: 500 }),
  fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
    provider.requests.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
    return provider.reply();
  }) as typeof fetch,
};

const openAiReply = (answer: unknown) => () =>
  Response.json({
    choices: [{ message: { content: JSON.stringify(answer) } }],
    usage: { prompt_tokens: 900, completion_tokens: 100 },
  });

const app = (ai = true) =>
  createApp({
    db,
    auth: createAuth(db, env, accountMailer),
    env: { ...env, AI_SCAN_MONTHLY_DOCUMENTS: 1 },
    storage,
    mailer,
    ai: ai ? createAiProvider({ AI_MODEL: "qwen3", AI_BASE_URL: "http://ollama.test:11434/v1" }, provider.fetch) : null,
  });

const withAi = app();

async function member(target = withAi) {
  const user = await signUp("Ana", target);
  await createOrganization(user, "Ana SL");
  return user;
}

const FILE = {
  kind: "sales",
  header: ["Num", "Fecha", "Cliente", "Subtotal", "IVA", "Total"],
  rows: [["F-1", "15/01/2026", "Acme S.L.", "1.000,00", "210,00", "1.210,00"]],
};

const map = (user: Client, body: unknown = FILE) => user.request("/v1/imports/columns", { method: "POST", body });

beforeEach(() => {
  provider.requests.length = 0;
});

describe("columnsMessage", () => {
  it("shows each column with its samples", () => {
    expect(
      columnsMessage({
        header: ["Num", "Notas"],
        rows: [
          ["F-1", ""],
          ["F-2", ""],
        ],
      }),
    ).toBe("The file's columns (position: «header» — sample values):\n0: «Num» — «F-1» | «F-2»\n1: «Notas» — (empty)");
  });
});

describe("POST /v1/imports/columns", () => {
  it("answers the model's map, without columns past the file's end or repeated", async () => {
    const ana = await member();
    provider.reply = openAiReply({
      kind: "sales",
      columns: [
        { target: "Número", source: 0 },
        { target: "Fecha factura", source: 1 },
        { target: "Cliente - Nombre o Razón Social", source: 2 },
        { target: "Concepto - Total base imponible", source: 3 },
        { target: "Concepto - Cuota IVA", source: 4 },
        { target: "Concepto - Cuota IVA", source: 5 },
        { target: "Notas privadas", source: 9 },
      ],
    });
    const response = await map(ana);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      kind: "sales",
      columns: {
        Número: 0,
        "Fecha factura": 1,
        "Cliente - Nombre o Razón Social": 2,
        "Concepto - Total base imponible": 3,
        "Concepto - Cuota IVA": 4,
      },
    });
    const [request] = provider.requests as { messages: { content: string }[] }[];
    expect(request!.messages[1]!.content).toContain("3: «Subtotal» — «1.000,00»");
  });

  it("reuses the answer for the same file and counts one reading a call", async () => {
    const ana = await member();
    provider.reply = openAiReply({ kind: "sales", columns: [{ target: "Número", source: 0 }] });
    expect((await map(ana)).status).toBe(200);
    expect((await map(ana)).status).toBe(200);
    expect(provider.requests).toHaveLength(1);
    const other = await map(ana, { ...FILE, header: ["Número", ...FILE.header.slice(1)] });
    expect(other.status).toBe(429);
  });

  it("refuses an answer that isn't a map, and doesn't count it", async () => {
    const ana = await member();
    provider.reply = openAiReply({ kind: "sales", columns: [{ target: "Columna inventada", source: 0 }] });
    expect((await map(ana)).status).toBe(502);
    provider.reply = openAiReply({ kind: "purchases", columns: [] });
    expect((await map(ana)).status).toBe(502);
    provider.reply = openAiReply({ kind: "sales", columns: [] });
    expect((await map(ana)).status).toBe(200);
  });

  it("tells the template without a kind, keeping only its columns", async () => {
    const ana = await member();
    provider.reply = openAiReply({
      kind: "expenses",
      columns: [
        { target: "Fecha", source: 1 },
        { target: "Importe", source: 5 },
        { target: "Número", source: 0 },
      ],
    });
    const { kind: _, ...file } = FILE;
    const response = await map(ana, { ...file, fileName: "gastos-2026.csv" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ kind: "expenses", columns: { Fecha: 1, Importe: 5 } });
    const [request] = provider.requests as { messages: { content: string }[] }[];
    expect(request!.messages[0]!.content).toContain('Template "purchases"');
    expect(request!.messages[1]!.content).toContain("The file's name: «gastos-2026.csv»");
  });

  it("refuses whole files and servers without AI", async () => {
    const ana = await member();
    const rows = Array.from({ length: 6 }, () => FILE.rows[0]!);
    expect((await map(ana, { ...FILE, rows })).status).toBe(400);
    const bea = await member(app(false));
    expect((await map(bea)).status).toBe(503);
  });
});
