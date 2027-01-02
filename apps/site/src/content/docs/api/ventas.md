---
title: "Ventas"
description: "Facturas, borradores, presupuestos y albaranes: crearlos, emitirlos, editarlos y rectificarlos."
section: api
order: 4
---

Las facturas, los borradores, los presupuestos y los albaranes son **documentos de venta**, y se distinguen por `kind`: `invoice`, `draft`, `quote` o `deliveryNote`.

Los borradores, los presupuestos y los albaranes se crean y se cambian libremente. Las facturas solo nacen al **emitirlas**: el servidor les da el siguiente número de su serie y guarda los datos del cliente y los totales. Que después se puedan editar o borrar depende del trimestre: lo explica [Editar una factura emitida](#editar-una-factura-emitida).

## Rutas

| Ruta                                  | Qué hace                                                                                                   |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /v1/sales-documents?from=&to=`   | Lista los documentos, opcionalmente entre dos fechas de emisión (incluidas). Responde `{ "data": [...] }`. |
| `GET /v1/sales-documents/{id}`        | Un documento.                                                                                              |
| `POST /v1/sales-documents`            | Crea un borrador, presupuesto o albarán.                                                                   |
| `PATCH /v1/sales-documents/{id}`      | Cambia algunos campos.                                                                                     |
| `DELETE /v1/sales-documents/{id}`     | Lo borra. Una factura emitida, solo [si se puede editar](#editar-una-factura-emitida).                     |
| `POST /v1/invoices`                   | Emite una factura nueva.                                                                                   |
| `POST /v1/sales-documents/{id}/issue` | Emite un borrador tal como está.                                                                           |

## Campos

| Campo                            | Tipo                                                        |                                                                                                                                                      |
| -------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`                           | `invoice` \| `draft` \| `quote` \| `deliveryNote`           | Obligatorio.                                                                                                                                         |
| `number`                         | texto \| null                                               | Lo pone el servidor. Envía `null` al crear.                                                                                                          |
| `series`                         | `normal` \| `rectifying`                                    | Obligatorio. `rectifying` para facturas rectificativas.                                                                                              |
| `seriesId`                       | id                                                          | Serie personalizada ([ajustes de facturas](/docs/api/ajustes#series-de-facturas)), del mismo tipo que `series`. Sin ella, la serie por defecto de `series`. |
| `clientType` | texto opcional | Tipo del cliente en esta operación. Al emitir sin este campo se toma el de la ficha. Usa `unspecified` para dejarlo sin especificar. Las importaciones con número no lo heredan. Se conserva al editar la ficha y no puede modificarse por separado tras emitir. |
| `clientId`                       | id \| `""`                                                  | El cliente. Vacío solo en borradores y presupuestos.                                                                                                 |
| `issuedOn`                       | fecha                                                       | Obligatorio. Fecha de emisión; decide el trimestre.                                                                                                  |
| `dueOn`                          | fecha \| null                                               | Obligatorio. Vencimiento; en presupuestos, la validez.                                                                                               |
| `operationOn`                    | fecha \| null                                               | Obligatorio. Fecha de la operación, si no es la de emisión.                                                                                          |
| `incomeType`                     | [cuenta de ingresos](/docs/api/valores#cuentas-de-ingresos) | Obligatorio. Normalmente `705` (servicios) o `700` (mercaderías).                                                                                    |
| `withholding`                    | [retención](/docs/api/valores#retenciones-de-irpf)          | Obligatorio. `none` si no lleva.                                                                                                                     |
| `operationType`                  | [tipo de operación](/docs/api/valores#tipos-de-operación)   | Obligatorio.                                                                                                                                         |
| `cashBasis`                      | booleano                                                    | Obligatorio. Criterio de caja.                                                                                                                       |
| `rental`                         | booleano                                                    | Obligatorio. Arrendamiento de inmueble (modelos 115/180).                                                                                            |
| `rentalLocation`, `cadastralRef` |                                                             | Situación y referencia catastral del inmueble arrendado. `rentalLocation`: `spain`, `basqueCountry`, `navarre`, `noCadastralRef` o `abroad`.         |
| `rectifiesId`                    | id                                                          | En una rectificativa, la factura que corrige.                                                                                                        |
| `deliveryNoteId`                 | id                                                          | El albarán que factura, para no descontar dos veces el stock.                                                                                        |
| `deliveryNoteUnits` | lista de `{ productId, quantity }` | Las unidades del albarán que factura, cuando las líneas de la factura no llevan sus productos. |
| `lines`                          | lista de [líneas](/docs/api/ventas#líneas)                  | Obligatorio.                                                                                                                                         |
| `supplies`                       | céntimos                                                    | Suplidos: gastos pagados en nombre del cliente, fuera de la base imponible.                                                                          |
| `payments`                       | lista de [pagos](/docs/api/ventas#pagos)                    | Cobros, del más antiguo al más reciente. Solo las facturas tienen cobros.                                                                            |
| `status`                         | texto                                                       | Obligatorio. Facturas y borradores: `pending` o `paid`; una factura anulada, `voided` (solo lectura). Presupuestos y albaranes: `created`, `sent`, `accepted`, `rejected` o `invoiced`.            |
| `publicNotes`                    | texto                                                       | Obligatorio (puede ir vacío). Se imprime en el documento.                                                                                            |
| `noteBlocks` | lista opcional | Copias de notas en orden de impresión, antes de `publicNotes`. Cada una contiene `id` de plantilla (único en el documento), `title` y `text`. Solo se imprime el texto. Añade `fromClient: true` a las predeterminadas sin editar para sustituirlas al cambiar de cliente. La API no añade notas automáticamente. |
| `privateNotes`                   | texto                                                       | Obligatorio (puede ir vacío). Solo se ve en cuentalibre.                                                                                             |
| `language`, `numberFormat`       | texto                                                       | Idioma y formato del documento; vacíos, los del cliente.                                                                                             |
| `tags`, `attachments`            | listas                                                      | Etiquetas y [archivos](/docs/api/archivos).                                                                                                          |
| `issued`                         | objeto                                                      | Solo lectura, en facturas emitidas: `client` (los datos fiscales congelados) y `totals`. |

Los totales de una factura emitida (`issued.totals`) van en céntimos: `base`, `vat`, `surcharge`, `withholding`, `supplies`, `total` y `vatBreakdown` (base y cuota por tipo de IVA). El total es base + IVA + recargo − retención + suplidos.

El campo opcional `lateClaim` registra una reclamación indemnizatoria de la Ley 3/2004. Solo se añade al actualizar una factura nacional ordinaria ya emitida, entre profesionales, con un vencimiento y sin rectificativas. Confirma los requisitos antes de escribir. Envía el objeto completo.

- `agreedRate` es el porcentaje anual pactado como texto o una cadena vacía para el legal.
- `revisions` contiene liquidaciones acumuladas con `asOf`, `balance`, `interest`, `recovery` (0 o 4000) y `segments` con `start`, `end`, `principal`, `bps`, `days`, `yearDays` e `interest`. El servidor verifica el cálculo. Solo puedes añadir una revisión posterior con más intereses sin cambiar el tipo pactado ni la indemnización.
- `entries` contiene al menos un movimiento con `id`, `date`, `interest`, `recovery` y `kind`. Usa `collection` con `paymentMethodId` para cobros o `waiver` para condonaciones. En cobros con intereses, `agreedOn` indica la fecha opcional del acuerdo posterior al vencimiento y anterior o igual al cobro. Añade o quita un movimiento por actualización, en orden cronológico y sin superar los intereses a esa fecha. El principal va en `payments`.
- El IRPF se deriva automáticamente. Los 40 € incluidos se anotan una vez al inicio de la mora y los intereses en `agreedOn` o, en su defecto, en `date` del cobro. Los periodos afectados deben estar abiertos.
- Si se emite una rectificativa, puedes cobrar o condonar el saldo ya liquidado sin añadir revisiones. Para movimientos posteriores a la última liquidación no hace falta conocer los tipos posteriores.
- Con los cobros de principal de la misma actualización se comprueba que los intereses cobrados y condonados hasta cada fecha no superen los devengados entonces. Si una corrección reduce la demora por debajo de lo liquidado, deshaz primero los movimientos de demora. Envía `lateClaim: null` para quitar el último.

El estado de una factura sigue a sus cobros: es `paid` cuando los `payments` cubren el total y `pending` mientras no. Para marcarla como cobrada, añade el cobro.

## Líneas

| Campo                      | Tipo     |                                                               |
| -------------------------- | -------- | ------------------------------------------------------------- |
| `id`                       | texto    | Obligatorio. Único dentro del documento (`"1"`, `"2"`… vale). |
| `concept`                  | texto    | Obligatorio.                                                  |
| `detail`                   | texto    | Descripción más larga, bajo el concepto.                      |
| `unitPrice`                | número   | Obligatorio. **En euros**, sin IVA.                           |
| `quantity`                 | número   | Obligatorio. Negativa en las rectificativas que restan.       |
| `discount`                 | fracción | Obligatorio. `0` sin descuento; `0.1` es un 10 %.             |
| `vatRate`                  | fracción | Obligatorio. `0.21`, `0.1`, `0.04`, `0`…                      |
| `surchargeRate`            | fracción | Recargo de equivalencia, si aplica (`0.052` con el 21 %).     |
| `serviceFrom`, `serviceTo` | fecha    | Periodo del servicio.                                         |
| `productId`, `unit`        |          | Producto del catálogo y su unidad de medida.                  |

## Pagos

Los cobros de una factura y los pagos de una factura recibida: `{ id, date, amount, paymentMethodId }`, con `amount` **en céntimos** (negativo en las devoluciones) y `paymentMethodId` el id de una de tus formas de pago (las tienes en `GET /v1/workspace`, en `paymentMethods`).

## Emitir una factura

`POST /v1/invoices` recibe el documento sin `number` ni `issued` (`kind` se fuerza a `invoice`) y responde `201` con la factura emitida, ya numerada y con sus totales. Si envías el `id` de un borrador, lo emite con los datos que mandas.

```sh
curl https://api.cuentalibre.es/v1/invoices \
  -H "Authorization: Bearer fsk_…" -H "Content-Type: application/json" \
  -d '{
    "kind": "invoice", "number": null, "series": "normal",
    "clientId": "01a15886-012f-7004-bd02-521c3db4d6ba",
    "issuedOn": "2026-10-22", "dueOn": "2026-11-21", "operationOn": null,
    "incomeType": "705", "withholding": "professional", "operationType": "national",
    "cashBasis": false, "rental": false, "status": "pending",
    "publicNotes": "", "privateNotes": "",
    "lines": [
      { "id": "1", "concept": "Diseño web", "unitPrice": 1200, "quantity": 1, "discount": 0, "vatRate": 0.21 }
    ]
  }'
```

```json
{
  "id": "01a16380-02d9-7004-b863-1d9d14877193",
  "kind": "invoice",
  "number": "2026-0007",
  "status": "pending",
  "issued": {
    "client": { "name": "Estudio Nube SL", "taxId": "B12345674" },
    "totals": {
      "base": 120000,
      "vat": 25200,
      "surcharge": 0,
      "withholding": 18000,
      "supplies": 0,
      "total": 127200,
      "vatBreakdown": [{ "rate": 0.21, "base": 120000, "vat": 25200 }]
    }
  }
}
```

Se rechaza (`400` o `409`) una factura:

- sin cliente o sin líneas;
- con fecha anterior a la última factura de su serie, porque la numeración tiene que ser correlativa;
- en un trimestre cerrado;
- rectificativa que no indique en `rectifiesId` una factura emitida de la serie normal, o normal que lo indique;
- en una serie desactivada (`409 series_inactive`) o que no es de su tipo;
- intracomunitaria, si el VIES dice que el NIF-IVA del cliente no es válido (`409 vies_invalid`), o si el cliente no tiene un NIF-IVA de otro país de la UE (`400 invalid_document`). El servidor consulta el VIES al emitir, con el NIF que el cliente tenga en ese momento, y guarda el resultado en el contacto aunque la emisión se rechace; si el VIES no contesta, cuenta la última comprobación del NIF actual del cliente, sea de cuando sea. Si el NIF del cliente cambia mientras se consulta, responde `409 vies_stale`: vuelve a intentarlo. Se desactiva con `invoiceSettings.validateVies`, y no se aplica a las facturas importadas;
- si al negocio le falta el NIF, el nombre fiscal o la dirección (`400 issuer_missing`): la razón social de una sociedad, o el nombre y el primer apellido de un autónomo, y la dirección, el código postal y la población.

Para importar una factura emitida con otro programa conservando su número, usa el comando [`issue` con `number`](/docs/api/sincronizacion#post-v1commands).

Si es un agente quien emite, haz que te enseñe antes el borrador.

## Editar una factura emitida

Una factura emitida sin registro VERI*FACTU se puede editar con `PATCH` y borrar con `DELETE` mientras su **trimestre esté abierto**.

Al editarla se recalculan sus totales y, si cambias el cliente, sus datos fiscales. Lo que no cambia nunca es su sitio en la numeración: `kind`, `number`, `series`, `seriesId` y `rectifiesId` (`400`). La fecha puede moverse, pero sin salir del año (que forma parte del número), sin entrar en un trimestre cerrado y sin quedar desordenada respecto a las otras facturas de la serie (`409 date_out_of_order`). Al borrar una factura, su número queda libre para la siguiente.

Con el trimestre cerrado responde `409 quarter_closed`, y la factura admite cambios en `lateClaim` (con los límites de su propio trimestre), `status`, `payments`, `tags`, `attachments` y `privateNotes`. Para corregir otra cosa hay que emitir una rectificativa.

## Rectificar una factura

Emite otra factura con `"series": "rectifying"`, `rectifiesId` con el id de la original y las líneas que corrigen (con cantidades negativas para restar). Se numera en la serie rectificativa (`R-2026-0001`). Las devoluciones se apuntan como cobros negativos.

Una factura puede tener varias rectificativas por diferencias (una devolución parcial, un descuento posterior…), pero entre todas no pueden dejarla por debajo de cero en ningún tipo de IVA, ni en base ni en cuota (`409 rectified_past_zero`): como mucho se rectifica lo que queda, la original más sus rectificativas anteriores. Las rectificativas siempre indican la original, nunca otra rectificativa; para deshacer una, emite otra rectificativa de la original con sus líneas en sentido contrario.

## Registros VERI*FACTU

Si el negocio tiene [VERI*FACTU activo](/docs/api/ajustes#activación-de-verifactu), cada factura emitida genera un registro. Entonces, el campo de solo lectura `verifactu` aparece también en el espacio de trabajo y en la sincronización. La emisión termina al guardar la factura y su registro. El envío a la AEAT se procesa aparte.

- `status` puede ser `pending`, `accepted`, `warnings` (aceptada con errores), `rejected` o `voided` (factura anulada). Es independiente del cobro.
- `revision` empieza en 0. `generatedAt` indica cuándo se generó el registro. `qrUrl` es el enlace al servicio de cotejo de la AEAT que codifica el QR de la factura. Se fija al emitir y no cambia con las subsanaciones. Si existen, `code`, `description` y `csv` contienen la respuesta y el código seguro de verificación.
- `pause` distingue una comprobación en curso (`reconciling`), la falta de autorización (`authorization`, cuyo motivo está en [`GET /v1/verifactu/issuance`](/docs/api/ajustes#activación-de-verifactu)) y un problema del envío completo (`fault`), que se reintenta automáticamente. Un duplicado pendiente de comprobar sigue como `pending`. No vuelvas a emitir la factura. Si la AEAT ya tenía otra factura con el mismo número y la misma fecha, por ejemplo de otro programa, acaba como `rejected` con el código `3000` y se puede anular (`target: "void"`).
- Si `hasResponse` es verdadero, `GET /v1/sales-documents/{id}/verifactu-responses` descarga las respuestas en JSON, con `revision`, `receivedAt` y `xml`. Cada respuesta conserva la cabecera del lote y omite las líneas de otras facturas. Sin respuestas devuelve `404`.

Una factura con registro conserva sus datos fiscales y su número incluso con el trimestre abierto. Si el error está en el registro y aparece `correction`, puedes enviar una subsanación con `POST /v1/commands`. Usa el identificador de la factura y la última revisión. Para `target: "recipient"`, indica el NIF y el nombre del cliente; también sustituyen el nombre y el NIF de `issued.client`, para que la factura y el registro coincidan. Si el cliente es extranjero, `correction` incluye `other`, con el país y el tipo de identificación (`02`, NIF-IVA; `04`, documento de su país). La subsanación los conserva: solo cambian el número y el nombre.

```json
{
  "commands": [
    {
      "type": "correctVerifactu",
      "id": "08b28d78-1be5-4c0d-a205-d685cd34ad2e",
      "revision": 0,
      "changes": { "recipient": { "taxId": "B12345674", "name": "Estudio Norte SL" } }
    }
  ]
}
```

Para `target: "issuer"`, envía solo `changes: { "issuerName": "Nombre fiscal" }`. El NIF del emisor identifica la cadena y no se puede cambiar. Se añade un registro y se conserva la factura.

Para `target: "resend"`, envía `changes: { "resend": true }`. Aparece cuando el error no está en los datos, por ejemplo si el registro llegó tarde a la AEAT (`2004`). Se añade un registro con los mismos datos y la hora actual, y la factura no cambia.

Para `target: "void"`, envía `changes: { "void": true }`. Aparece con el código `3000`: la AEAT tiene otra factura tuya con el mismo número y la misma fecha. La factura pasa a `status: "voided"`, conserva su número y deja de contar en ingresos, impuestos y totales. Se añade un registro de anulación, que no afecta a la otra factura. No se puede deshacer. Antes hay que quitar sus cobros (`409 invoice_collected`) y el trimestre tiene que estar abierto (`409 quarter_closed`). Una factura anulada no admite cobros ni rectificativas. Si la venta es distinta de la que ya consta en la AEAT, emite después otra factura en una serie propia.

Si la respuesta tiene un error y no aparece `correction`, no se puede resolver con una subsanación desde la API. Si hay que corregir la propia factura, consulta [Rectificar una factura](#rectificar-una-factura).

La API devuelve `400 verifactu_correction` si la modificación no corresponde al error, `409 verifactu_stale` si falta el registro, está pendiente o ha cambiado la revisión, y `403 verifactu_unauthorized` si falta autorización.
