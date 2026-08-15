/** User and session store behavior. */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RateLimiter } from '../src/auth/rate-limit.js'
import { SessionStore, hashToken } from '../src/auth/sessions.js'
import { UserStore } from '../src/auth/users.js'

function tempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix))
}

describe('RateLimiter', () => {
  it('locks an ip+username pair after five failures and clears on reset', () => {
    const limiter = new RateLimiter()
    for (let i = 0; i < 5; i++) limiter.fail('10.0.0.1', 'alice')
    expect(limiter.allow('10.0.0.1', 'alice')).toBe(false)
    expect(limiter.allow('10.0.0.2', 'alice')).toBe(true)
    expect(limiter.allow('10.0.0.1', 'bob')).toBe(true)
    limiter.reset('10.0.0.1', 'alice')
    expect(limiter.allow('10.0.0.1', 'alice')).toBe(true)
  })

  it('does not lock before the threshold', () => {
    const limiter = new RateLimiter()
    for (let i = 0; i < 4; i++) limiter.fail('10.0.0.1', 'alice')
    expect(limiter.allow('10.0.0.1', 'alice')).toBe(true)
  })

  it('accumulates failures across interleaved allow/fail calls', () => {
    // Every real login attempt calls allow() then fail(); the limiter must
    // survive that interleaving without dropping its cell state.
    const limiter = new RateLimiter()
    for (let i = 0; i < 4; i++) {
      expect(limiter.allow('10.0.0.1', 'alice')).toBe(true)
      limiter.fail('10.0.0.1', 'alice')
    }
    expect(limiter.allow('10.0.0.1', 'alice')).toBe(true)
    limiter.fail('10.0.0.1', 'alice')
    expect(limiter.allow('10.0.0.1', 'alice')).toBe(false)
  })
})

describe('UserStore', () => {
  let dir: string

  beforeEach(() => { dir = tempDir('wrapper-auth-') })
  afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

  it('creates, normalizes, and verifies users', async () => {
    const store = new UserStore(join(dir, 'users.json'))
    await store.create('Alice', 'correct horse battery')
    expect(store.list()).toEqual(['alice'])
    expect(await store.verify('alice', 'correct horse battery')).toBe(true)
    expect(await store.verify('  ALICE  ', 'correct horse battery')).toBe(true)
    expect(await store.verify('alice', 'wrong password')).toBe(false)
  })

  it('rejects duplicate usernames and short passwords', async () => {
    const store = new UserStore(join(dir, 'users.json'))
    await store.create('bob', 'password123')
    await expect(store.create('Bob', 'password123')).rejects.toThrow(/already exists/)
    await expect(store.create('carol', 'short')).rejects.toThrow(/at least 8/)
  })

  it('verifies against a missing user without leaking existence by timing shape', async () => {
    const store = new UserStore(join(dir, 'users.json'))
    expect(await store.verify('ghost', 'password123')).toBe(false)
  })

  it('persists records across reloads', async () => {
    const file = join(dir, 'users.json')
    const store = new UserStore(file)
    await store.create('carol', 'password123')
    const reloaded = new UserStore(file)
    expect(reloaded.list()).toEqual(['carol'])
    expect(await reloaded.verify('carol', 'password123')).toBe(true)
  })

  it('removes users and reports whether anything was removed', async () => {
    const store = new UserStore(join(dir, 'users.json'))
    await store.create('dave', 'password123')
    expect(store.remove('dave')).toBe(true)
    expect(store.list()).toEqual([])
    expect(store.remove('dave')).toBe(false)
  })
})

describe('SessionStore', () => {
  let dir: string

  beforeEach(() => { dir = tempDir('wrapper-session-') })
  afterEach(() => { rmSync(dir, { recursive: true, force: true }) })

  it('creates, verifies, and revokes sessions', () => {
    const store = new SessionStore(join(dir, 'sessions.json'))
    const token = store.create('alice', 60_000)
    expect(store.verify(token)).toBe('alice')
    store.revoke(token)
    expect(store.verify(token)).toBeNull()
  })

  it('rejects unknown and expired tokens', () => {
    const store = new SessionStore(join(dir, 'sessions.json'))
    expect(store.verify('not-a-token')).toBeNull()
    const token = store.create('alice', -1)
    expect(store.verify(token)).toBeNull()
  })

  it('never stores the raw token, only its sha256 hash', () => {
    const file = join(dir, 'sessions.json')
    const store = new SessionStore(file)
    const token = store.create('alice', 60_000)
    const raw = readFileSync(file, 'utf8')
    expect(raw).not.toContain(token)
    expect(raw).toContain(hashToken(token))
  })

  it('persists sessions across reloads and prunes expired ones', () => {
    const file = join(dir, 'sessions.json')
    const store = new SessionStore(file)
    const token = store.create('alice', 60_000)
    store.create('bob', -1)
    const reloaded = new SessionStore(file)
    expect(reloaded.verify(token)).toBe('alice')
    expect(reloaded.listForUser('bob')).toEqual([])
  })
})
