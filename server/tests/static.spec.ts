/** Wrapper-owned static asset serving (login SPA dist). */

import type { ServerResponse } from 'node:http'
import { describe, expect, it } from 'vitest'
import { serveWrapperStatic } from '../src/static.js'

/** Minimal ServerResponse stand-in recording status and body. */
function stubRes(): { res: ServerResponse; calls: { status: number; body: string }[] } {
  const calls: { status: number; body: string }[] = []
  const res = {
    writeHead(status: number): void {
      calls.push({ status, body: '' })
    },
    end(body?: unknown): void {
      if (calls.length > 0) calls[calls.length - 1]!.body = String(body)
    },
  }
  return { res: res as unknown as ServerResponse, calls }
}

describe('wrapper static assets', () => {
  it('refuses traversal outside the dist root', () => {
    const { res, calls } = stubRes()
    serveWrapperStatic('/__wrapper/../../package.json', res)
    expect(calls[0]?.status).toBe(403)
  })

  it('answers 404 for an unknown asset', () => {
    const { res, calls } = stubRes()
    serveWrapperStatic('/__wrapper/definitely-missing.js', res)
    expect(calls[0]?.status).toBe(404)
  })
})
