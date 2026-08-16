/**
 * Session store: opaque random tokens handed to browsers as cookies, stored
 * only as sha256 hashes so a leaked sessions.json cannot be replayed.
 */

import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

/** One persisted session record. */
export interface SessionRecord {
  /** sha256 hex of the raw token. */
  tokenHash: string
  /** Owning user name. */
  username: string
  /** Epoch milliseconds after which the session is invalid. */
  expiresAt: number
  /** ISO timestamp of creation. */
  createdAt: string
}

const TOKEN_BYTES = 32

/** Hash a raw token for storage and lookup. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/**
 * File-backed session store. Expired sessions are pruned lazily on every
 * mutation and read; the file is republished atomically on change.
 */
export class SessionStore {
  private readonly sessions = new Map<string, SessionRecord>()

  /** @param file - absolute path to sessions.json. */
  constructor(private readonly file: string) {
    this.load()
  }

  /** Read the file if present; a missing file is an empty store. */
  private load(): void {
    let raw: string
    try {
      raw = readFileSync(this.file, 'utf8')
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code === 'ENOENT') return
      throw error
    }
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) throw new Error(`malformed session store: ${this.file}`)
    for (const entry of parsed) {
      const record = entry as Partial<SessionRecord>
      if (typeof record.tokenHash !== 'string'
        || typeof record.username !== 'string'
        || typeof record.expiresAt !== 'number'
        || typeof record.createdAt !== 'string') {
        throw new Error(`malformed session record in ${this.file}`)
      }
      this.sessions.set(record.tokenHash, record as SessionRecord)
    }
    this.prune()
  }

  /** Atomically republish the store file (temp + rename), mode 0600. */
  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true })
    const payload = JSON.stringify([...this.sessions.values()], null, 2)
    const temp = `${this.file}.tmp`
    writeFileSync(temp, payload, { mode: 0o600 })
    renameSync(temp, this.file)
  }

  /** Drop expired sessions and persist when anything was removed. */
  private prune(): void {
    const now = Date.now()
    let changed = false
    for (const [tokenHash, record] of this.sessions) {
      if (record.expiresAt <= now) {
        this.sessions.delete(tokenHash)
        changed = true
      }
    }
    if (changed) this.save()
  }

  /**
   * Create a session and persist it.
   * @param username - owning user.
   * @param ttlMs - session lifetime.
   * @returns the raw token to place in the cookie.
   */
  create(username: string, ttlMs: number): string {
    this.prune()
    const token = randomBytes(TOKEN_BYTES).toString('base64url')
    const now = Date.now()
    this.sessions.set(hashToken(token), {
      tokenHash: hashToken(token),
      username,
      expiresAt: now + ttlMs,
      createdAt: new Date(now).toISOString(),
    })
    this.save()
    return token
  }

  /**
   * Resolve a raw token to its owning user, or null when unknown/expired.
   * @param token - the raw cookie value.
   * @returns the owning user name or null.
   */
  verify(token: string | undefined): string | null {
    if (token === undefined || token === '') return null
    this.prune()
    const record = this.sessions.get(hashToken(token))
    if (record === undefined) return null
    return record.username
  }

  /** Revoke a session (logout). Idempotent. */
  revoke(token: string | undefined): void {
    if (token === undefined || token === '') return
    const tokenHash = hashToken(token)
    if (this.sessions.delete(tokenHash)) this.save()
  }

  /**
   * Revoke every session belonging to one user (used when a bootstrap
   * account is recreated with a new password).
   * @param username - normalized user name.
   */
  revokeAllForUser(username: string): void {
    let changed = false
    for (const [tokenHash, record] of this.sessions) {
      if (record.username === username) {
        this.sessions.delete(tokenHash)
        changed = true
      }
    }
    if (changed) this.save()
  }

  /** All sessions for one user (used by the CLI). */
  listForUser(username: string): SessionRecord[] {
    return [...this.sessions.values()].filter(record => record.username === username)
  }
}
