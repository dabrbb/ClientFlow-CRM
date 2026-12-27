# syntax=docker/dockerfile:1

# Build context: frontend/  (docker build frontend)
#
# Vite builds the app, nginx serves the files and passes /api on to the API (see nginx.conf).
# Everything in the bundle is public; no secret is needed here, and .env never enters the image.

ARG NODE_IMAGE=node:24-slim
# nginx set up to run as a normal user; it listens on 8080.
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:1.30-alpine

# ---- build: type-check and bundle to dist/ -----------------------------------
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The API is reached through the same address as the page, so no host is baked in.
ENV VITE_API_URL=/api
RUN npm run build

# ---- runtime: the built files only -------------------------------------------
FROM ${NGINX_IMAGE} AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
