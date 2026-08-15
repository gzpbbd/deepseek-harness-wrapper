"""Reproduce the workspace directory picker flow (browse) at desktop and
mobile viewports, capturing console errors and the picker dialog state.
"""
import os
import sys
from playwright.sync_api import sync_playwright

WRAPPER = os.environ.get("WRAPPER_URL", "http://127.0.0.1:8096")


def run(browser, viewport):
    context = browser.new_context(viewport=viewport)
    page = context.new_page()
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))

    page.goto(f"{WRAPPER}/login")
    page.wait_for_load_state("networkidle")
    page.fill('input[name="username"]', "e2e-user")
    page.fill('input[name="password"]', "e2e-pass-123")
    page.click('button[type="submit"]')
    page.wait_for_url(f"{WRAPPER}/", timeout=10000)
    page.wait_for_timeout(5000)

    # Diagnose what rendered, then click the workspace selector.
    buttons = page.evaluate("""() => {
        const out = [];
        document.querySelectorAll('button').forEach(b => {
            const t = (b.textContent || '').trim().slice(0, 30);
            if (t) out.push(t);
        });
        return out.slice(0, 25);
    }""")
    print(f"[{viewport}] buttons={buttons}")
    try:
        page.get_by_text("选择工作区", exact=False).first.click(timeout=8000)
    except Exception as exc:
        print(f"[{viewport}] workspace selector click failed: {exc}")
        page.screenshot(path=f"ws-{viewport[0]}-no-click.png")
        context.close()
        return

    page.wait_for_timeout(2000)
    dialog = page.get_by_text("选择工作区目录")
    print(f"[{viewport}] dialogVisible={dialog.count() > 0}")
    dialog_text = page.evaluate("""() => {
        const dlg = Array.from(document.querySelectorAll('[role=dialog], [role=alertdialog]'))
            .map(d => d.textContent || '')[0] || '';
        return dlg.slice(0, 200);
    }""")
    print(f"[{viewport}] dialogText={dialog_text!r}")
    print(f"[{viewport}] consoleErrors={errors[:5]}")
    page.screenshot(path=f"ws-{viewport[0]}.png")
    context.close()


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        run(browser, {"width": 1280, "height": 800})
        run(browser, {"width": 375, "height": 667})
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
