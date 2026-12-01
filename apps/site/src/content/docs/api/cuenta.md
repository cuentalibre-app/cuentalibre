---
title: "Cuenta, empresa y claves"
description: "Tu usuario, la empresa a la que da acceso la clave y la gestión de claves de API."
section: api
order: 2
---

## `GET /v1/organization`

La empresa a la que da acceso la clave y tu papel en ella (`owner`, `admin` o `member`).

## `GET /v1/organization/members`

Las personas de la empresa, de la más antigua a la más nueva: `userId`, `name`, `email`, `role` y `joinedAt`.

## `GET /v1/me`

Tu usuario (`id`, `name`, `email`, `emailVerified`, `hasPassword`, `passwordChangedAt`), la empresa activa (`activeOrganizationId`), las empresas a las que perteneces (`memberships`, con tu papel en cada una) y tus ajustes personales (`settings`).

## `PUT /v1/me/settings/{section}`

Guarda una sección de tus ajustes personales, entera. Te siguen en todas tus empresas.

- `userProfile`: `{ firstName, lastName, birthDate, phone, gender }`. `firstName` es obligatorio (hasta 100 caracteres); `birthDate`, `"AAAA-MM-DD"` o vacío; `gender`, `""`, `"male"` o `"female"`. Cambia también tu nombre de usuario.
- `userTour`: `{ status }`, que es `"pending"` (al principio), `"finished"` o `"skipped"`. Mientras está pendiente, la aplicación enseña el recorrido de bienvenida.
- `listPreferences`: `{ quote, deliveryNote }`, cada uno `{ status, date }`: los filtros con los que se abren esos listados. `status` es `"all"` u `"open"` (oculta los facturados y rechazados); `date`, `"all"` o `"month"` (solo el mes en curso).
- `notificationPrefs`: `{ promosByEmail }`: si quieres recibir novedades y ofertas de cuentalibre por email (al principio, `false`). Para activarlo hace falta el email verificado (`409 email_not_verified`); si el servicio de envío de novedades no responde, no se guarda nada (`502 newsletter_unavailable`). Solo en las instancias que envían novedades: `GET /v1/sign-in-methods` lo dice en `newsletter`.

## Claves de API

Solo con la sesión iniciada en la aplicación (una clave no puede gestionar claves):

- `GET /v1/api-keys`: tus claves en la empresa activa: `id`, `name`, `start` (los primeros caracteres), `createdAt`, `expiresAt` y `lastUsedAt`.
- `POST /v1/api-keys`: crea una; `{ "name": "Mi agente", "expiresInDays": 90 }`. `name` tiene hasta 32 caracteres; `expiresInDays`, de 1 a 365, y sin él no caduca. La clave (`key`) solo aparece en esta respuesta.
- `DELETE /v1/api-keys/{id}`: la revoca al momento.

## Escribir a soporte

Solo con la sesión iniciada en la aplicación, y solo en cuentalibre Cloud (en una instalación propia responde `503 support_unavailable`):

- `POST /v1/support`: envía un email a soporte con tu nombre y tu email, para que la respuesta te llegue a ti; `{ "kind": "question", "message": "…" }`. `kind` es `question` (duda), `suggestion` (sugerencia) o `problem` (algo no funciona); `message` tiene hasta 5000 caracteres. Opcionales: `version`, la versión de la aplicación, y `screen`, la pantalla desde la que escribes.

## Otras rutas

- `GET /v1/health`: estado de la API y de la base de datos. No necesita clave.
- `GET /v1/openapi.json`: la descripción OpenAPI 3.1 de toda la API. No necesita clave.
