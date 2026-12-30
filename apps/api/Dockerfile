# Two images, built from the repository root:
#   docker build -f apps/api/Dockerfile -t cuentalibre .                     # self-hosting: the API and the web app
#   docker build -f apps/api/Dockerfile --target api -t cuentalibre-api .    # the API alone, as cuentalibre online runs it
# Both apply pending migrations, then serve on port 3000.

FROM node:26-alpine AS build
RUN npm install --global pnpm@12.27.0
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/core/package.json packages/core/
COPY packages/contracts/package.json packages/contracts/
RUN pnpm install --frozen-lockfile --filter @cuentalibre/api...
COPY packages/core packages/core
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN pnpm --filter @cuentalibre/api build

FROM build AS web
COPY apps/web/package.json apps/web/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile --filter @cuentalibre/web...
COPY packages/ui packages/ui
COPY apps/web apps/web
# The version tag the image is built from (`v1.3.9`), shown in the app's settings; compose passes it.
ARG VERSION=""
# `off` stops the app's daily look for a newer version; compose passes CUENTALIBRE_UPDATE_CHECK.
ARG UPDATE_CHECK=""
# The API serves the app, so the app finds it on its own origin. CI typechecks; this only bundles.
RUN VITE_VERSION="${VERSION#v}" VITE_UPDATE_CHECK="$UPDATE_CHECK" VITE_API_URL=/ pnpm --filter @cuentalibre/web exec vite build

FROM node:26-alpine AS runtime
RUN apk add --no-cache openssl
# The commit, for error reports: CI passes --build-arg SENTRY_RELEASE=<sha>.
ARG SENTRY_RELEASE=""
ENV NODE_ENV=production STORAGE_DIR=/app/data/files SENTRY_RELEASE=$SENTRY_RELEASE
WORKDIR /app
COPY --from=build /repo/apps/api/dist/server.js* dist/
COPY --from=build /repo/apps/api/dist/db dist/db
COPY --from=build /repo/apps/api/drizzle drizzle
# What the help chat answers from
COPY apps/site/src/content/docs docs
ENV AI_CHAT_DOCS_DIR=/app/docs
RUN mkdir -p data/files && chown node:node data/files
USER node
EXPOSE 3000
CMD ["sh", "-c", "node --enable-source-maps dist/db/migrate-cli.js && exec node --enable-source-maps dist/server.js"]

FROM runtime AS api
COPY --from=build /repo/apps/api/dist/verifactu dist/verifactu

FROM runtime AS selfhost
ENV WEB_DIR=/app/web
COPY --from=web /repo/apps/web/dist web
