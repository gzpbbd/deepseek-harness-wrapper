/**
 * Wrapper entry: HTTP server, upgrade listener, and the request router.
 * Run directly with `node dist/main.js`; tests import createWrapperServer
 * without starting anything.
 */

import http from 'node:http'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RateLimiter } from './auth/rate-limit.js'
import {
  handleLogin,
  handleLogout,
  handleMe,
  isDocumentRequest,
  readSessionToken,
  type SessionStoreLike,
  type UserStoreLike,
} from './auth/routes.js'
import { SessionStore } from './auth/sessions.js'
import { normalizeUsername, UserStore } from './auth/users.js'
import { loadConfig, type WrapperConfig } from './config.js'
import { loadDotEnv } from './env.js'
import { handleRequest } from './proxy.js'
import { isWrapperStaticPath, serveLoginPage, serveWrapperStatic } from './static.js'
import { handleUpgrade } from './websocket.js'

export type { SessionStoreLike, UserStoreLike } from './auth/routes.js'

/** Services a test may inject in place of file-backed stores. */
export interface WrapperRuntime {
  users: UserStoreLike
  sessions: SessionStoreLike
}

/**
 * Build the wrapper HTTP server: auth gate, request routing, WebSocket
 * upgrades. File-backed stores live under config.dataDir unless injected.
 * @param config - wrapper configuration.
 * @param runtime - optional injected services (tests).
 * @returns a listening-ready server (not yet bound).
 */
export function createWrapperServer(config: WrapperConfig, runtime?: Partial<WrapperRuntime>): http.Server {
  const users = runtime?.users ?? new UserStore(join(config.dataDir, 'users.json'))
  const sessions = runtime?.sessions ?? new SessionStore(join(config.dataDir, 'sessions.json'))
  const limiter = new RateLimiter()

  // Bootstrap account from config: if the name already exists, recreate it
  // with the configured password and revoke its old sessions, so .env always
  // wins for the account it names.
  if (config.bootstrapUser !== undefined
    && config.bootstrapPassword !== undefined) {
    const name = normalizeUsername(config.bootstrapUser)
    if (users.has(name)) {
      users.remove(name)
      sessions.revokeAllForUser(name)
    }
    users.create(name, config.bootstrapPassword).catch((error: unknown) => {
      console.error(`bootstrap user creation failed: ${String(error)}`)
    })
  }

  const server = http.createServer((req, res) => {
    routeRequest(req, res, config, users, sessions, limiter)
  })
  server.on('upgrade', (req, socket, head) => {
    if (sessions.verify(readSessionToken(req)) === null) {
      socket.destroy()
      return
    }
    handleUpgrade(req, socket, head, config)
  })
  return server
}

/** Route one browser request: wrapper-owned endpoints, then the auth gate, then forwarding. */
function routeRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: WrapperConfig,
  users: UserStoreLike,
  sessions: SessionStoreLike,
  limiter: RateLimiter,
): void {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  const method = req.method ?? 'GET'

  if (isWrapperStaticPath(pathname)) {
    serveWrapperStatic(pathname, res)
    return
  }
  if (pathname === '/login' && method === 'GET') {
    serveLoginPage(res)
    return
  }
  if (pathname === '/login') {
    void handleLogin(req, res, config, users, sessions, limiter)
    return
  }
  if (pathname === '/logout') {
    handleLogout(req, res, sessions)
    return
  }
  if (pathname === '/api/auth/me') {
    handleMe(req, res, sessions)
    return
  }

  if (sessions.verify(readSessionToken(req)) === null) {
    if (isDocumentRequest(req)) {
      res.writeHead(302, { location: '/login' })
      res.end()
    } else {
      res.writeHead(401, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('unauthorized')
    }
    return
  }
  handleRequest(req, res, config)
}

/** Start the wrapper with the resolved configuration. */
export function main(): void {
  // Under pnpm workspaces the server script runs with cwd = server/, so the
  // project-root .env is not at cwd. Try both: cwd first, then the wrapper
  // root (one level up from this package). Missing files are no-ops.
  loadDotEnv('.env')
  loadDotEnv(fileURLToPath(new URL('../../.env', import.meta.url)))
  const config = loadConfig()
  const server = createWrapperServer(config)
  server.on('error', (error) => {
    console.error(`wrapper failed: ${error.message}`)
    process.exitCode = 1
  })
  server.listen(config.port, config.bindHost, () => {
    console.log(`deepseek-harness-wrapper listening on http://${config.bindHost}:${config.port} -> ${config.target.origin}`)
  })
}

// Entry guard: only run when executed directly, not when imported by tests.
if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  main()
}
