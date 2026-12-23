# syntax=docker/dockerfile:1

# Build context: backend/  (docker build -f backend/Dockerfile backend)
#
# Targets:
#   runtime  (default, last stage)  the API: production dependencies and dist/ only
#   migrate                         one-shot job: prisma migrate deploy
#
# No secrets are baked in: .env is excluded by .dockerignore and every
# setting (DATABASE_URL, JWT_*) is supplied at run time.

ARG NODE_IMAGE=node:24-slim

# ---- base: OS packages shared by every stage ---------------------------------
# Prisma's query engine needs OpenSSL; the slim image does not ship it. It must be
# present before "prisma generate" so the right engine for this OS is chosen.
FROM ${NODE_IMAGE} AS base
RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# ---- deps: every dependency, including the Prisma CLI and Nest CLI -----------
# Install scripts are left on on purpose: @prisma/engines downloads the schema
# engine in its postinstall, and "migrate deploy" must not need the network later.
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---- build: generate the Prisma client and compile to dist/ ------------------
FROM deps AS build
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY prisma ./prisma
COPY src ./src
RUN npx prisma generate \
    && npm run build

# ---- migrate: applies pending migrations and exits ---------------------------
# Never resets the database. Reads DATABASE_URL from the environment.
FROM build AS migrate
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

# ---- prod-deps: production dependencies only ---------------------------------
# Scripts are skipped, and optional packages are omitted on purpose: the Prisma
# CLI and its tree (effect, deepmerge-ts, c12, ...) reach the production tree only
# as an optional peer of @prisma/client, which npm classes as "devOptional", so
# --omit=dev alone keeps them. The API needs only @prisma/client and the adapter;
# the generated client is copied from the build stage instead, and the migrate
# stage keeps the full install.
FROM base AS prod-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts \
    && npm cache clean --force

# ---- runtime: the final image ------------------------------------------------
FROM base AS runtime
ENV NODE_ENV=production
COPY --chown=node:node package.json ./
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
# The generated client (and its query engine) replaces the empty placeholder
# that @prisma/client ships with.
COPY --from=build --chown=node:node /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=build --chown=node:node /app/dist ./dist
USER node
EXPOSE 3000
CMD ["node", "dist/main"]
