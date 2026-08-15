/**
 * Static assets served by the wrapper itself: the login SPA (built from web/
 * into server/static-dist) and later the injected mobile.css / mobile.js,
 * all under /__wrapper/*. The /login page is the SPA's index.html.
 */

import { readFileSync } from 'node:fs'
import type { ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

/** URL prefix for wrapper-owned static assets. */
export const STATIC_PREFIX = '/__wrapper'

/** Content types for the asset classes the wrapper ships. */
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

/**
 * The built login-page dist: server/static-dist, one level up from both the
 * compiled (server/dist/static.js) and source (server/src/static.ts) homes.
 */
function staticDistDir(): string {
  return fileURLToPath(new URL('../static-dist', import.meta.url))
}

/**
 * Resolve a request path under the dist root to a real file, refusing any
 * traversal outside it.
 * @param pathname - the request path (starting with {@link STATIC_PREFIX}).
 * @returns the resolved absolute file path, or null when outside the root.
 */
function resolveAsset(pathname: string): string | null {
  const root = staticDistDir()
  const relative = pathname.slice(STATIC_PREFIX.length + 1)
  const resolved = normalize(join(root, relative))
  if (resolved !== normalize(root) && !resolved.startsWith(`${normalize(root)}${sep}`)) return null
  return resolved
}

/** Whether a request path belongs to wrapper-owned static assets. */
export function isWrapperStaticPath(pathname: string): boolean {
  return pathname.startsWith(`${STATIC_PREFIX}/`)
}

/**
 * Serve one wrapper-owned static asset.
 * @param pathname - the request path under {@link STATIC_PREFIX}.
 * @param res - the browser response.
 */
export function serveWrapperStatic(pathname: string, res: ServerResponse): void {
  const asset = resolveAsset(pathname)
  if (asset === null) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
    res.end('forbidden')
    return
  }
  let body: Buffer
  try {
    body = readFileSync(asset)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'EISDIR') {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('not found')
      return
    }
    throw error
  }
  const type = MIME[extname(asset)] ?? 'application/octet-stream'
  res.writeHead(200, { 'content-type': type, 'content-length': body.length })
  res.end(body)
}

/**
 * Serve the login page: the SPA index from the built dist. A missing build
 * answers 503 with a build instruction (never a blank page).
 * @param res - the browser response.
 */
export function serveLoginPage(res: ServerResponse): void {
  let body: Buffer
  try {
    body = readFileSync(join(staticDistDir(), 'index.html'))
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('login page not built; run `pnpm run build` in the wrapper repo')
      return
    }
    throw error
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': body.length })
  res.end(body)
}
