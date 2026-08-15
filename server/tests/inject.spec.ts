/** index.html injection behavior. */

import { describe, expect, it } from 'vitest'
import { buildInjection, injectIntoIndexHtml } from '../src/inject.js'

describe('injectIntoIndexHtml', () => {
  it('inserts polyfill, style, and runtime script at the start of <head>', () => {
    const html = '<!doctype html><html><head><title>dsh</title></head><body></body></html>'
    const injected = injectIntoIndexHtml(html)
    expect(injected).toContain('crypto.randomUUID')
    expect(injected).toContain('dsh-wrapper-mobile')
    // Injection lands right after <head>, before the original title.
    expect(injected.indexOf('<head>')).toBeLessThan(injected.indexOf('randomUUID'))
    expect(injected.indexOf('<title>')).toBeGreaterThan(injected.indexOf('</script>'))
  })

  it('falls back to after <html> when no <head> exists', () => {
    const html = '<html><body>bare</body></html>'
    const injected = injectIntoIndexHtml(html)
    expect(injected.indexOf('crypto.randomUUID')).toBeGreaterThan(injected.indexOf('<html>'))
  })

  it('builds an injection that only installs polyfills when the API is missing', () => {
    const injection = buildInjection(true)
    expect(injection).toContain('typeof crypto.randomUUID !== \'function\'')
    expect(injection).toContain('getRandomValues')
    expect(injection).toContain('typeof AbortSignal.timeout !== \'function\'')
    expect(injection).toContain('DOMException(\'TimeoutError\'')
  })

  it('omits mobile assets but keeps polyfills when disabled', () => {
    const injection = buildInjection(false)
    expect(injection).toContain('crypto.randomUUID')
    expect(injection).not.toContain('dsh-wrapper-mobile')
    const html = '<!doctype html><html><head><title>dsh</title></head><body></body></html>'
    expect(injectIntoIndexHtml(html, false)).not.toContain('dsh-wrapper-mobile')
  })
})
