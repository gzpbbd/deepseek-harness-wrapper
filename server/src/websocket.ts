/**
 * WebSocket pass-through. The browser's upgrade request is replayed against
 * the upstream dsh server; on a 101 the two sockets are bridged so frames
 * flow in both directions unchanged. The auth gate plugs in here (M2).
 */

import http from 'node:http'
import type { Duplex } from 'node:stream'
import type { WrapperConfig } from './config.js'
import { upstreamRequestHeaders } from './proxy.js'

/**
 * Handle one browser upgrade request.
 * @param req - the browser upgrade request.
 * @param socket - the browser-side socket.
 * @param head - buffered bytes after the request head.
 * @param config - wrapper configuration.
 */
export function handleUpgrade(
  req: http.IncomingMessage,
  socket: Duplex,
  head: Buffer,
  config: WrapperConfig,
): void {
  tunnelWebSocket(req, socket, head, config)
}

/** Replay the upgrade against the upstream and bridge the sockets on 101. */
function tunnelWebSocket(
  req: http.IncomingMessage,
  socket: Duplex,
  head: Buffer,
  config: WrapperConfig,
): void {
  const target = config.target
  const headers = upstreamRequestHeaders(req, config)
  // upstreamRequestHeaders drops hop-by-hop headers; a WebSocket handshake
  // must carry its upgrade markers to the upstream.
  headers.upgrade = req.headers.upgrade
  headers.connection = req.headers.connection

  const upstream = http.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port === '' ? undefined : Number(target.port),
    method: req.method ?? 'GET',
    path: req.url,
    headers,
  })
  upstream.on('upgrade', (upstreamRes, upstreamSocket, upstreamHead) => {
    // Replay the 101 status line and headers verbatim, then bridge.
    const lines = [`HTTP/1.1 101 ${upstreamRes.statusMessage ?? 'Switching Protocols'}`]
    for (const [name, value] of Object.entries(upstreamRes.headers)) {
      lines.push(`${name}: ${Array.isArray(value) ? value.join(', ') : String(value)}`)
    }
    socket.write(`${lines.join('\r\n')}\r\n\r\n`)
    if (upstreamHead.length > 0) socket.write(upstreamHead)
    // A close or error on either side tears down the whole tunnel, so no
    // socket outlives its peer and server.close() is never blocked by it.
    const teardown = (): void => {
      socket.destroy()
      upstreamSocket.destroy()
    }
    socket.on('error', teardown)
    upstreamSocket.on('error', teardown)
    socket.on('close', teardown)
    upstreamSocket.on('close', teardown)
    socket.pipe(upstreamSocket)
    upstreamSocket.pipe(socket)
  })
  upstream.on('response', () => {
    // Upstream answered with a normal response instead of an upgrade, so the
    // path is not a WebSocket endpoint from its side. Close the browser side.
    socket.destroy()
  })
  upstream.on('error', () => socket.destroy())
  if (head.length > 0) upstream.write(head)
  upstream.end()
}
