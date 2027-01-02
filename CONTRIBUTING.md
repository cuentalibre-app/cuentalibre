# Contributing to cuentalibre

**English** · [Español](CONTRIBUTING.es.md)

Thanks for helping. This guide explains how to report a problem and how to propose a change.

## Ways to help

- **Ask a question.** Use [Discussions](https://github.com/cuentalibre-app/cuentalibre/discussions) for questions about using or self-hosting cuentalibre, and for ideas you want to talk over first, or chat with the community on [Discord](https://discord.gg/Cj35X5vnQ).
- **Report a bug.** Open an [issue](https://github.com/cuentalibre-app/cuentalibre/issues) with what you did, what you expected and what happened. Screenshots help, but remove any real tax ID, name or amount first.
- **Fix a tax rule.** If a calculation, a deadline or a form box is wrong, say which one and link the source (BOE, AEAT instructions for the form, the law and article). Rules without a source are hard to review.
- **Suggest a feature.** Open an issue first and describe the problem it solves for an autónomo; it saves building something that won't fit.
- **Pick up an issue.** Those labelled `good first issue` are a good start; comment on one before you begin so two people don't work on it at once.
- **Translate the app.** See [Translations](#translations): no React needed, only the JSON of your language.
- **Improve the docs.** The site's documentation is in `apps/site/src/content/docs` (in Spanish).

## Getting set up

Follow [Running it locally](README.md#running-it-locally) in the README: Node 26, pnpm 12 and Docker for the database. `pnpm dev` starts the app, the API and the site.

### Testing on a phone

The `.env` files point everything at `localhost`, which on a phone is the phone itself. To open the dev servers from a phone on the same network, use your computer's local network name (`<name>.local`; on macOS, `scutil --get LocalHostName` prints the name, and System Settings › General › Sharing changes it):

1. In your local env files, replace `localhost` with `<name>.local`: `VITE_API_URL` and `VITE_SITE_URL` in `apps/web/.env.local`, `PUBLIC_APP_URL` and `SITE_URL` in `apps/site/.env`, `BETTER_AUTH_URL` and `WEB_ORIGIN` in `apps/api/.env`.
2. Run `pnpm dev -- --host` and open `http://<name>.local:5173` on both the computer and the phone. Sign-in only works from the origin in `WEB_ORIGIN`, so don't mix it with `localhost`.

iPhones and Macs resolve `.local` names out of the box; some Android phones don't.

## Making a change

1. Fork the repository and create a branch from `main` (`fix/303-box-28`, `feat/recurring-invoices`…).
2. Make the change, with tests for any logic you add or fix.
3. Run the checks below.
4. Open a pull request against `main` that explains what changes and why, and links the issue it closes (`Fixes #123`).

Keep pull requests focused, one fix or feature each: small ones are easier to review. The title becomes the pull request's line in the changelog, so say what changes for the people who use or run cuentalibre.

### Checks

```sh
pnpm typecheck
pnpm test        # the API's integration tests need `docker compose up -d`
pnpm build
pnpm format      # Prettier
```

CI also fails when a generated file is out of date. Before you open a pull request:

- If you changed anything a user sees in the app (a title, button, label or menu), run `pnpm --filter @cuentalibre/web screens` and commit the regenerated `apps/site/src/content/docs/guia/pantallas.md`. The help chat answers from it.
- If you changed how the app starts, its CSP or its build, run `pnpm --filter @cuentalibre/web build` and then `pnpm --filter @cuentalibre/e2e e2e`, which opens the built app in a browser (the first time, install it with `pnpm --filter @cuentalibre/e2e exec playwright install chromium`).
- If you changed the navigation, run `pnpm --filter @cuentalibre/web test -u` to regenerate `guia/mapa.md`.
- If you changed the database schema, commit the migration (see [Database](#database)).
- If you added or upgraded a dependency, run `pnpm audit --prod --audit-level high`.

## Conventions

### Language

- Code, comments, technical documentation and commit messages are in **English**.
- Everything the user reads is written in **Spanish** first: the site, its documentation and the app, which can be translated (see below).

### Translations

The app's texts live in `apps/web/src/i18n/locales/`, one JSON file per language, read with [i18next](https://www.i18next.com).

- `es.json` is the source. Every new text goes there first, under a key named after where it appears (`userMenu.signOut`), and the component reads it with `t()` from `useTranslation()`. A key that isn't in `es.json` fails to typecheck.
- To translate, edit `<language>.json` with the same keys. Any key you leave out shows in Spanish, so a language can be translated a screen at a time.
- If you change what a Spanish text means, update or delete that key in the other languages, so no translation keeps the old meaning.
- Keep `{{variables}}` and component tags such as `<settings>…</settings>` or `<amount/>`. You can move them within the sentence. Run `pnpm --filter @cuentalibre/web test src/i18n/locales.test.ts` to check the catalog.
- To start a language, create its JSON file and, if it isn't there yet, add it to `DRAFT_LANGUAGES` in `apps/web/src/i18n/index.ts` with its GitHub issue. The app then offers it in **Configuración → Datos personales → Idioma** with the percentage translated. Move it to `LANGUAGES` when everything is translated. A published language must translate every text, so from then on each new text also goes into its file.
- To preview a draft locally, open `/demo` in the dev server, skip the tour, and pick the language there. Open the demo URL directly in a fresh tab to see the tour in the selected language.
- Don't translate the names of tax forms and boxes (_modelo 303_, _casilla 28_) or anything with a legal meaning; invoices follow the language chosen for each document, not the app's.

### Where things go

| What                          | Where                                                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tax, money and date rules     | `packages/core`, as pure functions with tests. Never in React components or API routes.                                                                 |
| Data shapes                   | `packages/contracts`, as zod schemas; types are inferred from them. Don't declare entity types anywhere else.                                           |
| Screens                       | `apps/web/src/features/<area>`.                                                                                                                         |
| Reads and writes from the app | Through the stores in `apps/web/src/data`: every change is a command, applied optimistically and undone if the API rejects it.                          |
| API routes                    | `apps/api/src/routes`, defined with `@hono/zod-openapi`. Every write goes through `applyCommands`, and every query filters by `organizationId`.         |
| Sample data for the demo      | `apps/web/src/mocks`.                                                                                                                                   |
| End-to-end tests              | `apps/e2e`, with Playwright. Those in `tests/smoke` also run on production, so they never write data. Unit and integration tests stay next to the code. |

### Code

- Match the code around you: naming, structure and how much it comments. Comments explain why, not what.
- Money is integer cents (`Cents` from `@cuentalibre/core`). Format it with `formatEUR()` and render amounts with the `amount` class.
- Style only with the semantic tokens (`bg-primary`, `text-muted-foreground`, `border-border`…). The raw palette in `primitives.css` and Tailwind's default colors are off limits.
- The app must feel instant: render from what's already in memory, don't add a request for a number the browser can compute, and check a dependency's size before adding it.

### User interface

- Check every screen you touch on the desktop and on a phone, in light and dark mode.
- Add screenshots of both to the pull request.

### Database

Edit the tables in `apps/api/src/db/schema/`, then generate the migration and review its SQL by hand:

```sh
pnpm --filter @cuentalibre/api db:generate --name <what_changed>
pnpm --filter @cuentalibre/api db:migrate
```

### API

A change to the public API (a route, a field, a rule or an error code) also updates, in the same pull request:

- [`apps/api/README.md`](apps/api/README.md), if it changes how the backend works;
- the API reference on the site, `apps/site/src/content/docs/api/` (in Spanish);
- the agent skill's references, `.agents/skills/cuentalibre/references/` (in English).

### Commits

Write the subject in the imperative and say what changes (`Round VAT per rate before adding the bases`); use the body to explain why. If you used an AI assistant, review its output as if you had written it: you're the one who answers for it in review.

## Security

Don't open a public issue for a vulnerability. Report it privately through GitHub (**Security › Report a vulnerability**).

## License

cuentalibre is licensed under the [AGPL-3.0](LICENSE) and, as the license says, is provided as is, without any warranty.

By opening a pull request, you accept our [Contributor License Agreement](CLA.md). You keep the copyright of your work; the CLA lets the project offer other licenses in the future, and every contribution stays available under the AGPL-3.0 or another open source license.
