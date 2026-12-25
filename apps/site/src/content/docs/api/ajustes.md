---
title: "Ajustes y trimestres"
description: "Los ajustes de la empresa, las series de facturas y cómo cerrar y reabrir trimestres."
section: api
order: 10
---

## Ajustes de la empresa

Se leen en [`GET /v1/workspace`](/docs/api/sincronizacion#get-v1workspace), en `settings` (las secciones que nunca se han guardado vienen con sus valores por defecto), y se guardan con el comando `saveSettings`, que **sustituye la sección entera**: léela, cambia lo que necesites y envíala completa.

```json
{ "commands": [{ "type": "saveSettings", "section": "taxSetup", "data": { "…": "…" } }] }
```

Si la sección no tiene la forma correcta, responde `400 invalid_settings`.

| Sección                | Contenido                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `businessProfile`      | Datos del negocio: `kind` (`selfEmployed` o `company`), `taxId`, `firstName`, `lastName`, `secondLastName` (autónomos), `legalName` (sociedades), `tradeName` (el nombre que sale en las facturas), `address`, `postalCode`, `city`, `province`, `country`, `email`, `phone` y `website`.                                          |
| `taxSetup`             | `region` (`peninsula`, `canarias`, `ceutaMelilla`, `navarra`, `alava`, `vizcaya`, `guipuzcoa`), `incomeTaxMethod` (`simplified`, `normal`, `modules`), `vatRegime` (`general`, `cashBasis`, `simplified`, `surcharge`), `activities` (`[{ id, type, code, name }]`, la principal primero), `defaultVatRate`, `defaultWithholding`, `socialSecurityFee` (cuota mensual de autónomos, en céntimos), `installments` (opcional: cómo se paga el 130 de cada año desde 2027, `{ "2027": { method, amount, highTurnover } }`; `method` es `filed`, `exempt` o `automatic`, `amount` los céntimos que cobra la AEAT cada trimestre si es automático y `highTurnover`, opcional, si dos años antes se facturaron 250.000 € o más) y `variousClientsId` (el cliente «Clientes varios», o `null`). |
| `defaultPaymentMethod` | El id de la forma de pago que se propone en los documentos nuevos, o `""`.                                                                                                                                                                                                                                                      |
| `invoiceSettings`      | Aspecto de las facturas (`template`, `font`, `textColor`, `lineColor`, `backgroundColor`, `language`, `numberFormat`), qué se muestra (`showProductUnits`, `hideZeroTaxes`, `hideNoteTitles`, `showServicePeriod`, `showOperationDate`, `showPaymentMethod`), `footer`, `logo` (PNG en data URL), `noteTemplates` (`[{ id, title, text }]`), `validateVies` (comprobar en el VIES al cliente de una factura intracomunitaria al emitirla; activado por defecto), `series` y `defaultSeries`. |
| `documentSettings`     | `{ draft, quote, deliveryNote }`, cada uno con su aspecto, `showProductUnits`, `showServicePeriod`, `showPrices`, `showTaxes`, `hideZeroTaxes`, `hideNoteTitles`, `footer` y `keepLinesOnInvoice`.                                                                                                            |
| `catalogSettings`      | `customFieldNames` (4 textos), `conceptText` (`name` o `codeAndName`), `copyDescription`, `rules` (cuándo mueven stock las facturas y los albaranes) y `defaults` (opciones de stock de los productos nuevos).        |
| `contactSettings`      | `customFieldNames` (los nombres de `custom1` y `custom2`).                                                                                                                                                                                                                                                                       |
| `emailTemplates` | `templates` (plantillas de correo: `id`, `name`, `kind` del documento, `subject` y `body`, con datos como `{{numero}}`, `{{fecha}}`, `{{vencimiento}}`, `{{total}}`, `{{cliente}}` y `{{negocio}}`) y `defaults` (la plantilla por defecto de cada `kind`). La aplicación web las usa para escribir el correo; `POST /v1/emails` recibe el asunto y el mensaje ya escritos. |

Plantillas (`template`): `classic`, `classicTraditional`, `modern`, `modernTraditional`, `elegant`, `elegantTraditional` y `avantGarde`. Fuentes (`font`): `Arial`, `Comic Sans`, `Courier New`, `Georgia`, `Impact`, `Lucida Console`, `Tahoma`, `Times New Roman`, `Trebuchet MS` y `Verdana`.

Tus ajustes personales no están aquí: van con tu usuario, en [`PUT /v1/me/settings/{section}`](/docs/api/cuenta#put-v1mesettingssection).

### Notas guardadas

`invoiceSettings.noteTemplates` contiene las plantillas personalizadas y las modificaciones de las predefinidas. La aplicación incluye siete identificadores reservados (`builtin-privacy`, `builtin-late-payment`, `builtin-copyright`, `builtin-ownership`, `builtin-transfer`, `builtin-eu-goods`, `builtin-reverse-charge`). Para modificar una predefinida, guarda su identificador con el título y el texto nuevos. Si quitas esa entrada, se recupera el original y se mantienen las asignaciones a clientes.

Al eliminar una plantilla personalizada, su identificador también se retira de `defaultNoteIds` de los clientes de la empresa. Los documentos conservan sus copias en `noteBlocks`.

### Series de facturas

Toda empresa tiene dos series fijas: `normal` (`AAAA-####`) y `rectifying` (`R-AAAA-####`). `invoiceSettings.series` guarda las que crees y las fijas que hayas cambiado: `[{ id, type, name, mask, active }]`. En la máscara, `AAAA` (o `AA`) es el año y una tira de `#` el contador, con tantas cifras como `#`: `AAAA-B-####` da `2026-B-0001`.

- Las series fijas conservan su `id` y su `type`, y no se pueden quitar.
- Dos series no pueden numerar con el mismo formato.
- Una serie con `active: false` no admite facturas nuevas.
- Una serie que ya numera facturas o borradores se puede renombrar o desactivar, pero no quitar ni cambiarle el tipo o la máscara (`409 series_in_use`).
- `defaultSeries` (`{ normal, rectifying }`) elige la serie de las facturas nuevas de cada tipo; tiene que ser una serie activa de ese tipo.

Los documentos eligen una serie propia con `seriesId`.

## Cerrar y reabrir trimestres

Al cerrar un trimestre se congelan sus libros (ver [Trimestres cerrados](/docs/api#trimestres-cerrados)). Normalmente se cierra desde la aplicación al presentar los modelos 303 y 130, que calcula la aplicación web.

```json
{
  "commands": [
    {
      "type": "closeQuarter",
      "period": "2026-T3",
      "closedOn": "2026-10-20",
      "returns": [
        {
          "id": "01a16d40-…",
          "form": "303",
          "period": "2026-T3",
          "boxes": { "27": 25200, "45": 2100, "71": 23100 },
          "result": 23100,
          "filedOn": "2026-10-20"
        }
      ]
    }
  ]
}
```

- `period` es el trimestre, `AAAA-T1` a `AAAA-T4`. Cerrar uno ya cerrado cambia su fecha.
- `returns` son los modelos tal como se presentaron (opcional, hasta 10): `form` (`303` o `130`, uno de cada como mucho), `period` (el mismo trimestre), `boxes` (número de casilla y su valor, en céntimos, o porcentaje en las casillas de tipo), `result` (en céntimos, positivo a pagar, negativo a compensar o devolver) y `filedOn`. Los siguientes modelos parten de ellos. No se cambian nunca: si reabres y vuelves a cerrar, se guarda una versión nueva y cuenta la última.
- `{ "type": "reopenQuarter", "period": "2026-T3" }` lo reabre. Si no estaba cerrado, responde `404`.

Los trimestres cerrados (`closedQuarters`, `{ period, closedOn }`) y los modelos presentados (`filedReturns`) están en `GET /v1/workspace`.

## Certificado de VERI*FACTU

Cada negocio usa su propio certificado. Solo está disponible si `GET /v1/sign-in-methods` devuelve `certificates: true`. Requiere una sesión de propietario o administrador. Las claves de API no dan acceso.

- `GET /v1/verifactu/certificate` devuelve `organizationId` y `certificate`. Este último es nulo o contiene `holder`, `taxId`, `expires` y `warning` (nulo, `month`, `week` o `expired`).
- `PUT /v1/verifactu/certificate` instala o sustituye el certificado mediante `multipart/form-data` con `organizationId`, `file` (.p12 o .pfx de hasta 512 KB) y `password`. Un fallo conserva el anterior.
- `DELETE /v1/verifactu/certificate?organizationId=…` retira el certificado y conserva los registros pendientes.

Ambas operaciones de escritura exigen el origen de la aplicación y devuelven el mismo estado que la consulta. Si la validación falla, el error 400 distingue `certificate_file`, `certificate_password`, `certificate_key`, `certificate_future`, `certificate_expired` y `certificate_holder`. El error 503 `certificate_service` indica que no se pudo ejecutar la comprobación. La respuesta nunca incluye la contraseña ni la clave privada.

## Activación de VERI*FACTU

En instalaciones configuradas, solo el propietario o un administrador con sesión puede gestionar el alta desde **Datos de la empresa**. Las claves de API no dan acceso a estas operaciones. Sin ese permiso, o al escribir desde otro origen, se devuelve `403 forbidden`.

- `GET /v1/verifactu/activation` devuelve el negocio, la revisión, el emisor, la región y el estado (`inactive`, `active`, `suspended` o `scheduled`). `reason` indica lo que falta para enviar, o es nulo si no falta nada.
- `POST /v1/verifactu/activation` requiere el origen de la aplicación y los valores actuales de `organizationId`, `revision`, `issuer` y `region`. La acción `activate` confirma la emisión a partir de la próxima factura. `exit` solicita la baja. La respuesta tiene la misma forma que la consulta.

Si la AEAT no acepta el certificado se devuelve `400 certificate_rejected`. Si el censo no identifica al emisor, `400 issuer_unidentified`. Si no responde, `503 census_unavailable`. El rechazo de autorización `403 verifactu_unauthorized` puede impedir la emisión antes de asignar número. Ante un rechazo 4112 de la AEAT hay que sustituir el certificado.

Hasta el 5 de octubre de 2028 hay que resolver los envíos pendientes antes de salir (`409 verifactu_pending`). Para la baja anual, `exit` indica la fecha prevista y `notified` si se ha comunicado en una remisión. Sin un nuevo envío no se presupone la baja.

`GET /v1/verifactu/issuance` admite claves de API. Indica si el negocio puede emitir una nueva factura (`allowed`), si su registro se enviará a la AEAT con VERI*FACTU (`verifactu`) y, si no puede emitir, el motivo (`reason`). La API vuelve a comprobarlo antes de asignar el número.

```json
{ "allowed": false, "verifactu": false, "reason": "certificate" }
```

| `reason`      | Qué falta                                                                                                      |
| ------------- | -------------------------------------------------------------------------------------------------------------- |
| `issuer`      | Un NIF y un nombre fiscal válidos, una región compatible o el mismo NIF con el que se activó.                   |
| `declaration` | La declaración responsable de la versión instalada.                                                            |
| `certificate` | Un certificado vigente con el NIF del negocio.                                                                 |
| `rejected`    | Otro certificado: la AEAT ha rechazado el instalado (`4112`).                                                  |
| `activation`  | Confirmar la activación, también si ha cambiado el nombre fiscal, la región o el productor.                    |

Todos se resuelven en la aplicación, en **Datos de la empresa**. Los registros pendientes se conservan y se envían al reanudar: no vuelvas a emitir las facturas.

## Declaraciones de VERI*FACTU

Con sesión de usuario y negocio activo, `GET /v1/verifactu/declarations` devuelve `organizationId`, permiso `editable`, plantilla `template`, perfil local `producer`, identificador vigente `current` e historial `history` con el texto suscrito en `written`. Las claves de API no tienen acceso.

En instalaciones propias, solo el administrador de la instalación puede hacer `POST` desde el origen de la aplicación. Envía `organizationId`, `revision` (primer identificador del historial o `null`), `document` (plantilla exacta con `producer` de campos `name`, `taxId` y `address`, más `date` en formato AAAA-MM-DD, `town` y `country`) y `confirm: true`. Devuelve el estado actualizado. Ante un 403, comprueba los permisos y revisa de nuevo la versión y los datos antes de suscribir.
