import { beforeEach, describe, expect, it } from "vitest";
import { createAiProvider } from "./ai";
import { createApp } from "./app";
import { createAuth } from "./auth";
import { accountMailer, createOrganization, db, env, mailer, signUp, storage, type Client } from "./test/harness";

/** A fake model: records what it was sent and replies with `answer`. */
const model = {
  requests: [] as { messages: { content: string }[] }[],
  answer: {} as unknown,
  fetch: (async (_input: string | URL | Request, init?: RequestInit) => {
    model.requests.push(JSON.parse(String(init?.body)) as { messages: { content: string }[] });
    return Response.json({ choices: [{ message: { content: JSON.stringify(model.answer) } }] });
  }) as typeof fetch,
};

const app = (ai = true) =>
  createApp({
    db,
    auth: createAuth(db, env, accountMailer),
    env: { ...env, AI_SCAN_MONTHLY_DOCUMENTS: 1 },
    storage,
    mailer,
    ai: ai ? createAiProvider({ AI_MODEL: "qwen3", AI_BASE_URL: "http://ollama.test:11434/v1" }, model.fetch) : null,
  });
const withAi = app();

async function member(target = withAi) {
  const user = await signUp("Ana", target);
  await createOrganization(user, "Ana SL");
  return user;
}

const FILE = {
  fileName: "ventas.xlsx",
  sheets: [
    {
      name: "Ventas",
      rows: [
        { row: 2, cells: ["Num", "", "Base"] },
        { row: 3, cells: ["X-0", "", "100"] },
      ],
    },
    { name: "Resumen", rows: [] },
  ],
};
const ANSWER = {
  sheets: [
    {
      sheet: 0,
      kind: "sales",
      headerRow: 2,
      columns: [
        { target: "Número", source: 0 },
        { target: "Número", source: 2 },
        { target: "Concepto - Total base imponible", source: 2 },
        { target: "Importe", source: 2 },
        { target: "Estado", source: 3 },
      ],
      rowKinds: null,
    },
  ],
};

const tell = (user: Client, body: unknown = FILE) => user.request("/v1/imports/structure", { method: "POST", body });

beforeEach(() => {
  model.requests.length = 0;
  model.answer = ANSWER;
});

describe("POST /v1/imports/structure", () => {
  it("keeps only the columns the sheet and its kind have, and answers every sheet", async () => {
    const response = await tell(await member());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      sheets: [
        {
          sheet: 0,
          kind: "sales",
          headerRow: 2,
          columns: { Número: 0, "Concepto - Total base imponible": 2 },
          rowKinds: null,
        },
        { sheet: 1, kind: "other", headerRow: null, columns: {}, rowKinds: null },
      ],
    });
    expect(model.requests[0]!.messages[1]!.content).toBe(
      "File «ventas.xlsx»\n\nSheet 0, «Ventas»:\nrow 2 — 0: Num | 2: Base\nrow 3 — 0: X-0 | 2: 100\n\nSheet 1, «Resumen»:\n(empty)",
    );
  });

  it("counts one reading per file, and none for the same one or a failed call", async () => {
    const ana = await member();
    model.answer = { sheets: [{ sheet: 0, kind: "nonsense" }] };
    expect((await tell(ana)).status).toBe(502);
    model.answer = ANSWER;
    expect((await tell(ana)).status).toBe(200);
    expect((await tell(ana)).status).toBe(200);
    expect(model.requests).toHaveLength(2);
    expect((await tell(ana, { ...FILE, fileName: "otro.xlsx" })).status).toBe(429);
  });

  it("refuses whole files and servers without AI", async () => {
    const rows = Array.from({ length: 25 }, (_, row) => ({ row, cells: ["1"] }));
    expect((await tell(await member(), { fileName: "", sheets: [{ name: "", rows }] })).status).toBe(400);
    expect((await tell(await member(app(false)))).status).toBe(503);
  });
});
