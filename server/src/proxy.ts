/**
 * HTTP forwarding to the upstream DeepSeek Harness server.
 * The wrapper is a transparent middleman: request and response bodies pass
 * through untouched; only the Host/Origin headers are rewritten so dsh's
 * browser-trust fence (DNS-rebinding defense) accepts the hop.
 */

import http from 'node:http'
import type { WrapperConfig } from './config.js'

/** Headers that must not travel between hops (RFC 9110 hop-by-hop). */
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
])

/**
 * Build the upstream request headers from the browser's: drop hop-by-hop
 * headers and rewrite Host/Origin to the upstream target. The dsh trust fence
 * compares Origin against Host and refuses an unknown Host, so both must name
 * the upstream authority.
 * @param req - the browser request.
 * @param config - wrapper configuration carrying the upstream target.
 * @returns headers safe to send on the upstream hop.
 */
export function upstreamRequestHeaders(
  req: http.IncomingMessage,
  config: WrapperConfig,
): http.OutgoingHttpHeaders {
  const headers: http.OutgoingHttpHeaders = {}
  for (const [name, value] of Object.entries(req.headers)) {
    if (HOP_BY_HOP.has(name.toLowerCase())) continue
    headers[name] = value
  }
  headers.host = config.target.host
  const origin = req.headers.origin
  if (origin !== undefined) headers.origin = config.target.origin
  return headers
}

/**
 * Route one browser HTTP request. The auth gate plugs in here (M2); today
 * every request forwards to the upstream.
 * @param req - the browser request.
 * @param res - the browser response.
 * @param config - wrapper configuration.
 */
export function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: WrapperConfig,
): void {
  forwardHttp(req, res, config)
}

/** Copy upstream response headers minus hop-by-hop (writeHead rejects some). */
function upstreamResponseHeaders(upstreamRes: http.IncomingMessage): http.OutgoingHttpHeaders {
  const headers: http.OutgoingHttpHeaders = {}
  for (const [name, value] of Object.entries(upstreamRes.headers)) {
    if (HOP_BY_HOP.has(name.toLowerCase())) continue
    headers[name] = value
  }
  return headers
}

/** Stream one browser request to the upstream and its response back. */
function forwardHttp(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: WrapperConfig,
): void {
  const target = config.target
  const upstream = http.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port === '' ? undefined : Number(target.port),
    method: req.method,
    path: req.url,
    headers: upstreamRequestHeaders(req, config),
  }, (upstreamRes) => {
    res.writeHead(
      upstreamRes.statusCode ?? 502,
      upstreamRes.statusMessage ?? '',
      upstreamResponseHeaders(upstreamRes),
    )
    upstreamRes.pipe(res)
  })
  upstream.on('error', (error) => {
    if (res.headersSent) {
      res.destroy()
      return
    }
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' })
    res.end(`bad gateway: cannot reach upstream ${config.target.origin}: ${error.message}`)
  })
  req.on('error', () => upstream.destroy())
  req.pipe(upstream)
}
