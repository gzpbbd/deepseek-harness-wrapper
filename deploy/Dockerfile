# deepseek-harness-wrapper — all-in-one image: DeepSeek Harness + auth gateway.
#
# One-command usage:
#   docker run -d --name dsh-harness \
#     -p 8011:8011 \
#     -v /host/workspace/path:/workspace \
#     -v dsh-data:/root/.dsh \
#     -e DEEPSEEK_API_KEY=sk-xxx \
#     -e WRAPPER_BOOTSTRAP_USER=admin \
#     -e WRAPPER_BOOTSTRAP_PASSWORD=请改成强密码 \
#     gzpbbd/deepseek-harness-wrapper:latest
# Then open http://<server>:8011, log in, and pick a folder under /workspace.
#
# Mounting a host directory at /workspace is how the in-container Harness
# operates on the host's files: the workspace picker browses /workspace and
# its bash tool runs inside the container against the mounted files.
# Only mount the directories you actually want the agent to touch.

FROM node:22-slim AS build
WORKDIR /app
# Pin pnpm explicitly (corepack's version resolution is not reliable here)
# and point npm at the npmmirror registry for China-based builds.
RUN npm config set registry https://registry.npmmirror.com \
    && npm install -g pnpm@11.22.0
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY server/package.json server/
COPY web/package.json web/
RUN pnpm install --frozen-lockfile --allow-build=esbuild
COPY server server
COPY web web
RUN pnpm run build
# DeepSeek Harness CLI (downloaded at build time; no network needed at runtime).
RUN npm install -g @deepseek-ai/dsh

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
# The Harness's bash tool needs a real bash; git/curl cover common agent needs.
RUN apt-get update \
    && apt-get install -y --no-install-recommends bash git curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/static-dist ./server/static-dist
COPY --from=build /usr/local/lib/node_modules /usr/local/lib/node_modules
COPY --from=build /usr/local/bin/dsh /usr/local/bin/dsh
COPY deploy/docker-entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh
VOLUME ["/workspace", "/root/.dsh"]
EXPOSE 8011 3080
CMD ["/entrypoint.sh"]
