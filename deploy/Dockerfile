# deepseek-harness-wrapper — gateway-only image.
#
# DeepSeek Harness runs on the HOST (install via `npx @deepseek-ai/dsh web`);
# this image only runs the auth gateway and forwards to it. That keeps the
# image tiny (zero native dependencies), keeps the Harness's sandbox working,
# and lets the Harness operate on the host filesystem directly.
#
# One-command usage (Docker Desktop / Mac / Windows / Linux):
#   docker run -d --name deepseek-harness-wrapper \
#     -p 8080:8080 \
#     -v wrapper-data:/data \
#     -e WRAPPER_PORT=8080 \
#     -e WRAPPER_TARGET=http://host.docker.internal:3080 \
#     -e WRAPPER_BOOTSTRAP_USER=admin \
#     -e WRAPPER_BOOTSTRAP_PASSWORD=请改成强密码 \
#     gzpbbd/deepseek-harness-wrapper:latest
#
# On Linux you may use --network host and target 127.0.0.1:3080 directly.

FROM node:22-slim AS build
WORKDIR /app
# Pin pnpm explicitly and use the npmmirror registry for China-based builds.
RUN npm config set registry https://registry.npmmirror.com \
    && npm install -g pnpm@11.22.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/
COPY web/package.json web/
# --ignore-scripts: pnpm 11's build-script allowlist is unreliable in this
# container; esbuild's Linux binary ships via its platform package anyway.
RUN pnpm install --ignore-scripts
COPY server server
COPY web web
RUN pnpm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/static-dist ./server/static-dist
VOLUME ["/data"]
EXPOSE 8080
CMD ["node", "server/dist/main.js"]
