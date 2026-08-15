/**
 * In-memory login rate limiter: per IP+username, five consecutive failures
 * lock the pair for 60 seconds. Deliberately process-local; distributed
 * deployments behind multiple wrapper processes would need a shared store.
 */

interface LockState {
  /** Consecutive failures so far. */
  fails: number
  /** Epoch ms until the lock releases; 0 while unlocked. */
  lockedUntil: number
}

const MAX_FAILS = 5
const LOCK_MS = 60_000

/** Key one limiter cell by remote address and login name. */
function key(ip: string, username: string): string {
  return `${ip}\u0000${username}`
}

/** Login attempt limiter. */
export class RateLimiter {
  private readonly cells = new Map<string, LockState>()

  /**
   * Whether an attempt from this ip+username is currently allowed.
   * @param ip - remote address.
   * @param username - attempted login name (raw, pre-normalization).
   */
  allow(ip: string, username: string): boolean {
    const cellKey = key(ip, username)
    const state = this.cells.get(cellKey)
    if (state === undefined || state.lockedUntil === 0) return true
    if (state.lockedUntil <= Date.now()) {
      this.cells.delete(cellKey)
      return true
    }
    return false
  }

  /** Record one failed attempt, locking the pair after the threshold. */
  fail(ip: string, username: string): void {
    const cellKey = key(ip, username)
    const state = this.cells.get(cellKey) ?? { fails: 0, lockedUntil: 0 }
    state.fails += 1
    if (state.fails >= MAX_FAILS) {
      state.lockedUntil = Date.now() + LOCK_MS
      state.fails = 0
    }
    this.cells.set(cellKey, state)
  }

  /** Clear the failure state after a successful login. */
  reset(ip: string, username: string): void {
    this.cells.delete(key(ip, username))
  }
}
