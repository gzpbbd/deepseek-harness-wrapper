"""Browser check for the wrapper login flow (run via scripts/with_server.py).

Expects the wrapper on :8092 fronting a fake backend on :8093, with the
bootstrap user e2e-user / e2e-pass-123 configured. Exercises the mobile
viewport: login page renders, credentials log in, navigation lands on the
fake dsh home.
"""
import os
import sys
from playwright.sync_api import sync_playwright

WRAPPER = os.environ.get("WRAPPER_URL", "http://127.0.0.1:8092")


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        console_errors = []
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)

        page.goto(f"{WRAPPER}/login")
        page.wait_for_load_state("networkidle")
        assert page.locator('input[name="username"]').count() == 1, "login form not rendered"
        page.screenshot(path="login-page.png", full_page=True)

        page.fill('input[name="username"]', "e2e-user")
        page.fill('input[name="password"]', "e2e-pass-123")
        page.click('button[type="submit"]')

        page.wait_for_url(f"{WRAPPER}/", timeout=8000)
        page.wait_for_load_state("networkidle")
        page.wait_for_selector("#app-title", timeout=5000)
        title = page.locator("#app-title").inner_text()
        assert title == "Fake DSH Home", f"unexpected home title: {title!r}"
        page.screenshot(path="after-login.png", full_page=True)

        blocking = [e for e in console_errors if "401" not in e]
        print(f"consoleErrors={len(blocking)} homeTitle={title}")
        browser.close()
        return 0 if not blocking else 1


if __name__ == "__main__":
    sys.exit(main())
