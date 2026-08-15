"""Browser check for the M4 mobile adaptation against the real dsh page.

Logs in through the wrapper (WRAPPER_URL), then on a narrow viewport asserts:
- the icon rail stays visible (entry points preserved)
- rail buttons meet the 44px touch guideline
- opening the sidebar lays it out full-screen (drawer); collapsing restores
  the rail
"""
import os
import re
import sys
from playwright.sync_api import sync_playwright

WRAPPER = os.environ.get("WRAPPER_URL", "http://127.0.0.1:8096")


def frame_state(page):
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


def track0(grid):
    """First grid track width in px (rail / sidebar column)."""
    m = re.match(r"([\d.]+)px", grid)
    return float(m.group(1)) if m else -1


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 375, "height": 667})

        page.goto(f"{WRAPPER}/login")
        page.wait_for_load_state("networkidle")
        page.fill('input[name="username"]', "e2e-user")
        page.fill('input[name="password"]', "e2e-pass-123")
        page.click('button[type="submit"]')
        page.wait_for_url(f"{WRAPPER}/", timeout=10000)
        page.wait_for_selector('[data-sidebar-collapsed]', timeout=20000)
        page.wait_for_timeout(1500)

        # 1. Rail stays visible.
        initial = frame_state(page)
        assert initial is not None and initial["collapsed"], f"expected collapsed frame, got {initial}"
        assert 40 <= track0(initial["grid"]) <= 70, f"rail not visible: {initial['grid']}"

        # 2. Rail buttons meet the 44px guideline.
        rail_sizes = page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            const col = frame ? frame.children[0] : null;
            if (!col) return [];
            return Array.from(col.querySelectorAll('button'))
                .map(b => [Math.round(b.getBoundingClientRect().width),
                           Math.round(b.getBoundingClientRect().height)]);
        }""")
        small = [s for s in rail_sizes if s[0] < 44 or s[1] < 44]
        assert rail_sizes and not small, f"rail buttons below 44px: {small}"

        # 3. Open the sidebar via the rail toggle -> full-screen drawer.
        page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            const btn = frame && frame.children[0].querySelector('button');
            if (btn) btn.click();
        }""")
        page.wait_for_timeout(1000)
        opened = frame_state(page)
        assert opened is not None and not opened["collapsed"], f"drawer did not open: {opened}"
        assert opened["drawerClass"], "drawer class missing"
        assert track0(opened["grid"]) >= 370, f"sidebar not full-screen: {opened['grid']}"
        page.screenshot(path="mobile-drawer-open.png")

        # 4. Collapse via the sidebar's own toggle -> rail restored.
        page.evaluate("""() => {
            const frame = document.querySelector('div[data-details-collapsed]:not([data-sidebar-collapsed])');
            const col = frame ? frame.children[0] : null;
            const btn = col ? col.querySelectorAll('button')[1] : null;
            if (btn) btn.click();
        }""")
        page.wait_for_timeout(1000)
        closed = frame_state(page)
        assert closed is not None and closed["collapsed"], f"drawer did not collapse: {closed}"
        assert not closed["drawerClass"], "drawer class not removed"
        assert 40 <= track0(closed["grid"]) <= 70, f"rail not restored: {closed['grid']}"

        print(f"rail={initial['grid']} drawer={opened['grid']} restored={closed['grid']} smallButtons={len(small)}")
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
