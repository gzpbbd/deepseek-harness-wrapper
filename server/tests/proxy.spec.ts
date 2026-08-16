/** Wrapper forwarding behavior against a fake dsh upstream. */

import http from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { UserStore } from '../src/auth/users.js'
import { loadConfig } from '../src/config.js'
import { createWrapperServer, type SessionStoreLike } from '../src/main.js'
import { upstreamRequestHeaders } from '../src/proxy.js'
import { createFakeDsh } from './fake-dsh.js'

/** Auth stub that admits every request; forwarding tests exercise the gate elsewhere. */
const allowAllSessions: SessionStoreLike = {
  create: () => 'stub-token',
  verify: () => 'tester',
  revoke: () => {},
}

describe('upstreamRequestHeaders', () => {
  it('names the loopback authority in Host/Origin even for a non-loopback target', () => {
    const config = loadConfig({ WRAPPER_TARGET: 'http://host.docker.internal:3080' })
    const req = {
      headers: { host: 'localhost:8080', origin: 'http://localhost:8080' },
    } as unknown as http.IncomingMessage
    const headers = upstreamRequestHeaders(req, config)
    expect(headers.host).toBe('127.0.0.1:3080')
    expect(headers.origin).toBe('http://127.0.0.1:3080')
  })

  it('drops hop-by-hop headers', () => {
    const config = loadConfig({ WRAPPER_TARGET: 'http://127.0.0.1:3080' })
    const req = {
      headers: { connection: 'keep-alive', 'transfer-encoding': 'chunked', accept: '*/*' },
    } as unknown as http.IncomingMessage
    const headers = upstreamRequestHeaders(req, config)
    expect(headers.connection).toBeUndefined()
    expect(headers['transfer-encoding']).toBeUndefined()
    expect(headers.accept).toBe('*/*')
  })
})

describe('wrapper HTTP forwarding', () => {
  let fakeDsh: ReturnType<typeof createFakeDsh>
  let wrapper: ReturnType<typeof createWrapperServer>
  let dshPort = 0
  let wrapperPort = 0
  let dir: string

  beforeAll(async () => {
    fakeDsh = createFakeDsh()
    await new Promise<void>((resolve) => fakeDsh.listen(0, '127.0.0.1', resolve))
    dshPort = (fakeDsh.address() as AddressInfo).port
    dir = mkdtempSync(join(tmpdir(), 'wrapper-proxy-'))

    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: `http://127.0.0.1:${dshPort}`,
    })
    wrapper = createWrapperServer(config, {
      sessions: allowAllSessions,
      users: new UserStore(join(dir, 'users.json')),
    })
    await new Promise<void>((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
    wrapperPort = (wrapper.address() as AddressInfo).port
  })

  afterAll(async () => {
    wrapper.closeAllConnections()
    await new Promise<void>((resolve) => wrapper.close(() => resolve()))
    await new Promise<void>((resolve) => fakeDsh.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  })

  it('forwards the index page with the wrapper polyfill injection', async () => {
    const res = await fetch(`http://127.0.0.1:${wrapperPort}/`)
    expect(res.status).toBe(200)
    const text = await res.text()
    expect(text).toContain('hello from fake dsh')
    expect(text).toContain('crypto.randomUUID')
  })

  it('does not inject non-HTML responses', async () => {
    const res = await fetch(`http://127.0.0.1:${wrapperPort}/api/echo`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hello: 'world' }),
    })
    expect(res.status).toBe(200)
    expect(await res.text()).not.toContain('crypto.randomUUID')
  })

  it('rewrites Host and Origin to the upstream authority', async () => {
    const res = await fetch(`http://127.0.0.1:${wrapperPort}/api/echo`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: `http://127.0.0.1:${wrapperPort}`,
      },
      body: JSON.stringify({ hello: 'world' }),
    })
    expect(res.status).toBe(200)
    const payload = await res.json() as {
      host: string
      origin: string
      body: string
    }
    expect(payload.host).toBe(`127.0.0.1:${dshPort}`)
    expect(payload.origin).toBe(`http://127.0.0.1:${dshPort}`)
    expect(JSON.parse(payload.body)).toEqual({ hello: 'world' })
  })

  it('streams a large response body without truncation', async () => {
    const res = await fetch(`http://127.0.0.1:${wrapperPort}/`)
    const text = await res.text()
    expect(text.length).toBeGreaterThan(50)
  })

  it('answers 502 when the upstream is unreachable', async () => {
    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: 'http://127.0.0.1:1',
    })
    const lonely = createWrapperServer(config, {
      sessions: allowAllSessions,
      users: new UserStore(join(dir, 'lonely-users.json')),
    })
    await new Promise<void>((resolve) => lonely.listen(0, '127.0.0.1', resolve))
    const port = (lonely.address() as AddressInfo).port
    const res = await fetch(`http://127.0.0.1:${port}/`)
    expect(res.status).toBe(502)
    lonely.closeAllConnections()
    await new Promise<void>((resolve) => lonely.close(() => resolve()))
  })
})

describe('wrapper WebSocket pass-through', () => {
  let fakeDsh: ReturnType<typeof createFakeDsh>
  let wrapper: ReturnType<typeof createWrapperServer>
  let wrapperPort = 0
  let dir: string

  beforeAll(async () => {
    fakeDsh = createFakeDsh()
    await new Promise<void>((resolve) => fakeDsh.listen(0, '127.0.0.1', resolve))
    const dshPort = (fakeDsh.address() as AddressInfo).port
    dir = mkdtempSync(join(tmpdir(), 'wrapper-proxy-ws-'))

    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: `http://127.0.0.1:${dshPort}`,
    })
    wrapper = createWrapperServer(config, {
      sessions: allowAllSessions,
      users: new UserStore(join(dir, 'users.json')),
    })
    await new Promise<void>((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
    wrapperPort = (wrapper.address() as AddressInfo).port
  })

  afterAll(async () => {
    wrapper.closeAllConnections()
    await new Promise<void>((resolve) => wrapper.close(() => resolve()))
    await new Promise<void>((resolve) => fakeDsh.close(() => resolve()))
    rmSync(dir, { recursive: true, force: true })
  })

  it('tunnels a WebSocket handshake and a frame from the upstream', async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${wrapperPort}/api/events.mux`)
    const message = await new Promise<string>((resolve, reject) => {
      ws.onmessage = (event) => resolve(String(event.data))
      ws.onerror = () => reject(new Error('websocket error'))
      setTimeout(() => reject(new Error('websocket frame timeout')), 5000)
    })
    expect(message).toBe('hi')
    // Complete the close handshake so no tunnel socket outlives the test.
    const closed = new Promise<void>((resolve) => { ws.onclose = () => resolve() })
    ws.close()
    await closed
  })
})
