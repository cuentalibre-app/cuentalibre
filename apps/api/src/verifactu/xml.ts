import { verifactuPeriod, verifactuAmount as amount, verifactuDate as date } from "@cuentalibre/core";
import type { RecordData } from "./record";

export const namespace =
  "https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/tike/cont/ws/";
export const soap = "http://schemas.xmlsoap.org/soap/envelope/";
export const escapeXml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll("\r", "&#13;");
export const field = (name: string, value: string) => `<sf:${name}>${escapeXml(value)}</sf:${name}>`;
export const person = ({ name, taxId }: RecordData["issuer"]) => field("NombreRazon", name) + field("NIF", taxId);
const id = (taxId: string, number: string, issuedOn: string, suffix = "") =>
  field("IDEmisorFactura" + suffix, taxId) +
  field("NumSerieFactura" + suffix, number) +
  field("FechaExpedicionFactura" + suffix, date(issuedOn));

/** How every record ends: its place in the chain, the system that made it and its fingerprint. */
function trace(r: RecordData) {
  const { previous, system } = r;
  const chain = previous
    ? `<sf:RegistroAnterior>${id(previous.taxId, previous.number, previous.issuedOn)}${field("Huella", previous.hash)}</sf:RegistroAnterior>`
    : field("PrimerRegistro", "S");
  return `<sf:Encadenamiento>${chain}</sf:Encadenamiento>
 <sf:SistemaInformatico>${person(r.producer)}
 ${field("NombreSistemaInformatico", system.name)}${field("IdSistemaInformatico", system.id)}${field("Version", system.version)}
 ${field("NumeroInstalacion", r.installation)}
 <sf:TipoUsoPosibleSoloVerifactu>S</sf:TipoUsoPosibleSoloVerifactu>
 <sf:TipoUsoPosibleMultiOT>S</sf:TipoUsoPosibleMultiOT>
 ${field("IndicadorMultiplesOT", r.multiple ? "S" : "N")}</sf:SistemaInformatico>
 ${field("FechaHoraHusoGenRegistro", r.generatedAt)}
 <sf:TipoHuella>01</sf:TipoHuella>${field("Huella", r.hash)}`;
}

/** Voids an invoice the AEAT refused to register. SinRegistroPrevio is what protects the other
 * invoice with the same number: without it, this would void the one the AEAT does hold. */
function voiding(r: RecordData) {
  return `<lr:RegistroFactura><sf:RegistroAnulacion>
 <sf:IDVersion>1.0</sf:IDVersion>
 <sf:IDFactura>${id(r.issuer.taxId, r.number, r.issuedOn, "Anulada")}</sf:IDFactura>
 ${field("SinRegistroPrevio", "S")}
 ${trace(r)}
 </sf:RegistroAnulacion></lr:RegistroFactura>`;
}

function registration(r: RecordData) {
  if (r.voids) return voiding(r);
  const { recipient, rectified } = r;
  const recipientId = recipient.other
    ? `<sf:IDOtro>${field("CodigoPais", recipient.other.country)}${field("IDType", recipient.other.type)}${field("ID", recipient.taxId)}</sf:IDOtro>`
    : field("NIF", recipient.taxId);
  const details = r.breakdown
    .map(({ rate, base, vat }) => {
      const taxed = r.qualification === "S1" || r.qualification === "S2";
      return `<sf:DetalleDesglose>
 ${field("Impuesto", r.tax)}${field("ClaveRegimen", r.regimeKey)}
 ${field(r.qualification.startsWith("E") ? "OperacionExenta" : "CalificacionOperacion", r.qualification)}
 ${taxed ? field("TipoImpositivo", (rate * 100).toFixed(2)) : ""}
 ${field("BaseImponibleOimporteNoSujeto", amount(base))}
 ${taxed ? field("CuotaRepercutida", amount(vat)) : ""}
 </sf:DetalleDesglose>`;
    })
    .join("");
  return `<lr:RegistroFactura><sf:RegistroAlta>
 <sf:IDVersion>1.0</sf:IDVersion>
 <sf:IDFactura>${id(r.issuer.taxId, r.number, r.issuedOn)}</sf:IDFactura>
 ${field("NombreRazonEmisor", r.issuer.name)}
 ${r.correction ? field("Subsanacion", "S") + field("RechazoPrevio", r.correction) : ""}
 ${field("TipoFactura", r.invoiceType)}
 ${
   rectified
     ? `<sf:TipoRectificativa>${rectified.method}</sf:TipoRectificativa>
 <sf:FacturasRectificadas><sf:IDFacturaRectificada>${id(r.issuer.taxId, rectified.number, rectified.issuedOn)}</sf:IDFacturaRectificada></sf:FacturasRectificadas>
 ${rectified.method === "S" ? `<sf:ImporteRectificacion>${field("BaseRectificada", amount(rectified.base))}${field("CuotaRectificada", amount(rectified.vat))}</sf:ImporteRectificacion>` : ""}`
     : ""
 }
 ${r.operationOn ? field("FechaOperacion", date(r.operationOn)) : ""}
 ${field("DescripcionOperacion", r.description)}
 ${r.macrodata ? field("Macrodato", "S") : ""}
 <sf:Destinatarios><sf:IDDestinatario>${field("NombreRazon", recipient.name)}${recipientId}</sf:IDDestinatario></sf:Destinatarios>
 <sf:Desglose>${details}</sf:Desglose>
 ${field("CuotaTotal", amount(r.totalTax))}${field("ImporteTotal", amount(r.total))}
 ${trace(r)}
 </sf:RegistroAlta></lr:RegistroFactura>`;
}

export function submission(records: RecordData[], incident = false, end?: string) {
  const first = records[0];
  if (
    !first ||
    records.length > 1000 ||
    records.some(
      (r) =>
        r.issuer.taxId !== first.issuer.taxId ||
        r.environment !== first.environment ||
        r.deployment !== first.deployment,
    )
  )
    throw new Error("Invalid VERI*FACTU batch");
  return `<?xml version="1.0" encoding="UTF-8"?>
 <soap:Envelope xmlns:soap="${soap}"><soap:Body>
 <lr:RegFactuSistemaFacturacion xmlns:lr="${namespace}SuministroLR.xsd" xmlns:sf="${namespace}SuministroInformacion.xsd">
 <lr:Cabecera><sf:ObligadoEmision>${person(first.issuer)}</sf:ObligadoEmision>
 ${incident || end ? `<sf:RemisionVoluntaria>${end ? field("FechaFinVeriFactu", end) : ""}${incident ? field("Incidencia", "S") : ""}</sf:RemisionVoluntaria>` : ""}</lr:Cabecera>
 ${records.map(registration).join("")}
 </lr:RegFactuSistemaFacturacion>
 </soap:Body></soap:Envelope>`;
}

export function queryRecord(record: RecordData) {
  const { year, month } = verifactuPeriod(record);
  return `<soap:Envelope xmlns:soap="${soap}"><soap:Body>
 <q:ConsultaFactuSistemaFacturacion xmlns:q="${namespace}ConsultaLR.xsd" xmlns:sf="${namespace}SuministroInformacion.xsd">
 <q:Cabecera><sf:IDVersion>1.0</sf:IDVersion><sf:ObligadoEmision>${person(record.issuer)}</sf:ObligadoEmision></q:Cabecera>
 <q:FiltroConsulta><q:PeriodoImputacion>${field("Ejercicio", year)}${field("Periodo", month)}</q:PeriodoImputacion>
 <q:NumSerieFactura>${escapeXml(record.number)}</q:NumSerieFactura>
 <q:FechaExpedicionFactura>${field("FechaExpedicionFactura", date(record.issuedOn))}</q:FechaExpedicionFactura></q:FiltroConsulta>
 <q:DatosAdicionalesRespuesta><q:MostrarSistemaInformatico>S</q:MostrarSistemaInformatico></q:DatosAdicionalesRespuesta>
 </q:ConsultaFactuSistemaFacturacion></soap:Body></soap:Envelope>`;
}
