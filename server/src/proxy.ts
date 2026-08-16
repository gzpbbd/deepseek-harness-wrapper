/**
 * HTTP forwarding to the upstream DeepSeek Harness server.
 * The wrapper is a transparent middleman: request and response bodies pass
 * through untouched; only the Host/Origin headers are rewritten so dsh's
 * browser-trust fence (DNS-rebinding defense) accepts the hop. The SPA entry
 * (index.html) is buffered and gets the wrapper injection (polyfill + mobile
 * adaptation) before being returned.
 */

import http from 'node:http'
import type { WrapperConfig } from './config.js'
import { injectIntoIndexHtml } from './inject.js'

/** Headers that must not travel between hops (RFC 9110 hop-by-hop). */
const HOP_BY_HOP = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
])

/** Upper bound for the buffered index.html (the SPA entry is tiny). */
const MAX_INDEX_BYTES = 2 * 1024 * 1024

/**
 * Build the upstream request headers from the browser's: drop hop-by-hop
 * headers and rewrite Host/Origin to the loopback authority dsh trusts.
 * dsh's browser-trust fence accepts loopback hosts only, so the headers name
 * 127.0.0.1 (with the target's port) regardless of how the target is
 * addressed (e.g. `host.docker.internal` in a container); only the TCP
 * connection uses the target hostname.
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
  const port = config.target.port !== ''
    ? config.target.port
    : config.target.protocol === 'https:' ? '443' : '80'
  const authority = `127.0.0.1:${port}`
  headers.host = authority
  const origin = req.headers.origin
  if (origin !== undefined) headers.origin = `${config.target.protocol}//${authority}`
  return headers
}

/** Whether this request asks for the SPA entry document. */
export function isIndexRequest(req: http.IncomingMessage): boolean {
  const pathname = new URL(req.url ?? '/', 'http://localhost').pathname
  return pathname === '/' || pathname === '/index.html'
}

/**
 * Route one browser HTTP request. The auth gate runs before this (M2); the
 * SPA entry is buffered and injected, everything else streams through.
 * @param req - the browser request.
 * @param res - the browser response.
 * @param config - wrapper configuration.
 */
export function handleRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: WrapperConfig,
): void {
  forwardHttp(req, res, config, isIndexRequest(req) ? injectIntoIndexHtml : undefined)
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

/**
 * Stream one browser request to the upstream and its response back. When a
 * transform is supplied and the upstream answered a 200 text/html document,
 * the body is buffered, transformed, and returned with a corrected
 * content-length; otherwise the response streams through untouched.
 */
function forwardHttp(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: WrapperConfig,
  transform?: (html: string) => string,
): void {
  const target = config.target
  const headers = upstreamRequestHeaders(req, config)
  if (transform !== undefined) delete headers['accept-encoding']

  const upstream = http.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port === '' ? undefined : Number(target.port),
    method: req.method,
    path: req.url,
    headers,
  }, (upstreamRes) => {
    const status = upstreamRes.statusCode ?? 502
    const contentType = upstreamRes.headers['content-type'] ?? ''
    if (transform !== undefined && status === 200 && contentType.includes('text/html')) {
      const chunks: Buffer[] = []
      let total = 0
      upstreamRes.on('data', (chunk: Buffer) => {
        total += chunk.length
        if (total > MAX_INDEX_BYTES) {
          // Oversized "index" is not the SPA entry; fall back to streaming.
          upstreamRes.destroy()
          res.destroy()
          return
        }
        chunks.push(chunk)
      })
      upstreamRes.on('end', () => {
        const body = Buffer.from(transform(Buffer.concat(chunks).toString('utf8')), 'utf8')
        const outHeaders = upstreamResponseHeaders(upstreamRes)
        delete outHeaders['content-length']
        outHeaders['content-length'] = String(body.length)
        res.writeHead(status, upstreamRes.statusMessage ?? '', outHeaders)
        res.end(body)
      })
      return
    }
    res.writeHead(status, upstreamRes.statusMessage ?? '', upstreamResponseHeaders(upstreamRes))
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
