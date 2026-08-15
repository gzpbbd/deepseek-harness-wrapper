"""Browser check for the wrapper index.html polyfill injection.

Logs in through the wrapper, then asserts on the injected dsh page:
- crypto.randomUUID is polyfilled when the browser lacks it
- AbortSignal.timeout is polyfilled when the engine lacks it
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
        context = browser.new_context()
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

        # 1. crypto.randomUUID polyfilled and producing valid v4 UUIDs.
        state = page.evaluate("""() => {
            const fn = crypto.randomUUID;
            const sample = (typeof fn === 'function') ? fn() : null;
            return { isFunction: typeof fn === 'function', sample };
        }""")
        assert state["isFunction"], "crypto.randomUUID was not polyfilled"
        assert UUID_RE.match(state["sample"]), f"polyfilled UUID invalid: {state['sample']}"

        # 2. AbortSignal.timeout polyfilled and usable.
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
        assert abort["ok"], f"AbortSignal.timeout not usable: {abort}"

        # 3. The polyfill script is present in the page.
        has_polyfill = page.evaluate(
            "document.documentElement.outerHTML.includes('crypto.randomUUID')",
        )
        assert has_polyfill, "polyfill not present in the page"

        print(f"polyfillUuid={state['sample']} abortOk={abort['ok']}")
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
