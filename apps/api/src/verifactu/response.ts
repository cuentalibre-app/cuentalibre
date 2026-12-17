import { verifactuDate } from "@cuentalibre/core";
import { SaxesParser } from "saxes";
import type { RecordData } from "./record";
import { namespace, soap } from "./xml";

const reply = namespace + "RespuestaSuministro.xsd";
const info = namespace + "SuministroInformacion.xsd";

interface Element {
  name: string;
  uri: string;
  text: string;
  children: Element[];
}

function invalid(): never {
  throw new Error("Unrecognized VERI*FACTU response");
}

function parse(xml: string) {
  const root: Element = { name: "", uri: "", text: "", children: [] };
  const stack = [root];
  const parser = new SaxesParser({ xmlns: true });
  const append = (text: string) => {
    stack.at(-1)!.text += text;
  };
  parser.on("doctype", invalid);
  parser.on("error", invalid);
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("opentag", (tag) => {
    if (stack.length > 24) invalid();
    const node: Element = { name: tag.local, uri: tag.uri, text: "", children: [] };
    stack.at(-1)!.children.push(node);
    stack.push(node);
  });
  parser.on("closetag", () => {
    stack.pop();
  });
  parser.write(xml).close();
  return root;
}

function child(parent: Element, name: string, uri = reply) {
  const matches = parent.children.filter((c) => c.uri === uri && c.name === name);
  if (matches.length > 1) invalid();
  return matches[0];
}
function required(parent: Element, name: string, uri = reply) {
  return child(parent, name, uri) ?? invalid();
}
function value(parent: Element, name: string, uri = reply) {
  return required(parent, name, uri).text.trim() || invalid();
}

export interface LineResult {
  status: "Correcto" | "AceptadoConErrores" | "Incorrecto";
  code?: string;
  description?: string;
  duplicate?: { requestId: string; status: string; code?: string; description?: string };
}

function lineResult(line: Element): LineResult {
  const status = value(line, "EstadoRegistro");
  if (status !== "Correcto" && status !== "AceptadoConErrores" && status !== "Incorrecto") invalid();
  const code = child(line, "CodigoErrorRegistro")?.text.trim();
  const duplicate = child(line, "RegistroDuplicado");
  return {
    status,
    code,
    description: child(line, "DescripcionErrorRegistro")?.text.trim(),
    ...(duplicate && {
      duplicate: {
        requestId: value(duplicate, "IdPeticionRegistroDuplicado", info),
        status: value(duplicate, "EstadoRegistroDuplicado", info),
        code: child(duplicate, "CodigoErrorRegistro", info)?.text.trim(),
        description: child(duplicate, "DescripcionErrorRegistro", info)?.text.trim(),
      },
    }),
  };
}

/** Fail the entire exchange if a line is missing, repeated or belongs to another submission. */
export function parseResponse(xml: string, records: RecordData[]) {
  const body = required(required(parse(xml), "Envelope", soap), "Body", soap);
  if (body.children.length !== 1) invalid();
  const fault = child(body, "Fault", soap);
  if (fault) return { kind: "fault", fault: value(fault, "faultstring", "").slice(0, 2000) } as const;
  const response = required(body, "RespuestaRegFactuSistemaFacturacion");
  const sender = required(required(response, "Cabecera"), "ObligadoEmision", info);
  if (value(sender, "NIF", info) !== records[0]?.issuer.taxId) invalid();
  if (!["Correcto", "ParcialmenteCorrecto", "Incorrecto"].includes(value(response, "EstadoEnvio"))) invalid();
  const wait = value(response, "TiempoEsperaEnvio");
  if (!/^\d{1,6}$/.test(wait)) invalid();
  const key = (taxId: string, number: string, date: string) => JSON.stringify([taxId, number, date]);
  const lines = new Map<string, LineResult>();
  for (const line of response.children.filter((c) => c.uri === reply && c.name === "RespuestaLinea")) {
    const id = required(line, "IDFactura");
    const k = key(
      value(id, "IDEmisorFactura", info),
      value(id, "NumSerieFactura", info),
      value(id, "FechaExpedicionFactura", info),
    );
    if (lines.has(k) || value(required(line, "Operacion"), "TipoOperacion", info) !== "Alta") invalid();
    lines.set(k, lineResult(line));
  }
  if (lines.size !== records.length) invalid();
  const results = records.map((r) => {
    const k = key(r.issuer.taxId, r.number, verifactuDate(r.issuedOn));
    const result = lines.get(k) ?? invalid();
    lines.delete(k);
    return result;
  });
  return { kind: "reply", seconds: Number(wait), csv: child(response, "CSV")?.text.trim() ?? null, results } as const;
}
