"""Site checks for the new-identity re-skin.

Usage: py tests/site_check.py [check ...]   (no args = run every check)
Serves the repo root on a random local port, drives Edge via Playwright,
prints PASS/FAIL per check and writes screenshots to tests/out/.
"""
import os, sys, threading, functools, http.server, socketserver, pathlib
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = pathlib.Path(os.environ.get('SITE_ROOT', HERE.parent))  # SITE_ROOT lets checks run against another checkout
OUT = HERE / 'out'
OUT.mkdir(exist_ok=True)
PAGES = {'ar': '/index.html', 'en': '/en/index.html'}
INK900 = 'rgb(12, 36, 54)'


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    handler = functools.partial(Quiet, directory=str(ROOT))
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, f'http://127.0.0.1:{srv.server_address[1]}'


def open_page(browser, base, lang, width=1280, reduced=False):
    ctx = browser.new_context(viewport={'width': width, 'height': 900},
                              reduced_motion='reduce' if reduced else 'no-preference')
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.goto(base + PAGES[lang])
    # The intro would lock scrolling for ~4s; checks skip it.
    page.evaluate("document.documentElement.classList.remove('intro-play');"
                  "document.getElementById('intro')?.remove();"
                  "document.dispatchEvent(new CustomEvent('intro:done'))")
    page.wait_for_timeout(300)
    return page, errors


def check_no_errors(b, base):
    for lang in PAGES:
        p, errors = open_page(b, base, lang)
        p.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        p.wait_for_timeout(500)
        assert not errors, f'{lang}: {errors}'


def check_structure(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        for sel in ['#hero', '#vision', '#services', '#how-we-work', '#stats',
                    '#partners', '#testimonials', '#quote', '#trusted', '#faq', '.fra-strip', '#contact']:
            assert p.locator(sel).count() >= 1, f'{lang}: missing {sel}'
        left = p.locator('.cinematic-strip, .hero-particles, .section-shapes').count()
        assert left == 0, f'{lang}: old ambient/cinematic markup left ({left})'
        bad = p.evaluate("""[...document.querySelectorAll('img')].map(i => i.getAttribute('src'))
            .filter(s => /father_son|factory_sunset|vecteezy|pexels|card-/.test(s))""")
        assert not bad, f'{lang}: photos still referenced {bad}'
        bgs = p.evaluate("""[...document.querySelectorAll('[style*=background-image]')]
            .filter(e => /\\.(jpe?g|png|webp)/.test(e.getAttribute('style'))).length""")
        assert bgs == 0, f'{lang}: inline photo backgrounds left ({bgs})'


def check_colors(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        body = p.evaluate("getComputedStyle(document.body).backgroundColor")
        assert body == INK900, f'{lang}: body bg {body}'
        theme = p.evaluate("document.querySelector('meta[name=theme-color]').content")
        assert theme == '#0c2436', f'{lang}: theme-color {theme}'
        light = p.evaluate("""[...document.querySelectorAll('section, footer')].filter(s => {
            const m = getComputedStyle(s).backgroundColor.match(/\\d+/g);
            return m && m.length >= 3 && (m.length < 4 || +m[3] > 0) && m.slice(0, 3).every(v => +v > 200);
        }).map(s => s.id || s.className)""")
        assert not light, f'{lang}: light sections {light}'


def check_fonts(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        p.evaluate("document.fonts.ready.then(() => true)")
        fam = p.evaluate("getComputedStyle(document.querySelector('#hero h1')).fontFamily")
        want = 'Amiri' if lang == 'ar' else 'Cormorant Garamond'
        assert fam.strip('"\'').startswith(want), f'{lang}: h1 font {fam}'
        loaded = p.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family)")
        assert any(want in f for f in loaded), f'{lang}: {want} not loaded {loaded}'


def check_no_overflow(b, base):
    for lang in PAGES:
        for w in (360, 768, 1280, 1920):
            p, _ = open_page(b, base, lang, width=w)
            sw = p.evaluate("document.documentElement.scrollWidth")
            assert sw <= w, f'{lang}@{w}: scrollWidth {sw}'


def check_rtl(b, base):
    p, _ = open_page(b, base, 'ar')
    assert p.evaluate("document.documentElement.dir") == 'rtl'
    mirrored = p.evaluate("""(() => {
        const l = document.querySelector('.sec-label');
        if (!l) return null;
        const a = l.getBoundingClientRect(), t = l.querySelector('.sec-label__text').getBoundingClientRect();
        return t.right > a.left + a.width / 2;
    })()""")
    assert mirrored, f'ar: section label not mirrored ({mirrored})'


def check_screens(b, base):
    for lang in PAGES:
        for w in (375, 1280):
            p, _ = open_page(b, base, lang, width=w, reduced=True)
            p.screenshot(path=str(OUT / f'{lang}-{w}.png'), full_page=True)


def check_service_prefill(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        # the carousel may autoplay mid-click, so dispatch the click on the card itself
        p.evaluate("document.querySelector('.service-card[data-service=motor]').click()")
        p.wait_for_timeout(400)
        ct = p.evaluate("document.querySelector('input[name=clientType]:checked')?.value")
        it = p.evaluate("document.getElementById('insuranceType').value")
        assert (ct, it) == ('individual', 'motor'), f'{lang}: prefill gave {(ct, it)}'


def check_reduced_motion(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang, reduced=True)
        assert p.locator('#story').count() == 0, f'{lang}: story section still present'
        assert not p.evaluate("document.documentElement.classList.contains('js-draw')"), f'{lang}: draw-on active under reduced motion'
        p.evaluate("document.querySelector('.fra-strip').scrollIntoView({behavior: 'instant'})")
        p.wait_for_timeout(500)
        hidden = p.evaluate("[...document.querySelectorAll('.fra-card > *')].filter(e => getComputedStyle(e).opacity === '0').length")
        assert hidden == 0, f'{lang}: {hidden} FRA card parts hidden'


def check_form(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        p.locator('#quoteForm [type=submit]').click()
        errs = p.locator('#quoteForm .form-group.error').count()
        assert errs >= 4, f'{lang}: only {errs} errors on empty submit'
        p.fill('#fullName', 'Test')
        p.fill('#email', 't@t.co')
        p.fill('#phone', '0100')
        # click the radio directly: a smooth scroll in flight can make a pointer click miss
        p.evaluate("document.querySelector('input[name=clientType][value=corporate]').click()")
        p.select_option('#insuranceType', 'marine-cargo')
        # one privacy consent gates both the quote and the meeting
        p.locator('#quoteForm [type=submit]').click()
        p.wait_for_timeout(200)
        assert p.locator('#formSuccess.show').count() == 0, f'{lang}: quote sent without consent'
        assert p.locator('.form-consent.error').count() == 1, f'{lang}: no consent error on quote'
        p.fill('#meetingName', 'Test')
        p.fill('#meetingPhone', '0100')
        p.locator('#meetingBtn').click()
        p.wait_for_timeout(200)
        assert p.locator('#formSuccess.show').count() == 0, f'{lang}: meeting booked without consent'
        p.evaluate("document.getElementById('contactConsent').click()")
        assert p.locator('.form-consent.error').count() == 0, f'{lang}: consent error not cleared'
        p.locator('#quoteForm [type=submit]').click()
        p.wait_for_timeout(200)
        assert p.locator('#formSuccess.show').count() == 1, f'{lang}: success not shown'


def check_dashes_stay_dashed(b, base):
    # draw-on normalises path lengths; dotted/dashed strokes must keep their real length
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        assert p.evaluate("document.documentElement.classList.contains('js-draw')"), f'{lang}: draw-on not active'
        bad = p.evaluate("document.querySelectorAll('svg.draw .dash[pathLength]').length")
        assert bad == 0, f'{lang}: {bad} dashed strokes normalised (render solid)'


def check_carousel_clones_drawn(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        p.evaluate("document.getElementById('services').scrollIntoView()")
        p.wait_for_timeout(600)
        for _ in range(2):
            p.locator('#segment-individual [data-carousel-next]').click()
            p.wait_for_timeout(900)
        undrawn = p.evaluate("""[...document.querySelectorAll('#segment-individual .service-card svg.draw')].filter(s => {
            const r = s.getBoundingClientRect();
            return r.left >= 0 && r.right <= innerWidth && r.width > 0 && !s.classList.contains('is-drawn');
        }).length""")
        assert undrawn == 0, f'{lang}: {undrawn} visible service icons never drawn'


def check_nav_fits(b, base):
    for lang in PAGES:
        for w in (780, 844, 900, 960, 1024):
            p, _ = open_page(b, base, lang, width=w)
            r = p.evaluate("""(() => { const n = document.getElementById('navbar').getBoundingClientRect();
                const t = document.querySelector('.lang-toggle').getBoundingClientRect();
                return {h: n.height, left: t.left, right: t.right}; })()""")
            assert r['h'] <= 90 and r['left'] >= 0 and r['right'] <= w, f'{lang}@{w}: nav {r}'


def check_error_contrast(b, base):
    p, _ = open_page(b, base, 'en')
    p.locator('#quoteForm [type=submit]').click()
    ratio = p.evaluate("""(() => {
        const rgb = s => s.match(/[0-9.]+/g).slice(0, 3).map(Number);
        const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const fg = lum(rgb(getComputedStyle(document.querySelector('.form-error')).color));
        const bg = lum(rgb(getComputedStyle(document.querySelector('.quote-panel')).backgroundColor));
        return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
    })()""")
    assert ratio >= 4.5, f'error text contrast {ratio:.2f}'


# --- Accessibility (standing requirements, see CLAUDE.md "Accessibility") ---

def check_a11y_alt_text(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        bad = p.evaluate("""[...document.querySelectorAll('img')].filter(i => {
            if (!i.hasAttribute('alt')) return true;
            const alt = i.getAttribute('alt').trim(), hidden = i.closest('[aria-hidden=true]');
            if (alt === '') return !hidden && !i.classList.contains('shield-mark') && !i.classList.contains('fra-watermark');
            return /^(image|img|logo|client|photo|picture|عميل|صورة|شعار)$/i.test(alt);
        }).map(i => i.getAttribute('src') + ' alt=' + i.getAttribute('alt'))""")
        assert not bad, f'{lang}: missing/weak alt {bad}'


def check_a11y_headings(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        levels = p.evaluate("[...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => +h.tagName[1])")
        assert levels.count(1) == 1, f'{lang}: {levels.count(1)} h1s'
        assert levels[0] == 1, f'{lang}: first heading is h{levels[0]}'
        jumps = [(a, c) for a, c in zip(levels, levels[1:]) if c > a + 1]
        assert not jumps, f'{lang}: heading levels skip {jumps}'


def check_a11y_zoom(b, base):
    # 400% zoom of a 1280px window = 320 CSS px (WCAG 1.4.10 reflow)
    for lang in PAGES:
        p, _ = open_page(b, base, lang, width=320)
        sw = p.evaluate("document.documentElement.scrollWidth")
        assert sw <= 320, f'{lang}@320: scrollWidth {sw}'
        meta = p.evaluate("document.querySelector('meta[name=viewport]').content")
        assert 'user-scalable=no' not in meta and 'maximum-scale' not in meta, f'{lang}: zoom blocked ({meta})'
    # text-only zoom (browser "font size" setting): root size must be relative, and 200% text must still fit
    for lang in PAGES:
        p, _ = open_page(b, base, lang, width=1280)
        root = p.evaluate("[...document.styleSheets].flatMap(s => [...s.cssRules]).find(r => r.selectorText === 'html')?.style.fontSize")
        assert not root or not root.endswith('px'), f'{lang}: html font-size is {root} (ignores browser text size)'
        p.evaluate("document.documentElement.style.fontSize = '200%'")
        p.wait_for_timeout(200)
        sw = p.evaluate("document.documentElement.scrollWidth")
        assert sw <= 1280, f'{lang}: 200% text overflows ({sw})'


def check_a11y_keyboard(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang, reduced=True)
        p.evaluate("""window.__base = new Map(); document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]').forEach(e => {
            const s = getComputedStyle(e); window.__base.set(e, [s.outlineStyle, s.boxShadow, s.borderBottomColor, s.backgroundColor].join('|')); })""")
        seen, bad = set(), []
        for _ in range(120):
            p.keyboard.press('Tab')
            r = p.evaluate("""(() => { const e = document.activeElement; if (!e || e === document.body) return null;
                const s = getComputedStyle(e), now = [s.outlineStyle, s.boxShadow, s.borderBottomColor, s.backgroundColor].join('|');
                const rect = e.getBoundingClientRect();
                return {id: e.outerHTML.slice(0, 80), shown: now !== window.__base.get(e) || s.outlineStyle !== 'none',
                        onscreen: rect.width > 0 && rect.height > 0}; })()""")
            if not r or r['id'] in seen:
                continue
            seen.add(r['id'])
            if not (r['shown'] and r['onscreen']):
                bad.append(r)
        assert len(seen) > 30, f'{lang}: only {len(seen)} elements reachable by Tab'
        assert not bad, f'{lang}: focus not visible on {bad[:3]}'
        # widgets expose their state
        p.set_viewport_size({'width': 375, 'height': 800})
        assert p.get_attribute('#navToggle', 'aria-expanded') == 'false', f'{lang}: nav toggle has no aria-expanded'
        p.evaluate("document.getElementById('navToggle').click()")
        assert p.get_attribute('#navToggle', 'aria-expanded') == 'true', f'{lang}: nav toggle aria-expanded not updated'
        broken = p.evaluate("""[...document.querySelectorAll('[role=tablist]')].filter(t => !t.querySelector('[role=tab]')).length""")
        assert broken == 0, f'{lang}: tablist without tabs'
        pressed = p.evaluate("[...document.querySelectorAll('.segment-tab')].map(t => t.getAttribute('aria-pressed') || t.getAttribute('aria-selected'))")
        assert pressed == ['true', 'false'], f'{lang}: segment tabs state {pressed}'
        unlabelled = p.evaluate("""[...document.querySelectorAll('[role=radiogroup]')].filter(g => !g.getAttribute('aria-labelledby') && !g.getAttribute('aria-label')).length""")
        assert unlabelled == 0, f'{lang}: unlabelled radio group'
        stuck = p.evaluate("""[...new Set([...document.querySelectorAll('.logo-marquee')].map(m => m.closest('section')))]
            .filter(s => !s.querySelector('button.marquee-toggle')).map(s => s.id)""")
        assert not stuck, f'{lang}: moving marquees with no pause button in {stuck} (WCAG 2.2.2)'
    # the pause button actually stops the motion
    p, _ = open_page(b, base, 'en')
    p.evaluate("document.querySelector('#trusted .marquee-toggle').click()")
    states = p.evaluate("[...document.querySelectorAll('#trusted .logo-marquee-track')].map(t => getComputedStyle(t).animationPlayState)")
    assert states and all(s == 'paused' for s in states), f'marquee pause gave {states}'


def check_a11y_contrast(b, base):
    # every visible text run vs its effective background; section glows are judged on --ink-700, their lightest point
    for lang in PAGES:
        p, _ = open_page(b, base, lang, reduced=True)
        bad = p.evaluate("""(() => {
            const parse = s => { const m = s.match(/[0-9.]+/g); return m ? m.map(Number).concat([1]).slice(0, 4) : [0,0,0,0]; };
            const over = (f, b) => [0,1,2].map(i => f[i] * f[3] + b[i] * (1 - f[3])).concat([1]);
            const lum = c => { const [r, g, bl] = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
                return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
            const bgOf = el => { const stack = [];
                for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e), c = parse(s.backgroundColor);
                    if (c[3] > 0) stack.push(c);
                    if (c[3] >= 1) break;
                    if (e.matches('section, footer') && s.backgroundImage !== 'none') { stack.push([25, 56, 83, 1]); break; } }
                let bg = [12, 36, 54, 1]; for (const c of stack.reverse()) bg = over(c, bg); return bg; };
            const out = [];
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            for (let n; (n = walker.nextNode());) {
                const el = n.parentElement; if (!n.textContent.trim() || !el || el.closest('[aria-hidden=true], #intro, noscript, script, style, option')) continue;
                const r = el.getBoundingClientRect(), s = getComputedStyle(el);
                if (!r.width || s.visibility === 'hidden' || el.closest('[hidden]') || !el.checkVisibility({opacityProperty: false})) continue;
                const bg = bgOf(el), fg = over(parse(s.color), bg);
                const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
                const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && +s.fontWeight >= 700);
                if (ratio < (large ? 3 : 4.5)) out.push(`${n.textContent.trim().slice(0, 30)} (${el.className || el.tagName}) ${ratio.toFixed(2)}`);
            }
            return [...new Set(out)];
        })()""")
        assert not bad, f'{lang}: low contrast {bad[:6]}'


def check_a11y_captions(b, base):
    for lang in PAGES:
        p, _ = open_page(b, base, lang)
        vids = p.evaluate("[...document.querySelectorAll('video')].filter(v => !v.querySelector('track[kind=captions], track[kind=subtitles]')).length")
        assert vids == 0, f'{lang}: {vids} videos without captions'
        # scene illustrations (not small icons) carry a written description
        bare = p.evaluate("""[...document.querySelectorAll('.hero-svg, .stairs-svg, .table-svg, .faq-svg')]
            .filter(s => s.getAttribute('role') !== 'img' || !(s.getAttribute('aria-label') || '').trim()).map(s => s.className.baseVal)""")
        assert not bare, f'{lang}: illustrations without a description {bare}'


CHECKS = {k[len('check_'):]: v for k, v in list(globals().items()) if k.startswith('check_')}

if __name__ == '__main__':
    names = sys.argv[1:] or list(CHECKS)
    srv, base = serve()
    failed = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='msedge')
        for n in names:
            try:
                CHECKS[n](browser, base)
                print('PASS', n)
            except Exception as e:  # Playwright timeouts count as failures too
                failed += 1
                print('FAIL', n, '-', str(e).splitlines()[0])
        browser.close()
    srv.shutdown()
    sys.exit(1 if failed else 0)
