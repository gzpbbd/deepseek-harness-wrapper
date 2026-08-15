/**
 * index.html injection: API polyfills for older browsers, injected as a
 * synchronous inline script at the start of <head> so they run before the
 * dsh module bundle.
 */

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

/**
 * Build the injection block (the API polyfills).
 * @returns the HTML fragment to place at the start of <head>.
 */
export function buildInjection(): string {
  return API_POLYFILLS
}

/**
 * Inject the wrapper additions into a dsh index.html document.
 * @param html - the original document.
 * @returns the document with the injection at the start of <head>.
 */
export function injectIntoIndexHtml(html: string): string {
  const injection = buildInjection()
  if (html.includes('<head>')) return html.replace('<head>', `<head>${injection}`)
  return html.replace(/<html[^>]*>/i, (match) => `${match}${injection}`)
}
