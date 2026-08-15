"""Browser check for the M4 mobile adaptation against the real dsh page.

Logs in through the wrapper (WRAPPER_URL), then on a 390px viewport asserts:
- the sidebar rail is hidden (conversation takes the full width)
- the hamburger exists; tapping it opens the full-screen drawer; tapping
  again collapses it back
"""
import os
import sys
from playwright.sync_api import sync_playwright

WRAPPER = os.environ.get("WRAPPER_URL", "http://127.0.0.1:8096")


def frame_grid(page):
    return page.evaluate("""() => {
        const collapsed = document.querySelector('[data-sidebar-collapsed]');
        const expanded = document.querySelector('div[data-details-collapsed]:not([data-sidebar-collapsed])');
        const frame = collapsed || expanded;
        if (!frame) return null;
        return {
            grid: getComputedStyle(frame).gridTemplateColumns,
            collapsed: collapsed !== null,
            drawerClass: document.documentElement.classList.contains('dsh-mob-drawer'),
        };
    }""")


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 844})

        page.goto(f"{WRAPPER}/login")
        page.wait_for_load_state("networkidle")
        page.fill('input[name="username"]', "e2e-user")
        page.fill('input[name="password"]', "e2e-pass-123")
        page.click('button[type="submit"]')
        page.wait_for_url(f"{WRAPPER}/", timeout=10000)
        # The real dsh shell boots asynchronously; wait for the frame.
        page.wait_for_selector('[data-sidebar-collapsed]', timeout=20000)
        page.wait_for_timeout(1500)

        initial = frame_grid(page)
        diag = page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            const styles = Array.from(document.querySelectorAll('style'))
                .map(s => s.textContent || '');
            return {
                htmlClass: document.documentElement.className,
                mobileClass: document.documentElement.classList.contains('dsh-wrapper-mobile'),
                hasRule: styles.some(t => t.includes('grid-template-columns: 0px')),
                computedGrid: frame ? getComputedStyle(frame).gridTemplateColumns : null,
                inlineGrid: frame ? frame.style.gridTemplateColumns : null,
            };
        }""")
        print("DIAG", diag)
        assert initial is not None and initial["collapsed"], f"expected collapsed frame, got {initial}"
        assert initial["grid"].startswith("0px"), f"rail not hidden: {initial['grid']}"
        assert page.locator(".dsh-mob-hamburger").count() == 1, "hamburger not injected"

        # Open the drawer.
        page.click(".dsh-mob-hamburger")
        page.wait_for_timeout(1000)
        opened = frame_grid(page)
        assert opened is not None and not opened["collapsed"], f"drawer did not open: {opened}"
        assert opened["drawerClass"], "drawer class missing"
        track0 = opened["grid"].split(" ")[0]
        assert track0 == "390px" or track0.startswith("minmax"), f"sidebar not full-screen: {opened['grid']}"
        page.screenshot(path="mobile-drawer-open.png")

        # Close the drawer.
        page.click(".dsh-mob-hamburger")
        page.wait_for_timeout(1000)
        closed = frame_grid(page)
        assert closed is not None and closed["collapsed"], f"drawer did not collapse: {closed}"
        assert not closed["drawerClass"], "drawer class not removed"

        # Touch targets on the collapsed rail.
        rail_min = page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            const col = frame ? frame.children[0] : null;
            if (!col) return null;
            const sizes = Array.from(col.querySelectorAll('button'))
                .map(b => [b.getBoundingClientRect().width, b.getBoundingClientRect().height]);
            return sizes;
        }""")
        assert rail_min, "no rail buttons found"
        small = [s for s in rail_min if s[0] < 44 or s[1] < 44]
        print(f"railHidden={initial['grid']} drawerOpened={opened['grid']} smallButtons={len(small)}")
        page.screenshot(path="mobile-final.png")
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
