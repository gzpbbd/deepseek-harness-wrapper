/** .env loader behavior. */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadDotEnv } from '../src/env.js'

const KEYS = ['A', 'B']

describe('loadDotEnv', () => {
  let dir: string
  const prior: Record<string, string | undefined> = {}

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'wrapper-env-'))
    for (const key of KEYS) prior[key] = process.env[key]
  })

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
    for (const key of KEYS) {
      if (prior[key] === undefined) delete process.env[key]
      else process.env[key] = prior[key]
    }
  })

  it('parses KEY=VALUE lines and ignores comments and blanks', () => {
    writeFileSync(join(dir, '.env'), 'A=1\n\n# comment\nB=two\n')
    loadDotEnv(join(dir, '.env'))
    expect(process.env.A).toBe('1')
    expect(process.env.B).toBe('two')
  })

  it('strips surrounding quotes', () => {
    writeFileSync(join(dir, '.env'), "A=\"hello world\"\nB='plain'\n")
    loadDotEnv(join(dir, '.env'))
    expect(process.env.A).toBe('hello world')
    expect(process.env.B).toBe('plain')
  })

  it('does not overwrite existing environment variables', () => {
    process.env.A = 'already-set'
    writeFileSync(join(dir, '.env'), 'A=from-file\n')
    loadDotEnv(join(dir, '.env'))
    expect(process.env.A).toBe('already-set')
  })

  it('is a no-op when the file is missing', () => {
    expect(() => loadDotEnv(join(dir, 'missing.env'))).not.toThrow()
  })
})
