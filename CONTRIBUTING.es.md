# Contribuir a cuentalibre

[English](CONTRIBUTING.md) · **Español**

Gracias por echar una mano. Esta guía explica cómo avisar de un problema y cómo proponer un cambio.

## Cómo ayudar

- **Pregunta.** Usa [Discussions](https://github.com/cuentalibre-app/cuentalibre/discussions) para dudas sobre cómo usar o autoalojar cuentalibre, y para ideas que quieras comentar antes, o habla con la comunidad en [Discord](https://discord.gg/Cj35X5vnQ).
- **Avisa de un error.** Abre un [issue](https://github.com/cuentalibre-app/cuentalibre/issues) con lo que hiciste, lo que esperabas y lo que pasó. Las capturas ayudan, pero quita antes cualquier NIF, nombre o importe real.
- **Corrige una regla fiscal.** Si un cálculo, un plazo o una casilla de un modelo está mal, di cuál y enlaza la fuente (el BOE, las instrucciones del modelo de la AEAT, la ley y el artículo). Una regla sin fuente es difícil de revisar.
- **Propón una funcionalidad.** Abre antes un issue y cuenta qué problema le resuelve a un autónomo: así no construyes algo que luego no encaja.
- **Coge un issue.** Los que tienen la etiqueta `good first issue` son buenos para empezar. Comenta en él antes de ponerte, para que no lo hagan dos personas a la vez.
- **Traduce la aplicación.** Mira [Traducciones](#traducciones): no hace falta saber React, solo el JSON de tu idioma.
- **Mejora la documentación.** La del sitio está en `apps/site/src/content/docs` (en español).

## Prepara tu entorno

Sigue [Ponerlo en marcha en local](README.es.md#ponerlo-en-marcha-en-local) en el README: Node 26, pnpm 12 y Docker para la base de datos. `pnpm dev` arranca la aplicación, la API y la web pública.

## Cómo proponer un cambio

1. Haz un fork del repositorio y crea una rama desde `main` (`fix/303-casilla-28`, `feat/facturas-recurrentes`…).
2. Haz el cambio, con tests para la lógica que añadas o corrijas.
3. Pasa las comprobaciones de abajo.
4. Abre un pull request contra `main` que explique qué cambia y por qué, y enlace el issue que cierra (`Fixes #123`).

Que cada pull request haga una sola cosa, un arreglo o una funcionalidad: los pequeños son más fáciles de revisar. Su título será su línea en el registro de cambios: di qué cambia para quien usa o instala cuentalibre.

### Comprobaciones

```sh
pnpm typecheck
pnpm test        # los tests de integración de la API necesitan `docker compose up -d`
pnpm build
pnpm format      # Prettier
```

La integración continua también falla cuando un fichero generado no está al día. Antes de abrir una pull request:

- Si cambiaste algo que se ve en la aplicación (un título, botón, etiqueta o menú), ejecuta `pnpm --filter @cuentalibre/web screens` y haz commit del `apps/site/src/content/docs/guia/pantallas.md` regenerado. El chat de ayuda responde a partir de él.
- Si cambiaste cómo arranca la aplicación, su CSP o su build, ejecuta `pnpm --filter @cuentalibre/web build` y después `pnpm --filter @cuentalibre/e2e e2e`, que abre la aplicación construida en un navegador (la primera vez, instálalo con `pnpm --filter @cuentalibre/e2e exec playwright install chromium`).
- Si cambiaste la navegación, ejecuta `pnpm --filter @cuentalibre/web test -u` para regenerar `guia/mapa.md`.
- Si cambiaste el esquema de la base de datos, haz commit de la migración (mira [Base de datos](#base-de-datos)).
- Si añadiste o actualizaste una dependencia, ejecuta `pnpm audit --prod --audit-level high`.

## Convenciones

### Idioma

- El código, los comentarios, la documentación técnica y los mensajes de commit van en **inglés**.
- Todo lo que lee el usuario se escribe primero en **español**: la web pública, su documentación y la aplicación, que se puede traducir (ver abajo).

### Traducciones

Los textos de la aplicación están en `apps/web/src/i18n/locales/`, un JSON por idioma, que se lee con [i18next](https://www.i18next.com).

- `es.json` es el original. Cada texto nuevo va primero ahí, con una clave según dónde aparece (`userMenu.signOut`), y el componente lo lee con `t()` de `useTranslation()`. Una clave que no esté en `es.json` no pasa el typecheck.
- Para traducir, edita `<idioma>.json` con las mismas claves. Lo que no traduzcas se muestra en español, así que un idioma se puede traducir pantalla a pantalla.
- Conserva las `{{variables}}` y las etiquetas como `<settings>…</settings>` o `<amount/>`. Puedes moverlas dentro de la frase. Ejecuta `pnpm --filter @cuentalibre/web test src/i18n/locales.test.ts` para comprobar el catálogo.
- Para empezar a traducir un idioma, crea su archivo JSON. Añádelo a `LANGUAGES` en `apps/web/src/i18n/index.ts` cuando la traducción esté lista para publicar.
- Para probar un borrador en local, añádelo temporalmente a `LANGUAGES`, abre `/demo` en el servidor de desarrollo, salta el recorrido y elige el idioma en el menú de cuenta, en **Idioma**. Abre la URL de la demo directamente en una pestaña nueva para ver el recorrido en el idioma seleccionado. Deja la entrada temporal fuera del PR de traducción.
- No traduzcas los nombres de modelos y casillas (_modelo 303_, _casilla 28_) ni nada con sentido legal; las facturas siguen el idioma elegido en cada documento, no el de la aplicación.

### Dónde va cada cosa

| Qué                                    | Dónde                                                                                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reglas fiscales, de dinero y de fechas | `packages/core`, como funciones puras con tests. Nunca en componentes de React ni en rutas de la API.                                                                 |
| Formas de los datos                    | `packages/contracts`, como esquemas zod; los tipos se infieren de ellos. No declares tipos de entidades en ningún otro sitio.                                         |
| Pantallas                              | `apps/web/src/features/<área>`.                                                                                                                                       |
| Lecturas y escrituras de la aplicación | A través de los stores de `apps/web/src/data`: cada cambio es un comando, se aplica al momento y se deshace si la API lo rechaza.                                     |
| Rutas de la API                        | `apps/api/src/routes`, definidas con `@hono/zod-openapi`. Toda escritura pasa por `applyCommands` y toda consulta filtra por `organizationId`.                        |
| Datos de ejemplo de la demo            | `apps/web/src/mocks`.                                                                                                                                                 |
| Tests de extremo a extremo             | `apps/e2e`, con Playwright. Los de `tests/smoke` se ejecutan también en producción, así que nunca escriben datos. Los unitarios y de integración van junto al código. |

### Código

- Sigue el estilo del código que lo rodea: nombres, estructura y cuánto comenta. Los comentarios explican por qué, no qué.
- El dinero va en céntimos enteros (`Cents` de `@cuentalibre/core`). Dale formato con `formatEUR()` y muestra los importes con la clase `amount`.
- Usa solo los tokens semánticos para los estilos (`bg-primary`, `text-muted-foreground`, `border-border`…). La paleta en bruto de `primitives.css` y los colores por defecto de Tailwind no se usan.
- La aplicación tiene que sentirse instantánea: pinta con lo que ya está en memoria, no añadas una petición para obtener un número que el navegador puede calcular, y mira cuánto pesa una dependencia antes de añadirla.

### Interfaz

- Revisa cada pantalla que toques en el ordenador y en el móvil, en modo claro y oscuro.
- Añade capturas de las dos al pull request.

### Base de datos

Cambia las tablas en `apps/api/src/db/schema/`, genera la migración y revisa su SQL a mano:

```sh
pnpm --filter @cuentalibre/api db:generate --name <qué_cambia>
pnpm --filter @cuentalibre/api db:migrate
```

### API

Un cambio en la API pública (una ruta, un campo, una regla o un código de error) actualiza también, en el mismo pull request:

- [`apps/api/README.md`](apps/api/README.md), si cambia cómo funciona el backend;
- la referencia de la API del sitio, `apps/site/src/content/docs/api/` (en español);
- las referencias de la skill para agentes, `.agents/skills/cuentalibre/references/` (en inglés).

### Commits

Escribe el asunto en imperativo, en inglés, y di qué cambia (`Round VAT per rate before adding the bases`); usa el cuerpo para explicar por qué. Si te has ayudado de una IA, revisa lo que ha hecho como si lo hubieras escrito tú: en la revisión respondes tú por ello.

## Seguridad

No abras un issue público para una vulnerabilidad. Avisa en privado a través de GitHub (**Security › Report a vulnerability**).

## Licencia

cuentalibre tiene licencia [AGPL-3.0](LICENSE) y, como dice la licencia, se ofrece tal cual, sin ninguna garantía.

Al abrir un pull request, aceptas nuestro [acuerdo de licencia de contribución](CLA.md) (CLA, en inglés). Conservas los derechos de autor de tu trabajo; el CLA permite al proyecto ofrecer otras licencias en el futuro, y toda contribución sigue disponible bajo la AGPL-3.0 u otra licencia de código abierto.
