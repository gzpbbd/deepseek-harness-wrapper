# deepseek-harness-wrapper

[中文](README.md) | English

DeepSeek Harness's built-in web server only listens on the local machine (`127.0.0.1`) — phones and other computers cannot reach it, and there is no login check, so once deployed to a cloud server anyone could use it directly.

deepseek-harness-wrapper is a **login authentication gateway** that sits in front of DeepSeek Harness: it serves external access, rejects everything unauthenticated, and forwards requests to DeepSeek Harness as-is after login. It does not modify any DeepSeek Harness source code.

```
Phone / browser ──> deepseek-harness-wrapper ──> DeepSeek Harness (127.0.0.1:3080)
```

## Features

- **Account login**: unauthenticated visitors are redirected to a login page, get HTTP 401, or are refused connections.
- **Full forwarding**: HTTP and WebSocket pass through unchanged — chat, live updates, and tool calls keep working.

## Prerequisites

- **Node.js 22+** (see [nodejs.org](https://nodejs.org))
- **DeepSeek Harness** installed and running on `127.0.0.1:3080`:

```sh
npx @deepseek-ai/dsh web
```

> The gateway only forwards and authenticates; DeepSeek Harness does the real work and must stay running.

## Install

### Option 1: Docker (recommended)

```sh
docker run -d --name deepseek-harness-wrapper \
  --network host \
  -v wrapper-data:/data \
  -e WRAPPER_PORT=8080 \
  -e WRAPPER_TARGET=http://127.0.0.1:3080 \
  -e WRAPPER_BOOTSTRAP_USER=admin \
  -e WRAPPER_BOOTSTRAP_PASSWORD=your-strong-password \
  gzpbbdbbd/deepseek-harness-wrapper:latest
```

`--network host` shares the server's network with the container, so `127.0.0.1:3080` reaches DeepSeek Harness directly (recommended on Linux servers; with host networking the port is set by `WRAPPER_PORT`, no `-p` needed). On Windows/Mac Docker Desktop, use `--add-host=host.docker.internal:host-gateway` and set `WRAPPER_TARGET` to `http://host.docker.internal:3080` instead. Then open `http://<server-address>:<WRAPPER_PORT>` and log in with the account set by `WRAPPER_BOOTSTRAP_USER` (default `admin`) and `WRAPPER_BOOTSTRAP_PASSWORD` in the `docker run` command above.

### Option 2: From source

```sh
git clone https://github.com/gzpbbd/deepseek-harness-wrapper.git
cd deepseek-harness-wrapper
pnpm install
pnpm run build

# Configure: port, DeepSeek Harness address, login account
cp .env.example .env   # edit .env

pnpm run start         # default port 8080
```

Configuration:

| Variable | Description |
|---|---|
| `WRAPPER_PORT` | Gateway port (default `8080`) |
| `WRAPPER_TARGET` | DeepSeek Harness address (default `http://127.0.0.1:3080`) |
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | Login account created automatically on first start |

Open `http://<server-address>:8080` and log in.

## Project structure

Directory layout and module documentation: [PROJECT-STRUCTURE.md](PROJECT-STRUCTURE.md).

## License

MIT
