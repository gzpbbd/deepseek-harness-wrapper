/**
 * index.html injection: the wrapper's additions to the dsh SPA entry — the
 * crypto.randomUUID polyfill (insecure HTTP origins only), the mobile CSS,
 * and the mobile runtime script. The polyfill is a synchronous inline script
 * so it runs before the dsh module bundle; the style applies early to avoid
 * flash; the runtime script observes the DOM and waits for the dsh shell.
 */

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Polyfills installed only when the browser lacks the API. */
const API_POLYFILLS = `<script>
/* deepseek-harness-wrapper: API polyfills for older browsers —
   crypto.randomUUID (insecure origins) and AbortSignal.timeout (pre-2022
   engines). Each installs only when the native API is missing. */
(function () {
  if (typeof crypto === 'object' && typeof crypto.randomUUID !== 'function') {
    crypto.randomUUID = function () {
      var b = crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      var h = Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); });
      return h[0]+h[1]+h[2]+h[3]+'-'+h[4]+h[5]+'-'+h[6]+h[7]+'-'+h[8]+h[9]+'-'+h[10]+h[11]+h[12]+h[13]+h[14]+h[15];
    };
  }
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout !== 'function') {
    AbortSignal.timeout = function (ms) {
      var ctrl = new AbortController();
      var timer = setTimeout(function () {
        ctrl.abort(new DOMException('TimeoutError', 'TimeoutError'));
      }, ms);
      if (typeof ctrl.signal.addEventListener === 'function') {
        ctrl.signal.addEventListener('abort', function () { clearTimeout(timer); });
      }
      return ctrl.signal;
    };
  }
})();
<\/script>`

/** Read one wrapper-owned injected asset (mobile.css / mobile.js). */
function readInjectedAsset(name: string): string {
  return readFileSync(fileURLToPath(new URL(`../static-assets/${name}`, import.meta.url)), 'utf8')
}

/**
 * Build the injection block: API polyfills always; the mobile style and
 * runtime only when enabled.
 * @param includeMobile - whether to include the mobile adaptation assets.
 * @returns the HTML fragment to place at the start of <head>.
 */
export function buildInjection(includeMobile: boolean): string {
  if (!includeMobile) return API_POLYFILLS
  const css = readInjectedAsset('mobile.css')
  const js = readInjectedAsset('mobile.js')
  return `${API_POLYFILLS}\n<style>\n${css}\n</style>\n<script>\n${js}\n<\/script>`
}

/**
 * Inject the wrapper additions into a dsh index.html document.
 * @param html - the original document.
 * @param includeMobile - whether to include the mobile adaptation assets.
 * @returns the document with the injection at the start of <head>.
 */
export function injectIntoIndexHtml(html: string, includeMobile = true): string {
  const injection = buildInjection(includeMobile)
  if (html.includes('<head>')) return html.replace('<head>', `<head>${injection}`)
  return html.replace(/<html[^>]*>/i, (match) => `${match}${injection}`)
}
