/**
 * Wrapper entry: HTTP server, upgrade listener, and the request router.
 * Run directly with `node dist/main.js`; tests import createWrapperServer
 * without starting anything.
 */

import http from 'node:http'
import { fileURLToPath } from 'node:url'
import { loadConfig, type WrapperConfig } from './config.js'
import { handleRequest } from './proxy.js'
import { handleUpgrade } from './websocket.js'

/**
 * Build the wrapper HTTP server: request routing plus WebSocket upgrades.
 * @param config - wrapper configuration.
 * @returns a listening-ready server (not yet bound).
 */
export function createWrapperServer(config: WrapperConfig): http.Server {
  const server = http.createServer((req, res) => handleRequest(req, res, config))
  server.on('upgrade', (req, socket, head) => handleUpgrade(req, socket, head, config))
  return server
}

/** Start the wrapper with the resolved configuration. */
export function main(): void {
  const config = loadConfig()
  const server = createWrapperServer(config)
  server.on('error', (error) => {
    console.error(`wrapper failed: ${error.message}`)
    process.exitCode = 1
  })
  server.listen(config.port, config.bindHost, () => {
    console.log(`deepseek-harness-wrapper listening on http://${config.bindHost}:${config.port} -> ${config.target.origin}`)
  })
}

// Entry guard: only run when executed directly, not when imported by tests.
if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  main()
}
