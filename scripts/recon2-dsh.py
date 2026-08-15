"""Second-pass recon: sidebar rail structure and expand-state changes."""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3080"


def frame_state(page):
    return page.evaluate("""() => {
        const frame = document.querySelector('[data-sidebar-collapsed]');
        if (!frame) return { found: false };
        const cols = Array.from(frame.children).map((el, i) => ({
            i,
            tag: el.tagName.toLowerCase(),
            w: Math.round(el.getBoundingClientRect().width),
            data: Array.from(el.attributes).filter(a => a.name.startsWith('data-'))
                .map(a => a.name + '=' + a.value).join(' '),
        }));
        return {
            found: true,
            sidebar: frame.getAttribute('data-sidebar-collapsed'),
            details: frame.getAttribute('data-details-collapsed'),
            grid: frame.style.gridTemplateColumns,
            cols,
        };
    }""")


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(URL)
        page.wait_for_load_state("load")
        page.wait_for_timeout(4000)
        print("INITIAL", frame_state(page))

        # Sidebar rail buttons (first child column of the frame).
        rail = page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            if (!frame) return [];
            const col = frame.children[0];
            return Array.from(col.querySelectorAll('button')).map(b => ({
                aria: b.getAttribute('aria-label') || '',
                title: b.getAttribute('title') || '',
                w: Math.round(b.getBoundingClientRect().width),
                h: Math.round(b.getBoundingClientRect().height),
            }));
        }""")
        print("RAIL_BUTTONS", rail)

        # Click the first rail button (open sidebar) and re-measure.
        clicked = page.evaluate("""() => {
            const frame = document.querySelector('[data-sidebar-collapsed]');
            const col = frame ? frame.children[0] : null;
            const btn = col ? col.querySelector('button') : null;
            if (!btn) return false;
            btn.click();
            return true;
        }""")
        print("CLICKED", clicked)
        page.wait_for_timeout(800)
        state = page.evaluate("""() => {
            const frames = Array.from(document.querySelectorAll('div')).filter(el =>
                el.style.gridTemplateColumns && el.style.gridTemplateColumns.includes('px'));
            return frames.slice(0, 5).map(el => ({
                grid: el.style.gridTemplateColumns,
                sidebar: el.getAttribute('data-sidebar-collapsed'),
                details: el.getAttribute('data-details-collapsed'),
                w: Math.round(el.getBoundingClientRect().width),
                child0w: el.children[0] ? Math.round(el.children[0].getBoundingClientRect().width) : null,
            }));
        }""")
        print("AFTER_OPEN", state)
        expanded_buttons = page.evaluate("""() => {
            const frame = document.querySelector('div[data-details-collapsed]');
            const col = frame ? frame.children[0] : null;
            return col ? Array.from(col.querySelectorAll('button')).map(b => ({
                aria: b.getAttribute('aria-label') || '',
                title: b.getAttribute('title') || '',
                w: Math.round(b.getBoundingClientRect().width),
                h: Math.round(b.getBoundingClientRect().height),
            })) : [];
        }""")
        print("EXPANDED_BUTTONS", expanded_buttons)
        page.screenshot(path="recon-dsh-sidebar-open.png")
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
