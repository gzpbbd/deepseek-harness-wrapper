# deepseek-harness-wrapper

[中文](README.md) | English

## Background

DeepSeek Harness is a web service, but deploying it to a cloud server has two problems:

1. **No login check — insecure**: anyone can access and use it directly.
2. **Only accepts localhost (`127.0.0.1`)**: phones and remote computers cannot reach it.

This project solves both problems by placing a **login authentication gateway** in front of DeepSeek Harness, so that after deploying to a public cloud server, your personal phone or computer can access it **securely**. It does not modify any DeepSeek Harness source code.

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

**Linux server:**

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

**Windows / Mac (Docker Desktop):**

```sh
docker run -d --name deepseek-harness-wrapper -p 8080:8080 --add-host=host.docker.internal:host-gateway -v wrapper-data:/data -e WRAPPER_TARGET=http://host.docker.internal:3080 -e WRAPPER_BOOTSTRAP_USER=admin -e WRAPPER_BOOTSTRAP_PASSWORD=your-strong-password gzpbbdbbd/deepseek-harness-wrapper:latest
```

Open `http://<server-address>:8080` and log in with the account set by `WRAPPER_BOOTSTRAP_USER` (default `admin`) and `WRAPPER_BOOTSTRAP_PASSWORD`.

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
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | Login account created/reset on startup (same name overwrites the password) |

Open `http://<server-address>:8080` and log in.

## Project structure

Directory layout and module documentation: [PROJECT-STRUCTURE.md](PROJECT-STRUCTURE.md).

## License

MIT
