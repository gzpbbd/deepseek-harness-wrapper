"""DOM reconnaissance of the real dsh page at a mobile viewport.

Dumps the main layout containers (tag, stable attributes, geometry) so the
mobile adaptation can target stable anchors instead of hashed class names.
"""
import sys
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3080"


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.goto(URL)
        page.wait_for_load_state("load")
        page.wait_for_timeout(4000)  # let the dsh shell settle (WS keeps networkidle busy)
        page.screenshot(path="recon-dsh-mobile.png")
        info = page.evaluate("""() => {
            const out = [];
            document.querySelectorAll('body *').forEach(el => {
                if (el.children.length === 0) return;
                const rect = el.getBoundingClientRect();
                if (rect.width < 60 || rect.height < 40) return;
                const attrs = Array.from(el.attributes);
                const data = attrs.filter(a => a.name.startsWith('data-'))
                    .map(a => a.name + '=' + a.value.slice(0, 40)).join(' ');
                const cls = typeof el.className === 'string' ? el.className.slice(0, 70) : '';
                out.push({
                    tag: el.tagName.toLowerCase(),
                    cls: cls,
                    data: data,
                    w: Math.round(rect.width), h: Math.round(rect.height),
                    x: Math.round(rect.x), y: Math.round(rect.y),
                });
            });
            return out.slice(0, 70);
        }""")
        for item in info:
            print(item)
        # interaction affordances
        clickables = page.evaluate("""() => {
            const els = Array.from(document.querySelectorAll('button, input, textarea, [role="button"]'));
            return els.slice(0, 25).map(el => ({
                tag: el.tagName.toLowerCase(),
                type: el.getAttribute('type') || '',
                placeholder: el.getAttribute('placeholder') || '',
                title: el.getAttribute('title') || '',
                aria: el.getAttribute('aria-label') || '',
                data: Array.from(el.attributes).filter(a => a.name.startsWith('data-')).map(a => a.name).join(','),
                w: Math.round(el.getBoundingClientRect().width),
                h: Math.round(el.getBoundingClientRect().height),
            }));
        }""")
        print("---CLICKABLES---")
        for c in clickables:
            print(c)
        browser.close()
        return 0


if __name__ == "__main__":
    sys.exit(main())
