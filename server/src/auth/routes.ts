/**
 * Auth HTTP endpoints owned by the wrapper: /login, /logout, /api/auth/me.
 * These are served before the forwarding gate and never reach dsh.
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WrapperConfig } from '../config.js'
import { normalizeUsername } from './users.js'
import { RateLimiter } from './rate-limit.js'
/** Cookie name carrying the session token. */
export const SESSION_COOKIE = 'wrapper_session'

const MAX_LOGIN_BODY_BYTES = 16_384

/** The session-service surface the wrapper consumes (injectable in tests). */
export interface SessionStoreLike {
  create(username: string, ttlMs: number): string
  verify(token: string | undefined): string | null
  revoke(token: string | undefined): void
  revokeAllForUser(username: string): void
}

/** The user-service surface the wrapper consumes (injectable in tests). */
export interface UserStoreLike {
  has(username: string): boolean
  remove(username: string): boolean
  create(username: string, password: string): Promise<void>
  verify(username: string, password: string): Promise<boolean>
}

/** Read the session token from the request cookie header. */
export function readSessionToken(req: IncomingMessage): string | undefined {
  const cookie = req.headers.cookie
  if (cookie === undefined) return undefined
  for (const part of cookie.split(';')) {
    const trimmed = part.trim()
    if (!trimmed.startsWith(`${SESSION_COOKIE}=`)) continue
    return trimmed.slice(SESSION_COOKIE.length + 1)
  }
  return undefined
}

/** Whether this request is a full-page navigation (vs a fetch/API call). */
export function isDocumentRequest(req: IncomingMessage): boolean {
  const dest = req.headers['sec-fetch-dest']
  if (typeof dest === 'string' && dest !== '') return dest === 'document'
  const accept = req.headers.accept
  return typeof accept === 'string' && accept.includes('text/html')
}

/** Write a JSON response with the given status. */
function json(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body) })
  res.end(body)
}

/** Set the session cookie for the given token and TTL. */
function setSessionCookie(res: ServerResponse, token: string, ttlMs: number): void {
  const maxAge = Math.floor(ttlMs / 1000)
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}`)
}

/** Clear the session cookie. */
function clearSessionCookie(res: ServerResponse): void {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`)
}

/**
 * Handle POST /login. Validates credentials, issues a session cookie, and
 * enforces the same-origin check plus login rate limiting.
 * @param req - the browser request.
 * @param res - the browser response.
 * @param config - wrapper configuration (session TTL).
 * @param users - user store.
 * @param sessions - session store.
 * @param limiter - login rate limiter.
 */
export async function handleLogin(
  req: IncomingMessage,
  res: ServerResponse,
  config: WrapperConfig,
  users: UserStoreLike,
  sessions: SessionStoreLike,
  limiter: RateLimiter,
): Promise<void> {
  if (req.method !== 'POST') {
    json(res, 405, { ok: false, error: 'method not allowed' })
    return
  }
  // CSRF defense: a browser attaches Origin on cross-origin POSTs; when
  // present it must match the wrapper's own authority.
  const origin = req.headers.origin
  if (origin !== undefined) {
    let originHost: string | null = null
    try {
      originHost = new URL(origin).host
    } catch {
      originHost = null
    }
    if (originHost !== req.headers.host) {
      json(res, 403, { ok: false, error: 'cross-origin login refused' })
      return
    }
  }

  let body = ''
  for await (const chunk of req) {
    body += chunk.toString()
    if (body.length > MAX_LOGIN_BODY_BYTES) {
      json(res, 413, { ok: false, error: 'request body too large' })
      return
    }
  }
  let payload: unknown
  try {
    payload = JSON.parse(body)
  } catch {
    json(res, 400, { ok: false, error: 'body must be JSON' })
    return
  }
  const { username, password } = payload as { username?: unknown; password?: unknown }
  if (typeof username !== 'string' || typeof password !== 'string') {
    json(res, 400, { ok: false, error: 'username and password are required' })
    return
  }

  const ip = req.socket.remoteAddress ?? 'unknown'
  if (!limiter.allow(ip, username)) {
    json(res, 429, { ok: false, error: 'too many attempts, try again later' })
    return
  }

  const ok = await users.verify(username, password)
  if (!ok) {
    limiter.fail(ip, username)
    json(res, 401, { ok: false, error: 'invalid username or password' })
    return
  }
  limiter.reset(ip, username)
  const token = sessions.create(normalizeUsername(username), config.sessionTtlMs)
  setSessionCookie(res, token, config.sessionTtlMs)
  json(res, 200, { ok: true })
}

/**
 * Handle POST /logout: revoke the session and clear the cookie. Idempotent.
 * @param req - the browser request.
 * @param res - the browser response.
 * @param sessions - session store.
 */
export function handleLogout(req: IncomingMessage, res: ServerResponse, sessions: SessionStoreLike): void {
  sessions.revoke(readSessionToken(req))
  clearSessionCookie(res)
  json(res, 200, { ok: true })
}

/**
 * Handle GET /api/auth/me: report the current session user, or 401.
 * @param req - the browser request.
 * @param res - the browser response.
 * @param sessions - session store.
 */
export function handleMe(req: IncomingMessage, res: ServerResponse, sessions: SessionStoreLike): void {
  const username = sessions.verify(readSessionToken(req))
  if (username === null) {
    json(res, 401, { ok: false, error: 'not authenticated' })
    return
  }
  json(res, 200, { ok: true, username })
}
