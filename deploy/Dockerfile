# deepseek-harness-wrapper — multi-stage build.
# The server runtime has zero third-party dependencies (Node built-ins only),
# so the runtime image ships just the compiled server, the built login SPA,
# and the injected mobile assets.

# ── build stage ────────────────────────────────────────────────────────────
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile
COPY server server
COPY web web
RUN pnpm run build

# ── runtime stage ──────────────────────────────────────────────────────────
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV WRAPPER_PORT=8080
ENV WRAPPER_BIND_HOST=0.0.0.0
ENV WRAPPER_TARGET=http://127.0.0.1:3080
ENV WRAPPER_DATA_DIR=/data
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/static-dist ./server/static-dist
COPY --from=build /app/server/static-assets ./server/static-assets
VOLUME ["/data"]
EXPOSE 8080
USER node
CMD ["node", "server/dist/main.js"]
