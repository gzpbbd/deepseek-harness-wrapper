"""Browser check for the wrapper index.html injection (M3).

Logs in through the wrapper, then asserts on the injected dsh page:
- the polyfill installs crypto.randomUUID when the browser lacks it
- the mobile style/runtime are present and the mobile class applies
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright

WRAPPER = os.environ.get("WRAPPER_URL", "http://127.0.0.1:8092")
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$")


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        context = browser.new_context(viewport={"width": 390, "height": 844})
        # Simulate an insecure origin lacking crypto.randomUUID and an older
        # engine lacking AbortSignal.timeout, before any page script.
        context.add_init_script("""try { delete Crypto.prototype.randomUUID } catch (e) {}
            try { delete AbortSignal.timeout } catch (e) {}""")
        page = context.new_page()

        page.goto(f"{WRAPPER}/login")
        page.wait_for_load_state("networkidle")
        page.fill('input[name="username"]', "e2e-user")
        page.fill('input[name="password"]', "e2e-pass-123")
        page.click('button[type="submit"]')
        page.wait_for_url(f"{WRAPPER}/", timeout=8000)
        page.wait_for_load_state("networkidle")
        page.wait_for_selector("#app-title", timeout=5000)
        print("URL=", page.url)
        print("HTML=", page.content()[:300].replace("\n", " "))

        # 1. polyfill installed and producing valid v4 UUIDs
        diag = page.evaluate("""() => {
            const scripts = Array.from(document.querySelectorAll('script')).map(s => s.textContent || '');
            let manual = null;
            let typeAfter = typeof crypto.randomUUID;
            if (typeAfter !== 'function') {
                try {
                    crypto.randomUUID = function () { return 'x'; };
                    typeAfter = typeof crypto.randomUUID;
                    manual = 'installed';
                } catch (e) {
                    manual = 'error:' + e.message;
                }
            }
            return {
                hasPolyfillScript: scripts.some(t => t.includes('crypto.randomUUID')),
                hasMobileScript: scripts.some(t => t.includes('dsh-wrapper-mobile')),
                manual,
                typeAfter,
            };
        }""")
        print("DIAG", diag)
        state = page.evaluate("""() => {
            const fn = crypto.randomUUID;
            const sample = (typeof fn === 'function') ? fn() : null;
            return { isFunction: typeof fn === 'function', sample };
        }""")
        assert state["isFunction"], "crypto.randomUUID was not polyfilled"
        assert UUID_RE.match(state["sample"]), f"polyfilled UUID invalid: {state['sample']}"

        # 1b. AbortSignal.timeout polyfilled after the init script deleted it.
        abort = page.evaluate("""() => {
            const fn = AbortSignal.timeout;
            if (typeof fn !== 'function') return { ok: false };
            try {
                const signal = fn(5000);
                return { ok: signal instanceof AbortSignal && typeof signal.aborted === 'boolean' };
            } catch (e) {
                return { ok: false, error: String(e) };
            }
        }""")
        print("ABORT", abort)
        assert abort["ok"], f"AbortSignal.timeout not usable: {abort}"

        # 2. injection present and mobile class applied (390px viewport)
        injected = page.evaluate("""() => {
            const styles = Array.from(document.querySelectorAll('style'))
                .map(s => s.textContent || '').join('\\n');
            return {
                hasMobileCss: styles.includes('dsh-wrapper-mobile'),
                hasPolyfill: document.documentElement.outerHTML.includes('crypto.randomUUID'),
                mobileClass: document.documentElement.classList.contains('dsh-wrapper-mobile'),
            };
        }""")
        print("INJECTED", injected)
        assert injected["hasMobileCss"], "mobile.css not injected"
        assert injected["hasPolyfill"], "polyfill not present in the page"
        assert injected["mobileClass"], "mobile class not applied on narrow viewport"

        page.screenshot(path="injected-mobile.png", full_page=True)
        print(f"polyfillUuid={state['sample']} mobileClass={injected['mobileClass']}")
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
