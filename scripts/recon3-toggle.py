"""Find the sidebar collapse toggle: click each small sidebar button and
watch for data-sidebar-collapsed reappearing on the frame."""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3080"


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(URL)
        page.wait_for_load_state("load")
        page.wait_for_timeout(4000)

        # Open the sidebar via the rail toggle.
        page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            const btn = frame && frame.children[0].querySelector('button');
            if (btn) btn.click();
        }""")
        page.wait_for_timeout(600)

        result = page.evaluate("""async () => {
            const frame = () => document.querySelector('div[data-details-collapsed]');
            const col = frame() ? frame().children[0] : null;
            if (!col) return [{ error: 'no sidebar column' }];
            const out = [];
            const buttons = Array.from(col.querySelectorAll('button'))
                .filter(b => b.getBoundingClientRect().width > 0);
            for (let i = 0; i < buttons.length; i++) {
                const b = buttons[i];
                const label = b.getAttribute('aria-label') || b.getAttribute('title') || '';
                b.click();
                await new Promise(r => setTimeout(r, 300));
                const f = document.querySelector('[data-sidebar-collapsed]');
                out.push({ i, label, collapsedAfter: f !== null });
                // Re-open if this click collapsed it.
                if (f !== null) {
                    const rail = f.children[0].querySelector('button');
                    if (rail) rail.click();
                    await new Promise(r => setTimeout(r, 300));
                }
            }
            return out;
        }""")
        for row in result:
            print(row)
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
