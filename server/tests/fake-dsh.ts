/**
 * Minimal fake upstream standing in for dsh during wrapper tests: serves an
 * index page, echoes request facts at /api/echo, and completes one WebSocket
 * handshake at /api/events.mux followed by a single 'hi' text frame.
 */

import { createHash } from 'node:crypto'
import http from 'node:http'

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'

/** Build the fake dsh HTTP + WebSocket server. */
export function createFakeDsh(): http.Server {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>fake dsh</title></head><body>hello from fake dsh</body></html>')
      return
    }
    if (url.pathname === '/api/echo') {
      let body = ''
      req.setEncoding('utf8')
      req.on('data', (chunk: string) => { body += chunk })
      req.on('end', () => {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ method: req.method, host: req.headers.host, origin: req.headers.origin, body }))
      })
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('not found')
  })

  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (url.pathname !== '/api/events.mux') {
      socket.destroy()
      return
    }
    const key = req.headers['sec-websocket-key']
    if (typeof key !== 'string') {
      socket.destroy()
      return
    }
    const accept = createHash('sha1').update(`${key}${WS_GUID}`).digest('base64')
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n'
      + 'Upgrade: websocket\r\n'
      + 'Connection: Upgrade\r\n'
      + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
    )
    // One text frame: FIN + opcode 1, payload length 2, bytes 'hi'.
    socket.write(Buffer.from([0x81, 0x02, 0x68, 0x69]))
    // Parse incoming frames just far enough to answer a close frame (opcode 8)
    // with one of our own, so clients complete a clean WebSocket shutdown.
    let received = Buffer.alloc(0)
    socket.on('data', (chunk: Buffer) => {
      received = Buffer.concat([received, chunk])
      let offset = 0
      while (received.length - offset >= 2) {
        const b0 = received[offset] ?? 0
        const b1 = received[offset + 1] ?? 0
        const opcode = b0 & 0x0f
        let len = b1 & 0x7f
        let headerLen = 2
        if (len === 126) {
          if (received.length - offset < 4) break
          len = received.readUInt16BE(offset + 2)
          headerLen = 4
        } else if (len === 127) {
          if (received.length - offset < 10) break
          len = Number(received.readBigUInt64BE(offset + 2))
          headerLen = 10
        }
        const maskLen = (b1 & 0x80) !== 0 ? 4 : 0
        const total = headerLen + maskLen + len
        if (received.length - offset < total) break
        if (opcode === 0x8) {
          socket.write(Buffer.from([0x88, 0x00]))
          socket.end()
          return
        }
        offset += total
      }
      received = offset > 0 ? received.subarray(offset) : received
    })
  })

  return server
}
