import { createHash } from "node:crypto";
import type { ColumnMapping, ColumnMappingRequest } from "@cuentalibre/contracts";
import { IMPORT_COLUMNS, type ImportKind } from "@cuentalibre/core";
import { z } from "zod";
import type { Db } from "../db/client";
import { ApiError } from "../errors";
import { AiError, type AiProvider } from "./provider";
import { cachedReading, recordReading, releaseReading, reserveReading, type AiLimits } from "./readings";

/*
 * Mapping the columns of a spreadsheet exported by another app to an import template.
 * The model sees the header and a few rows, never the whole file, and only says which
 * of the file's columns holds each of ours: the cells are read by the import, in code,
 * after the user confirms the map. One call per file, whatever its length.
 */

const KIND_NAMES: Record<ImportKind, string> = {
  sales: "issued invoices (facturas emitidas: sales, income, ventas, ingresos, to clients)",
  purchases: "received invoices (facturas recibidas: purchases, compras, from suppliers, with a VAT breakdown)",
  expenses: "expenses without a full invoice (gastos: tickets, bank fees, receipts, one amount with taxes included)",
};

const KINDS = Object.keys(KIND_NAMES) as [ImportKind, ...ImportKind[]];

const templates = (kinds: ImportKind[]) =>
  kinds
    .map(
      (kind) => `Template "${kind}", for ${KIND_NAMES[kind]}:\n${IMPORT_COLUMNS[kind].map((c) => `- ${c}`).join("\n")}`,
    )
    .join("\n\n");

/** What the model is told: to map the file to `kind`'s template or, without one, to pick the template first. */
const prompt = (
  kind?: ImportKind,
) => `You map the columns of a spreadsheet exported by another invoicing or accounting app to the columns of an import template for a Spanish self-employed worker's bookkeeping.
${
  kind
    ? `The file holds ${KIND_NAMES[kind]}: answer "${kind}" as kind.`
    : `First tell which template the file is for, as kind: judge by its name, its headers (cliente or proveedor, venta or compra, ingreso or gasto) and its values. Invoices with a client are "sales"; invoices from a supplier, with base and VAT, are "purchases"; tickets or fees with only an amount are "expenses".`
}
You get each of the file's columns by position, with its header and a few sample values. For each column of the kind's template one of the file's columns holds, answer the template column as target and the file's column position as source. Only use columns of that template. Leave out the template columns the file lacks: a missing column is better than a wrong one. Judge by the header and the values together.
- Amounts before taxes (base imponible, subtotal, neto) go to "Concepto - Total base imponible"; a price per unit, only when the file has quantities, to "Concepto - Base imponible unitaria". A total with VAT included has no column in the invoice templates: leave it out; in "expenses" it is "Importe".
- VAT (IVA) amounts go to "Concepto - Cuota IVA", VAT rates to "Concepto - % IVA"; the same for the equivalence surcharge (RE, recargo de equivalencia) and the IRPF withholding (retención).
- A file with one row per invoice and no item lines still maps its subtotal, taxes and description to the "Concepto" columns.
- An invoice number with its series inside it ("F2026-001") goes to "Número" alone.
- The other party's tax ID (NIF, CIF, VAT number), name and address go to the "Cliente" columns in "sales", the "Proveedor" columns in "purchases", and "NIF" and the "Proveedor" columns in "expenses".
- "Estado" is a paid or pending status; payment columns only hold the date, amount or method of a payment actually made.
- An accounting account or category of income or expense goes to "Tipo ingreso" or "Tipo de gasto" only when it is a Spanish chart of accounts code (such as 705 or 629) or its name.

${templates(kind ? [kind] : KINDS)}`;

const answerSchema = (kind?: ImportKind) => {
  const columns = [...new Set((kind ? [kind] : KINDS).flatMap((k) => IMPORT_COLUMNS[k]))];
  return z.object({
    kind: (kind ? z.enum([kind]) : z.enum(KINDS)).describe("The template the file is for"),
    columns: z.array(
      z.object({
        target: z.enum(columns as [string, ...string[]]).describe("A column of that template"),
        source: z.int().min(0).describe("The position of the file's column that holds it, from 0"),
      }),
    ),
  });
};

const jsonSchemaOf = (schema: z.ZodType) => {
  const { $schema: _, ...json } = z.toJSONSchema(schema);
  return json as Record<string, unknown>;
};

const sha256 = (data: string) => createHash("sha256").update(data).digest("hex");

/** What the model reads: the file's name, if known, and each column with its header and sample values. */
export function columnsMessage({ fileName, header, rows }: Omit<ColumnMappingRequest, "kind">): string {
  const columns = header.map((name, i) => {
    const samples = rows.map((row) => (row[i] ?? "").trim()).filter(Boolean);
    return `${i}: «${name.trim()}» — ${samples.length ? samples.map((s) => `«${s}»`).join(" | ") : "(empty)"}`;
  });
  const name = fileName?.trim() ? `The file's name: «${fileName.trim()}»\n` : "";
  return `${name}The file's columns (position: «header» — sample values):\n${columns.join("\n")}`;
}

/**
 * The template the file is for (the one asked for, or the model's guess) and the template
 * column each of the file's columns holds, as the model sees it: a column past the file's
 * end, or not in that template, is dropped, and so is a second answer for the same column.
 */
export async function mapColumns(
  db: Db,
  ai: { provider: AiProvider; limits: AiLimits },
  organizationId: string,
  request: ColumnMappingRequest,
): Promise<ColumnMapping> {
  const { kind, fileName, header, rows } = request;
  const schema = answerSchema(kind);
  const jsonSchema = jsonSchemaOf(schema);
  const system = prompt(kind);
  const message = columnsMessage({ fileName, header, rows });
  const key = {
    organizationId,
    fileHash: sha256(`${kind ?? "any"}\n${message}`),
    model: ai.provider.model,
    promptVersion: sha256(`columns\n${system}${JSON.stringify(jsonSchema)}`).slice(0, 16),
  };

  let answer: z.infer<typeof schema>;
  const cached = await cachedReading(db, key);
  const cachedAnswer = cached && schema.safeParse(cached.answer);
  if (cachedAnswer?.success) answer = cachedAnswer.data;
  else {
    const readingId = await reserveReading(db, key, ai.limits);
    try {
      const completion = await ai.provider
        .complete({ kind: "message", text: message }, { prompt: system, schema: jsonSchema, name: "columns" })
        .catch((error: unknown) => {
          if (!(error instanceof AiError)) throw error;
          console.error(`Mapping columns failed: ${error.message}`);
          throw new ApiError(502, "ai_failed", "The AI provider couldn't map the columns. Try again later.");
        });
      const parsed = schema.safeParse(completion.answer);
      if (!parsed.success)
        throw new ApiError(
          502,
          "ai_failed",
          "The AI model's answer couldn't be read. Try again, or use another model.",
        );
      answer = parsed.data;
      await recordReading(db, organizationId, readingId, {
        answer,
        source: "text",
        usage: completion.usage,
        limits: ai.limits,
      });
    } catch (error) {
      await releaseReading(db, organizationId, readingId);
      throw error;
    }
  }

  const template = new Set(IMPORT_COLUMNS[answer.kind]);
  const columns: Record<string, number> = {};
  for (const { target, source } of answer.columns)
    if (template.has(target) && source < header.length && columns[target] === undefined) columns[target] = source;
  return { kind: answer.kind, columns };
}
