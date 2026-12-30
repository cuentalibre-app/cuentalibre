import { verifactuDate, verifactuPeriod } from "@cuentalibre/core";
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
  start: number;
  end: number;
}

function invalid(): never {
  throw new Error("Unrecognized VERI*FACTU response");
}

function parse(xml: string) {
  const root: Element = { name: "", uri: "", text: "", children: [], start: 0, end: 0 };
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
    const node: Element = { name: tag.local, uri: tag.uri, text: "", children: [], start: 0, end: 0 };
    node.start = xml.lastIndexOf("<", parser.position - 1);
    stack.at(-1)!.children.push(node);
    stack.push(node);
  });
  parser.on("closetag", () => {
    stack.pop()!.end = parser.position;
  });
  parser.write(xml).close();
  return root;
}

function child(parent: Element, name: string, uri = reply) {
  const matches = parent.children.filter((c) => c.uri === uri && c.name === name);
  if (matches.length > 1) invalid();
  return matches[0];
}
export function required(parent: Element, name: string, uri = reply) {
  return child(parent, name, uri) ?? invalid();
}
export function value(parent: Element, name: string, uri = reply) {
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

export function soapBody(xml: string) {
  const body = required(required(parse(xml), "Envelope", soap), "Body", soap);
  if (body.children.length !== 1) invalid();
  return body;
}

/** Keep the original batch on the server. An invoice download includes the shared
 * header and its own line only, regardless of the order the AEAT used. */
export function invoiceResponse(xml: string, record: RecordData) {
  const response = child(soapBody(xml), "RespuestaRegFactuSistemaFacturacion");
  if (!response) return xml;
  let output = "",
    offset = 0;
  for (const line of response.children) {
    if (line.uri !== reply || line.name !== "RespuestaLinea") continue;
    const id = required(line, "IDFactura");
    if (
      value(id, "IDEmisorFactura", info) === record.issuer.taxId &&
      value(id, "NumSerieFactura", info) === record.number &&
      value(id, "FechaExpedicionFactura", info) === verifactuDate(record.issuedOn)
    )
      continue;
    output += xml.slice(offset, line.start);
    offset = line.end;
  }
  return output + xml.slice(offset);
}

/** Fail the entire exchange if a line is missing, repeated or belongs to another submission. */
export function parseResponse(xml: string, records: RecordData[], query = false) {
  const body = soapBody(xml);
  const fault = child(body, "Fault", soap);
  if (fault) return { kind: "fault", fault: value(fault, "faultstring", "").slice(0, 2000) } as const;
  if (query) return consultation(body, records[0]!);
  const response = required(body, "RespuestaRegFactuSistemaFacturacion");
  const sender = required(required(response, "Cabecera"), "ObligadoEmision", info);
  if (value(sender, "NIF", info) !== records[0]?.issuer.taxId) invalid();
  if (!["Correcto", "ParcialmenteCorrecto", "Incorrecto"].includes(value(response, "EstadoEnvio"))) invalid();
  const wait = value(response, "TiempoEsperaEnvio");
  if (!/^\d{1,6}$/.test(wait)) invalid();
  const key = (taxId: string, number: string, date: string) => JSON.stringify([taxId, number, date]);
  const lines = new Map<string, LineResult & { operation: string }>();
  for (const line of response.children.filter((c) => c.uri === reply && c.name === "RespuestaLinea")) {
    const id = required(line, "IDFactura");
    const k = key(
      value(id, "IDEmisorFactura", info),
      value(id, "NumSerieFactura", info),
      value(id, "FechaExpedicionFactura", info),
    );
    if (lines.has(k)) invalid();
    lines.set(k, { ...lineResult(line), operation: value(required(line, "Operacion"), "TipoOperacion", info) });
  }
  if (lines.size !== records.length) invalid();
  const results = records.map((r) => {
    const k = key(r.issuer.taxId, r.number, verifactuDate(r.issuedOn));
    const { operation, ...result } = lines.get(k) ?? invalid();
    if (operation !== (r.voids ? "Anulacion" : "Alta")) invalid();
    lines.delete(k);
    return result;
  });
  return { kind: "reply", seconds: Number(wait), csv: child(response, "CSV")?.text.trim() ?? null, results } as const;
}

/** Requesting one exact invoice avoids inferring absence from a partial page. */
function consultation(body: Element, record: RecordData) {
  const uri = namespace + "RespuestaConsultaLR.xsd";
  const response = required(body, "RespuestaConsultaFactuSistemaFacturacion", uri);
  const issuer = required(required(response, "Cabecera", uri), "ObligadoEmision", info);
  const period = required(response, "PeriodoImputacion", uri);
  const { year, month } = verifactuPeriod(record);
  if (
    value(issuer, "NIF", info) !== record.issuer.taxId ||
    value(period, "Ejercicio", uri) !== year ||
    value(period, "Periodo", uri) !== month ||
    value(response, "IndicadorPaginacion", uri) !== "N" ||
    child(response, "ClavePaginacion", uri)
  )
    invalid();
  const line = child(response, "RegistroRespuestaConsultaFactuSistemaFacturacion", uri);
  const outcome = value(response, "ResultadoConsulta", uri);
  if (!line && outcome === "SinDatos") return { kind: "absent" } as const;
  if (!line || outcome !== "ConDatos") invalid();
  const id = required(line, "IDFactura", uri);
  const data = required(line, "DatosRegistroFacturacion", uri);
  const system = child(data, "SistemaInformatico", uri);
  if (
    value(id, "IDEmisorFactura", info) !== record.issuer.taxId ||
    value(id, "NumSerieFactura", info) !== record.number ||
    value(id, "FechaExpedicionFactura", info) !== verifactuDate(record.issuedOn)
  )
    invalid();
  // Another program, or another installation, already registered this number and date
  if (
    !system ||
    child(system, "NumeroInstalacion", info)?.text.trim() !== record.installation ||
    child(system, "IdSistemaInformatico", info)?.text.trim() !== record.system.id ||
    child(system, "NIF", info)?.text.trim() !== record.producer.taxId
  )
    return { kind: "foreign" } as const;
  const hash = value(data, "Huella", uri);
  const state = required(line, "EstadoRegistro", uri);
  const status = value(state, "EstadoRegistro", uri);
  if (status !== "Correcto" && status !== "AceptadoConErrores") invalid();
  const result: LineResult = {
    status,
    code: child(state, "CodigoErrorRegistro", uri)?.text.trim(),
    description: child(state, "DescripcionErrorRegistro", uri)?.text.trim(),
  };
  return { kind: "found", hash, result } as const;
}
