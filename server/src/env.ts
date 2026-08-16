/**
 * Minimal .env loader: reads KEY=VALUE lines into process.env without
 * overwriting variables that are already set. Zero-dependency (the gateway
 * stays on Node built-ins).
 */

import { readFileSync } from 'node:fs'

/**
 * Load a .env file into process.env. Missing files are a no-op; existing
 * environment variables take precedence (standard dotenv semantics).
 * @param path - path to the .env file.
 */
export function loadDotEnv(path: string): void {
  let raw: string
  try {
    raw = readFileSync(path, 'utf8')
  } catch {
    return
  }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq <= 0) continue
    const key = trimmed.slice(0, eq).trim()
    if (key === '') continue
    let value = trimmed.slice(eq + 1).trim()
    if (value.length >= 2
      && ((value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith('\'') && value.endsWith('\'')))) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}
