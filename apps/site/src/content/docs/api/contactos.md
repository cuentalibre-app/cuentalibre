---
title: "Contactos"
description: "Clientes y proveedores: listar, crear, cambiar y borrar."
section: api
order: 3
---

Clientes y proveedores. Cada contacto tiene un `role`, `client` o `supplier`, que no se puede cambiar después.

## Rutas

| Ruta                           | Qué hace                                                                   |
| ------------------------------ | -------------------------------------------------------------------------- |
| `GET /v1/contacts?role=client` | Lista los contactos. `role` y `taxId` son opcionales. Responde `{ "contacts": [...] }`. |
| `GET /v1/contacts/{id}`        | Un contacto.                                                               |
| `POST /v1/contacts`            | Crea un contacto.                                                          |
| `PATCH /v1/contacts/{id}`      | Cambia algunos campos.                                                     |
| `POST /v1/vies-checks`         | Comprueba un NIF-IVA en el VIES, sin guardar nada (abajo).                 |
| `DELETE /v1/contacts/{id}`     | Lo borra. Las facturas ya emitidas conservan sus datos. Un proveedor con facturas recibidas o gastos no se puede borrar (`409 in_use`). |

## NIF

Todo contacto necesita un NIF válido para su país. En España se comprueba la letra o el dígito de control de NIF, NIE y CIF, con o sin el prefijo `ES`; en otros países, que sean letras (de cualquier alfabeto), números o `&`, hasta 30. Si no es válido, responde `400 invalid_tax_id`. Sin `country`, el contacto es de España y su NIF se comprueba como español: indica el país de los contactos extranjeros. Se guarda sin espacios, puntos ni guiones (`b-12.345.674` queda `B12345674`).

La única excepción es el cliente «Clientes varios» (`variousClients: true`), que agrupa las ventas a clientes sin identificar: puede ir sin NIF.

## VIES

`POST /v1/vies-checks` con `{ "taxId": "FR40303265045", "country": "Francia" }` pregunta al VIES si el NIF-IVA de un contacto de otro país de la UE está dado de alta para operaciones intracomunitarias. Responde la comprobación: `vatNumber` (el número comprobado, con el prefijo del país), `checkedAt`, `valid` y, cuando el VIES los da, `name`, `address` y `consultationNumber` (el número de consulta, que sirve de justificante ante la AEAT). No guarda nada: guárdala en el contacto como `viesCheck`, con `vies` igual a `valid`. Un contacto solo conserva la comprobación de su NIF actual.

Si el NIF no es de otro país de la UE responde `400 not_eu_vat_number`; si el VIES o el registro del país no contestan, `503 vies_unavailable`.

## NIF repetidos

Se pueden crear varios contactos con el mismo NIF: una empresa con varias direcciones de facturación o un organismo público con varias unidades DIR3. Casi siempre es un descuido, así que antes de crear un contacto puedes buscarlo por NIF con `GET /v1/contacts?taxId=B12345674`. La búsqueda ignora mayúsculas, espacios, puntos, guiones y el prefijo `ES`.

## Campos

| Campo                                        | Tipo                                               |                                                                                                  |
| -------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `role`                                       | `client` \| `supplier`                             | Obligatorio.                                                                                     |
| `name`                                       | texto                                              | Obligatorio. Nombre o razón social.                                                              |
| `taxId`                                      | texto                                              | Obligatorio. NIF, o NIF-IVA para contactos de la UE. Ver [NIF](#nif).                            |
| `defaultNoteIds` | lista de textos opcional | Solo clientes. Identificadores de [notas predefinidas o personalizadas](/docs/api/ajustes#notas-guardadas) que la aplicación copia al crear documentos. Por API, envía las copias en `noteBlocks`. |
| `clientType` | texto opcional | Solo clientes. Tipo por defecto de las nuevas facturas. Admite `unspecified`, `consumer`, `business` (autónomo o empresa) y `publicAdministration`. |
| `variousClients`                             | booleano                                           | Solo clientes: es «Clientes varios» y puede ir sin NIF.                                          |
| `address`, `postalCode`, `city`, `province`  | texto                                              | Dirección. `city` es la población.                                                               |
| `country`                                    | texto                                              | Nombre del país en español (`"Francia"`). Sin él, España.                                        |
| `email`, `phone`, `mobile`, `fax`, `website` | texto                                              |                                                                                                  |
| `vies`                                       | booleano                                           | Está dado de alta en el VIES, para operaciones intracomunitarias.                                |
| `viesCheck`                                  | objeto                                             | La última comprobación en el VIES (ver arriba). Se descarta al cambiar el NIF.                   |
| `discount`                                   | número 0–100                                       | Descuento por defecto en sus documentos, en porcentaje.                                          |
| `withholding`                                | [retención](/docs/api/valores#retenciones-de-irpf) | Retención de IRPF por defecto en sus documentos.                                                 |
| `paymentMethodId`                            | id                                                 | Forma de pago por defecto.                                                                       |
| `language`, `numberFormat`                   | texto                                              | Solo clientes: idioma y formato de sus documentos.                                               |
| `bankAccounts`                               | lista                                              | `{ id, iban, bic?, notes?, isDefault }`. El IBAN, sin espacios.                                  |
| `eInvoice`                                   | objeto                                             | Códigos DIR3 para FACe: `accountingOffice`, `managementBody`, `processingUnit`, `proposingBody`. |
| `custom1`, `custom2`, `notes`                | texto                                              |                                                                                                  |
| `tags`                                       | lista de ids                                       | Etiquetas.                                                                                       |
| `attachments`                                | lista                                              | [Archivos adjuntos](/docs/api/archivos).                                                         |

## Ejemplo

```sh
curl https://api.cuentalibre.es/v1/contacts \
  -H "Authorization: Bearer fsk_…" -H "Content-Type: application/json" \
  -d '{ "role": "client", "name": "Estudio Nube SL", "taxId": "B12345674",
        "email": "admin@estudionube.es", "city": "Valencia", "withholding": "professional" }'
```

## Comprobar el NIF y el nombre en la AEAT

Esta función está en preparación. `GET /v1/census-checks` devuelve un booleano que indica si el negocio puede consultar VNifV2. Solo funciona en producción, con el certificado local del negocio o el del operador de Cloud. No exige IZ860. Un resultado positivo no acredita representación.

`POST /v1/census-checks` recibe un array de 1 a 100 pares como `{ "taxId": "B12345674", "name": "Estudio Norte SL" }`. Devuelve un array en el mismo orden con `identified`, `unknown`, `similar`, `inactive`, `revoked` o `unprocessed`. Cada negocio guarda los resultados por NIF y nombre. Si el resultado es distinto de `identified`, la siguiente consulta después de 24 horas lo comprueba de nuevo.

Un NIF o nombre inválido devuelve `400 invalid_request`. Sin permiso devuelve `403 verifactu_unauthorized`. Si el censo no responde correctamente, devuelve `503 census_unavailable`.
