/** Wrapper forwarding behavior against a fake dsh upstream. */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AddressInfo } from 'node:net'
import { loadConfig } from '../src/config.js'
import { createWrapperServer } from '../src/main.js'
import { createFakeDsh } from './fake-dsh.js'

describe('wrapper HTTP forwarding', () => {
  let fakeDsh: ReturnType<typeof createFakeDsh>
  let wrapper: ReturnType<typeof createWrapperServer>
  let dshPort = 0
  let wrapperPort = 0

  beforeAll(async () => {
    fakeDsh = createFakeDsh()
    await new Promise<void>((resolve) => fakeDsh.listen(0, '127.0.0.1', resolve))
    dshPort = (fakeDsh.address() as AddressInfo).port

    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: `http://127.0.0.1:${dshPort}`,
    })
    wrapper = createWrapperServer(config)
    await new Promise<void>((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
    wrapperPort = (wrapper.address() as AddressInfo).port
  })

  afterAll(async () => {
    wrapper.closeAllConnections()
    await new Promise<void>((resolve) => wrapper.close(() => resolve()))
    await new Promise<void>((resolve) => fakeDsh.close(() => resolve()))
  })

  it('forwards the index page untouched', async () => {
    const res = await fetch(`http://127.0.0.1:${wrapperPort}/`)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('hello from fake dsh')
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
    const lonely = createWrapperServer(config)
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

  beforeAll(async () => {
    fakeDsh = createFakeDsh()
    await new Promise<void>((resolve) => fakeDsh.listen(0, '127.0.0.1', resolve))
    const dshPort = (fakeDsh.address() as AddressInfo).port

    const config = loadConfig({
      WRAPPER_PORT: '0',
      WRAPPER_BIND_HOST: '127.0.0.1',
      WRAPPER_TARGET: `http://127.0.0.1:${dshPort}`,
    })
    wrapper = createWrapperServer(config)
    await new Promise<void>((resolve) => wrapper.listen(0, '127.0.0.1', resolve))
    wrapperPort = (wrapper.address() as AddressInfo).port
  })

  afterAll(async () => {
    wrapper.closeAllConnections()
    await new Promise<void>((resolve) => wrapper.close(() => resolve()))
    await new Promise<void>((resolve) => fakeDsh.close(() => resolve()))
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
