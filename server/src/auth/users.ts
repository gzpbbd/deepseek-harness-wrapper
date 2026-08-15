/**
 * User store: a JSON file under the data directory holding scrypt-hashed
 * passwords. Node's built-in crypto.scrypt (CSPRNG salt, slow hash) means no
 * third-party dependency and no plaintext passwords on disk.
 */

import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCallback) as (password: string, salt: string, keylen: number) => Promise<Buffer>

/** One persisted user record. */
export interface UserRecord {
  /** Unique login name. */
  username: string
  /** Random salt, hex. */
  salt: string
  /** scrypt(password, salt) digest, hex. */
  hash: string
  /** ISO timestamp of account creation. */
  createdAt: string
}

const SALT_BYTES = 16
const HASH_BYTES = 32

/** Normalize a login name: trimmed, lowercase, non-empty. */
export function normalizeUsername(name: string): string {
  const normalized = name.trim().toLowerCase()
  if (normalized === '') throw new Error('username must not be empty')
  return normalized
}

/**
 * File-backed user store. In-memory state is authoritative; every mutation
 * republishes the whole file via atomic temp-write + rename.
 */
export class UserStore {
  private readonly users = new Map<string, UserRecord>()

  /** @param file - absolute path to users.json. */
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
    if (!Array.isArray(parsed)) throw new Error(`malformed user store: ${this.file}`)
    for (const entry of parsed) {
      const record = entry as Partial<UserRecord>
      if (typeof record.username !== 'string'
        || typeof record.salt !== 'string'
        || typeof record.hash !== 'string'
        || typeof record.createdAt !== 'string') {
        throw new Error(`malformed user record in ${this.file}`)
      }
      this.users.set(record.username, record as UserRecord)
    }
  }

  /** Atomically republish the store file (temp + rename), mode 0600. */
  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true })
    const payload = JSON.stringify([...this.users.values()], null, 2)
    const temp = `${this.file}.tmp`
    writeFileSync(temp, payload, { mode: 0o600 })
    renameSync(temp, this.file)
  }

  /**
   * Create a user with a scrypt-hashed password.
   * @param username - login name (normalized).
   * @param password - plaintext password, hashed before storage.
   */
  async create(username: string, password: string): Promise<void> {
    const name = normalizeUsername(username)
    if (password.length < 8) throw new Error('password must be at least 8 characters')
    if (this.users.has(name)) throw new Error(`user ${JSON.stringify(name)} already exists`)
    const salt = randomBytes(SALT_BYTES).toString('hex')
    const hash = (await scrypt(password, salt, HASH_BYTES)).toString('hex')
    this.users.set(name, { username: name, salt, hash, createdAt: new Date().toISOString() })
    this.save()
  }

  /**
   * Verify a password against a stored user. Constant-time comparison; a
   * missing user consumes a hash anyway so timing does not reveal existence.
   * @returns whether the credentials are valid.
   */
  async verify(username: string, password: string): Promise<boolean> {
    const name = normalizeUsername(username)
    const record = this.users.get(name)
    if (record === undefined) {
      await scrypt(password, randomBytes(SALT_BYTES).toString('hex'), HASH_BYTES)
      return false
    }
    const actual = Buffer.from(record.hash, 'hex')
    const expected = await scrypt(password, record.salt, HASH_BYTES)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  }

  /** Whether a user exists. */
  has(username: string): boolean {
    return this.users.has(normalizeUsername(username))
  }

  /** All user names, sorted. */
  list(): string[] {
    return [...this.users.keys()].sort()
  }

  /** Remove a user. Returns whether a user was removed. */
  remove(username: string): boolean {
    const name = normalizeUsername(username)
    const removed = this.users.delete(name)
    if (removed) this.save()
    return removed
  }
}
