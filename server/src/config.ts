/** Wrapper runtime configuration loaded from environment variables. */

/** One resolved wrapper configuration. */
export interface WrapperConfig {
  /** Gateway listen port. */
  port: number
  /** Gateway bind host. */
  bindHost: string
  /** Upstream DeepSeek Harness origin (scheme://host:port). */
  target: URL
  /** Directory holding users.json and sessions.json. */
  dataDir: string
  /** Session lifetime in milliseconds. */
  sessionTtlMs: number
  /** Whether to inject the mobile CSS/JS into dsh pages (polyfills always inject). */
  injectMobile: boolean
  /** Bootstrap user name auto-created at startup when absent. */
  bootstrapUser?: string
  /** Bootstrap password; hashed with scrypt before persistence. */
  bootstrapPassword?: string
}

const DEFAULT_PORT = 8080
const DEFAULT_BIND_HOST = '0.0.0.0'
const DEFAULT_TARGET = 'http://127.0.0.1:3080'
const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Resolve the wrapper configuration from environment variables, applying
 * defaults. Misconfigurations fail loud with a message naming the variable.
 * @param env - environment snapshot (defaults to process.env).
 * @returns the resolved configuration.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): WrapperConfig {
  const portRaw = env.WRAPPER_PORT ?? String(DEFAULT_PORT)
  const port = Number(portRaw)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`WRAPPER_PORT must be a port number, got ${JSON.stringify(portRaw)}`)
  }

  const targetRaw = env.WRAPPER_TARGET ?? DEFAULT_TARGET
  let target: URL
  try {
    target = new URL(targetRaw)
  } catch {
    throw new Error(`WRAPPER_TARGET must be a valid URL, got ${JSON.stringify(targetRaw)}`)
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new Error(`WRAPPER_TARGET must be an http(s) URL, got ${JSON.stringify(targetRaw)}`)
  }

  const sessionTtlRaw = env.WRAPPER_SESSION_TTL_MS ?? String(DEFAULT_SESSION_TTL_MS)
  const sessionTtlMs = Number(sessionTtlRaw)
  if (!Number.isFinite(sessionTtlMs) || sessionTtlMs <= 0) {
    throw new Error(`WRAPPER_SESSION_TTL_MS must be a positive number, got ${JSON.stringify(sessionTtlRaw)}`)
  }

  const bootstrapUser = env.WRAPPER_BOOTSTRAP_USER
  const bootstrapPassword = env.WRAPPER_BOOTSTRAP_PASSWORD
  if ((bootstrapUser === undefined) !== (bootstrapPassword === undefined)) {
    throw new Error('WRAPPER_BOOTSTRAP_USER and WRAPPER_BOOTSTRAP_PASSWORD must be set together')
  }

  return {
    port,
    bindHost: env.WRAPPER_BIND_HOST ?? DEFAULT_BIND_HOST,
    target,
    dataDir: env.WRAPPER_DATA_DIR ?? 'data',
    sessionTtlMs,
    injectMobile: env.WRAPPER_INJECT_MOBILE !== '0',
    ...(bootstrapUser !== undefined && bootstrapPassword !== undefined
      ? { bootstrapUser, bootstrapPassword }
      : {}),
  }
}
