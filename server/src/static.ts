/**
 * Static assets served by the wrapper itself under /__wrapper/* — the login
 * page build output, mobile.css and mobile.js. Filled in by M2/M3; the
 * placeholder 404 keeps the routing contract in place.
 */

import type { ServerResponse } from 'node:http'
import type { WrapperConfig } from './config.js'

/** URL prefix for wrapper-owned static assets. */
export const STATIC_PREFIX = '/__wrapper'

/** Whether a request path belongs to wrapper-owned static assets. */
export function isWrapperStaticPath(pathname: string): boolean {
  return pathname.startsWith(`${STATIC_PREFIX}/`)
}

/**
 * Serve one wrapper-owned static asset.
 * @param pathname - the request path under {@link STATIC_PREFIX}.
 * @param res - the browser response.
 * @param config - wrapper configuration.
 */
export function serveWrapperStatic(
  pathname: string,
  res: ServerResponse,
  config: WrapperConfig,
): void {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
  res.end('not found')
}
