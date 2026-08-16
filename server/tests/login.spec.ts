/** Auth gate behavior: protection, login/logout, rate limiting, CSRF, WS. */

import http from 'node:http'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AddressInfo } from 'node:net'
import { SessionStore } from '../src/auth/sessions.js'
import { UserStore } from '../src/auth/users.js'
import { loadConfig } from '../src/config.js'
import { createWrapperServer } from '../src/main.js'
import { createFakeDsh } from './fake-dsh.js'

/** Whether the built login SPA is present (skip asset tests on a fresh checkout). */
const loginDistExists = existsSync(fileURLToPath(new URL('../static-dist/index.html', import.meta.url)))

/** Raw HTTP GET that does not follow redirects (fetch would). */
function rawGet(url: string, headers: Record<string, string> = {}): Promise<{ status: number; location?: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { headers }, (res) => {
      res.resume()
      resolve({ status: res.statusCode ?? 0, location: res.headers.location })
    })
    req.on('error', reject)
    req.end()
  })
}

describe('login flow', () => {
  let fakeDsh: ReturnType<typeof createFakeDsh>
  let dshPort = 0

  beforeAll(async () => {
    fakeDsh = createFakeDsh()
    await new Promise<void>((resolve) => fakeDsh.listen(0, '127.0.0.1', resolve))
    dshPort = (fakeDsh.address() as AddressInfo).port
  })

  afterAll(async () => {
    fakeDsh.closeAllConnections()
    await new Promise<void>((resolve) => fakeDsh.close(() => resolve()))
  })

  let wrapper: ReturnType<typeof createWrapperServer>
  let wrapperPort = 0
  let dir: string
  let users: UserStore
  let sessions: SessionStore

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'wrapper-login-'))
    users = new UserStore(join(dir, 'users.json'))
    sessions = new SessionStore(join(dir, 'sessions.json'))
    await users.create('alice', 'password123')
    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: `http://127.0.0.1:${dshPort}`,
    })
    wrapper = createWrapperServer(config, { users, sessions })
    await new Promise<void>((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
    wrapperPort = (wrapper.address() as AddressInfo).port
  })

  afterEach(async () => {
    wrapper.closeAllConnections()
    await new Promise<void>((resolve) => wrapper.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  })

  function base(): string {
    return `http://127.0.0.1:${wrapperPort}`
  }

  async function login(username: string, password: string): Promise<{ status: number; cookie: string | null }> {
    const res = await fetch(`${base()}/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: base(),
      },
      body: JSON.stringify({ username, password }),
    })
    const setCookie = res.headers.get('set-cookie')
    const token = setCookie?.split(';')[0]?.split('=')[1]
    return { status: res.status, cookie: token === undefined ? null : token }
  }

  it('redirects page navigations to /login when unauthenticated', async () => {
    const res = await rawGet(`${base()}/`, { accept: 'text/html' })
    expect(res.status).toBe(302)
    expect(res.location).toBe('/login')
  })

  it('answers 401 for API calls when unauthenticated', async () => {
    const res = await fetch(`${base()}/api/echo`, { method: 'POST' })
    expect(res.status).toBe(401)
  })

  it('rejects WebSocket upgrades when unauthenticated', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${wrapperPort}/api/events.mux`)
    await expect(new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve()
      ws.onerror = () => reject(new Error('expected the handshake to fail'))
    })).rejects.toThrow('expected the handshake to fail')
  })

  it('issues a session cookie on valid login and forwards afterwards', async () => {
    const { status, cookie } = await login('alice', 'password123')
    expect(status).toBe(200)
    expect(cookie).not.toBeNull()

    const page = await rawGet(`${base()}/`, { accept: 'text/html', cookie: `wrapper_session=${cookie}` })
    expect(page.status).toBe(200)

    const echo = await fetch(`${base()}/api/echo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: `wrapper_session=${cookie}` },
      body: JSON.stringify({ authed: true }),
    })
    expect(echo.status).toBe(200)
    expect(JSON.parse(await echo.text()).body).toContain('authed')
  })

  it('rejects wrong passwords and rate-limits after five failures', async () => {
    for (let i = 0; i < 5; i++) {
      const { status } = await login('alice', 'wrong-password')
      expect(status).toBe(401)
    }
    const locked = await login('alice', 'password123')
    expect(locked.status).toBe(429)
  })

  it('reports the session user at /api/auth/me', async () => {
    const anon = await fetch(`${base()}/api/auth/me`)
    expect(anon.status).toBe(401)

    const { cookie } = await login('alice', 'password123')
    const me = await fetch(`${base()}/api/auth/me`, { headers: { cookie: `wrapper_session=${cookie}` } })
    expect(me.status).toBe(200)
    expect(await me.json()).toEqual({ ok: true, username: 'alice' })
  })

  it('logs out and invalidates the session', async () => {
    const { cookie } = await login('alice', 'password123')
    const out = await fetch(`${base()}/logout`, {
      method: 'POST',
      headers: { cookie: `wrapper_session=${cookie}` },
    })
    expect(out.status).toBe(200)
    const me = await fetch(`${base()}/api/auth/me`, { headers: { cookie: `wrapper_session=${cookie}` } })
    expect(me.status).toBe(401)
  })

  it('refuses cross-origin login POSTs', async () => {
    const res = await fetch(`${base()}/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'http://evil.example',
      },
      body: JSON.stringify({ username: 'alice', password: 'password123' }),
    })
    expect(res.status).toBe(403)
  })

  it.skipIf(!loginDistExists)('serves login page assets without authentication', async () => {
    const page = await fetch(`${base()}/login`, { headers: { accept: 'text/html' } })
    expect(page.status).toBe(200)
    const html = await page.text()
    const assetPath = /\/__wrapper\/assets\/[^"']+/.exec(html)?.[0]
    expect(assetPath, 'login page should reference /__wrapper assets').toBeDefined()
    const asset = await fetch(`${base()}${assetPath}`)
    expect(asset.status).toBe(200)
    expect(asset.headers.get('content-type')).toMatch(/javascript|css/)
  })

  it('recreates the bootstrap user when the name exists and invalidates old sessions', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'wrapper-bootstrap-'))
    const users = new UserStore(join(dir, 'users.json'))
    await users.create('alice', 'old-password-123')
    const sessions = new SessionStore(join(dir, 'sessions.json'))
    const oldToken = sessions.create('alice', 60_000)
    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: `http://127.0.0.1:${dshPort}`,
      WRAPPER_BOOTSTRAP_USER: 'alice',
      WRAPPER_BOOTSTRAP_PASSWORD: 'new-password-456',
    })
    const wrapper = createWrapperServer(config, { users, sessions })
    await new Promise<void>((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
    try {
      await vi.waitFor(async () => {
        expect(await users.verify('alice', 'new-password-456')).toBe(true)
      }, { timeout: 5000, interval: 50 })
      expect(await users.verify('alice', 'old-password-123')).toBe(false)
      expect(sessions.verify(oldToken)).toBeNull()
    } finally {
      wrapper.closeAllConnections()
      await new Promise<void>((resolve) => wrapper.close(() => resolve()))
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
