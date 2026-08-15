/**
 * Self-contained e2e probe: starts a fake backend and the wrapper in one
 * process (ports auto-assigned, no port collisions), then exercises login
 * and asserts the index.html injection. Requires built server artifacts.
 *
 * Usage: node scripts/e2e-probe.mjs
 */
import { mkdtempSync, rmSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { SessionStore } from '../server/dist/auth/sessions.js'
import { UserStore } from '../server/dist/auth/users.js'
import { loadConfig } from '../server/dist/config.js'
import { createWrapperServer } from '../server/dist/main.js'

const dir = mkdtempSync(join(tmpdir(), 'wrapper-e2e-'))

try {
  const fake = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
    if (pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Fake DSH</title></head><body><h1 id="app-title">Fake DSH Home</h1></body></html>')
      return
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ ok: true, path: pathname }))
  })
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve))
  const fakePort = fake.address().port

  const users = new UserStore(join(dir, 'users.json'))
  const sessions = new SessionStore(join(dir, 'sessions.json'))
  await users.create('e2e-user', 'e2e-pass-123')
  const config = loadConfig({
    WRAPPER_PORT: '0',
    WRAPPER_BIND_HOST: '127.0.0.1',
    WRAPPER_TARGET: `http://127.0.0.1:${fakePort}`,
  })
  const wrapper = createWrapperServer(config, { users, sessions })
  await new Promise((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
  const wrapPort = wrapper.address().port

  const login = await fetch(`http://127.0.0.1:${wrapPort}/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'e2e-user', password: 'e2e-pass-123' }),
  })
  const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? ''
  const home = await fetch(`http://127.0.0.1:${wrapPort}/`, { headers: { cookie } })
  const text = await home.text()
  const ok = login.status === 200
    && home.status === 200
    && text.includes('crypto.randomUUID')
    && text.includes('dsh-wrapper-mobile')
    && text.includes('Fake DSH Home')
  console.log(`login=${login.status} home=${home.status} injected=${text.includes('crypto.randomUUID')} mobileCss=${text.includes('dsh-wrapper-mobile')}`)
  if (!ok) process.exitCode = 1

  wrapper.closeAllConnections()
  await new Promise((resolve) => wrapper.close(() => resolve()))
  fake.closeAllConnections()
  await new Promise((resolve) => fake.close(() => resolve()))
} finally {
  rmSync(dir, { recursive: true, force: true })
}
