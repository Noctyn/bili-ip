import base64
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
import cv2
import numpy as np
from patchright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
ENV_PATH = ROOT / '.env'
SCRIPT_PATH = ROOT / 'bili-ip.user.js'
ARTIFACTS_DIR = ROOT / 'test-artifacts'
ARTIFACTS_DIR.mkdir(exist_ok=True)


def load_cookies():
    text = ENV_PATH.read_text(encoding='utf-8')
    m = re.search(r'^COOKIE=(.*)$', text, re.M)
    if not m:
        raise RuntimeError('COOKIE not found in .env')
    cookie_str = m.group(1).strip().strip('"').strip("'")
    cookies = []
    for part in cookie_str.split(';'):
        if '=' in part:
            k, v = part.strip().split('=', 1)
            cookies.append({'name': k, 'value': v, 'domain': '.bilibili.com', 'path': '/'})
    return cookies


def make_http_handler(mock_state):
    def handle_request(opts):
        url = opts.get('url', '')
        method = opts.get('method', 'GET').upper()
        headers = dict(opts.get('headers') or {})
        resp_type = opts.get('responseType', 'text')

        # Optional mock for app.bilibili.com/x/v2/space when testing authenticated Home IP rendering
        if mock_state['mock_space_tag'] and 'app.bilibili.com/x/v2/space' in url and 'access_key=' in url:
            qs = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
            vmid = qs.get('vmid', ['0'])[0]
            loc_map = {'946974': '浙江', '19803170': '上海', '3494379073309365': '广东'}
            loc = loc_map.get(vmid, '北京')
            body = json.dumps({
                'code': 0,
                'message': '0',
                'data': {
                    'card': {
                        'mid': vmid,
                        'space_tag': [{'type': 'location', 'title': f'IP属地：{loc}'}],
                        'space_tag_bottom': [],
                    }
                },
            }, ensure_ascii=False)
            return {'status': 200, 'responseText': body, 'headers': ''}

        body_bytes = None
        if opts.get('dataBase64'):
            body_bytes = base64.b64decode(opts['dataBase64'])
        elif opts.get('data') is not None:
            body_bytes = str(opts['data']).encode('utf-8')

        req = urllib.request.Request(url, data=body_bytes, headers=headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                raw = r.read()
                if resp_type == 'arraybuffer':
                    return {
                        'status': r.status,
                        'responseBase64': base64.b64encode(raw).decode('ascii'),
                        'responseText': '',
                        'headers': '',
                    }
                return {
                    'status': r.status,
                    'responseText': raw.decode('utf-8', 'replace'),
                    'headers': '',
                }
        except urllib.error.HTTPError as e:
            raw = e.read()
            return {
                'status': e.code,
                'responseText': raw.decode('utf-8', 'replace'),
                'headers': '',
            }
        except Exception as e:
            return {'status': 0, 'responseText': '', 'error': str(e), 'headers': ''}

    return handle_request


def assert_navbar_intact(page, label):
    """Assert top navbar (#biliMainHeader or .bili-header) is visible and rendered."""
    page.wait_for_function(
        """() => {
            const h = document.getElementById('biliMainHeader') || document.querySelector('.bili-header');
            return !!h && h.getBoundingClientRect().height >= 56 && h.innerText.trim().length >= 15;
        }""",
        timeout=10000,
    )
    info = page.evaluate("""() => {
        const h = document.getElementById('biliMainHeader') || document.querySelector('.bili-header');
        if (!h) return { exists: false };
        const rect = h.getBoundingClientRect();
        const bar = h.querySelector('.bili-header__bar');
        return {
            exists: true,
            height: rect.height,
            textLen: h.innerText.trim().length,
            textSample: h.innerText.trim().replace(/\\s+/g, ' ').slice(0, 80),
            hasBar: !!bar,
            barChildCount: bar ? bar.childElementCount : 0,
        };
    }""")
    print(f'  [{label}] Navbar check:', info)
    assert info.get('exists'), f'[{label}] #biliMainHeader missing: {info}'
    assert info.get('height', 0) >= 56, f'[{label}] #biliMainHeader height collapsed: {info}'
    assert info.get('textLen', 0) >= 15, f'[{label}] #biliMainHeader rendered blank: {info}'
    assert info.get('hasBar') and info.get('barChildCount', 0) > 0, (
        f'[{label}] .bili-header__bar empty or missing: {info}'
    )


def run_e2e():
    cookies = load_cookies()
    userscript_code = SCRIPT_PATH.read_text(encoding='utf-8')
    mock_state = {'mock_space_tag': False}
    store = {}

    shared_store = {}

    def py_set_value(k, v):
        shared_store[k] = v

    bridge_init = """
(() => {
  const mem = {};
  window.__BILI_IP_GM_BRIDGE__ = {
    getValue(k) {
      if (Object.prototype.hasOwnProperty.call(mem, k)) return mem[k];
      if (window.__BILI_IP_SHARED_INIT__ && Object.prototype.hasOwnProperty.call(window.__BILI_IP_SHARED_INIT__, k)) {
        return window.__BILI_IP_SHARED_INIT__[k];
      }
      try {
        const raw = localStorage.getItem('__bili_ip_test__' + k);
        if (raw !== null) return JSON.parse(raw);
      } catch {}
      return undefined;
    },
    setValue(k, v) {
      mem[k] = v;
      if (window.__BILI_IP_SHARED_INIT__) window.__BILI_IP_SHARED_INIT__[k] = v;
      if (typeof window.__biliIpPySet === 'function') {
        try { window.__biliIpPySet(k, v); } catch {}
      }
      try {
        localStorage.setItem('__bili_ip_test__' + k, JSON.stringify(v));
      } catch {}
    },
    request(opts) {
      return window.__biliIpPyRequest(opts);
    }
  };
})();
"""

    results = {}

    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900})
        ctx.add_cookies(cookies)
        ctx.expose_function('__biliIpPyRequest', make_http_handler(mock_state))
        ctx.expose_function('__biliIpPySet', py_set_value)
        ctx.add_init_script(bridge_init + '\n' + userscript_code)

        page = ctx.new_page()
        page_errors = []
        page.on('pageerror', lambda err: page_errors.append(str(err)))

        # ==========================================================
        # 1. VIDEO PAGE: Publish IP + Comments + Sub-replies + Hover + UP + Related
        # ==========================================================
        print('[1] Testing Video Page (BV1bLkWzBEx3)...')
        page.goto('https://www.bilibili.com/video/BV1bLkWzBEx3', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            """() => {
                const pub = document.querySelector('.video-info-detail-list [data-bili-ip-kind="publish"]');
                const up = document.querySelector('.up-detail-top [data-bili-ip-kind]');
                const rec = document.querySelector('.video-page-card-small [data-bili-ip-kind="publish"]');
                return !!(pub && up && rec);
            }""",
            timeout=15000,
        )
        page.wait_for_timeout(800)
        assert_navbar_intact(page, 'Video normal load')

        vid_meta_badges = page.evaluate("""() => {
            const meta = document.querySelector('.video-info-detail-list');
            const up = document.querySelector('.up-detail-top');
            return {
                videoPubBadges: [...(meta?.querySelectorAll('[data-bili-ip-kind="publish"]') || [])].map(e => e.textContent.trim()),
                upAuthBadges: [...(up?.querySelectorAll('[data-bili-ip-kind="auth"], [data-bili-ip-kind="home"]') || [])].map(e => e.textContent.trim()),
                recPubBadges: [...document.querySelectorAll('.video-page-card-small [data-bili-ip-kind="publish"]')].map(e => e.textContent.trim()),
            };
        }""")
        print('  Video header/UP/rec:', vid_meta_badges)
        assert any('发布IP · 浙江' in t for t in vid_meta_badges['videoPubBadges']), f'Expected 发布IP · 浙江, got {vid_meta_badges}'
        assert len(vid_meta_badges['upAuthBadges']) >= 1, 'Expected UP auth/home badge'
        assert len(vid_meta_badges['recPubBadges']) >= 1, 'Expected sidebar related video Publish IP badges'
        page.screenshot(path=str(ARTIFACTS_DIR / '01_video_header_and_rec.png'))

        # ==========================================================
        # 1b. DELAYED BUNDLE SSR REGRESSION (BV1a7CwzDEzr, 3500ms delay)
        # ==========================================================
        print('[1b] Testing Delayed-3500ms Video Bundle SSR Regression (BV1a7CwzDEzr)...')
        delayed_page = ctx.new_page()
        delayed_errors = []
        delayed_urls = []
        delayed_page.on('pageerror', lambda err: delayed_errors.append(str(err)))
        delayed_page.add_init_script("""
        (() => {
          const state = { sawSsrApp: false, maxBadgesWhileSsr: 0, checks: 0 };
          const writeState = () => {
            if (document.documentElement) {
              document.documentElement.dataset.biliIpPreCheck = JSON.stringify(state);
            }
          };
          const iv = setInterval(() => {
            const app = document.getElementById('app');
            if (!app) return;
            state.checks++;
            if (app.getAttribute('data-server-rendered') !== null) {
              state.sawSsrApp = true;
              const cnt = app.querySelectorAll('[data-bili-ip-kind]').length;
              if (cnt > state.maxBadgesWhileSsr) {
                state.maxBadgesWhileSsr = cnt;
              }
              writeState();
            } else {
              writeState();
              clearInterval(iv);
            }
          }, 40);
        })();
        """)

        def delay_video_bundle(route):
            url = route.request.url
            if ('.js' in url) and ('/jinkela/video/' in url or '/video.' in url):
                delayed_urls.append(url)
                time.sleep(3.5)
            route.continue_()

        delayed_page.route('**/*.js*', delay_video_bundle)
        delayed_page.goto('https://www.bilibili.com/video/BV1a7CwzDEzr/', wait_until='domcontentloaded', timeout=30000)
        delayed_page.wait_for_function(
            """() => {
                const pub = document.querySelector('.video-info-detail-list [data-bili-ip-kind="publish"]');
                const up = document.querySelector('.up-detail-top [data-bili-ip-kind]');
                return !!(pub && up);
            }""",
            timeout=20000,
        )
        delayed_page.wait_for_timeout(1000)
        assert_navbar_intact(delayed_page, 'Video delayed-3500ms bundle (BV1a7CwzDEzr)')

        pre_check = delayed_page.evaluate("""() => {
            let pre = null;
            try {
                const raw = document.documentElement?.dataset?.biliIpPreCheck;
                if (raw) pre = JSON.parse(raw);
            } catch {}
            return {
                pre,
                pub: [...document.querySelectorAll('.video-info-detail-list [data-bili-ip-kind="publish"]')].map(e => e.textContent.trim()),
                up: [...document.querySelectorAll('.up-detail-top [data-bili-ip-kind]')].map(e => e.textContent.trim()),
            };
        }""")
        print('  Delayed bundle stats:', {'delayedCount': len(delayed_urls), **pre_check})
        assert len(delayed_urls) >= 1, f'Expected to intercept at least 1 video bundle JS, got {delayed_urls}'
        assert pre_check['pre'] and pre_check['pre']['maxBadgesWhileSsr'] == 0, (
            f'Badges mutated #app while data-server-rendered was still active: {pre_check}'
        )
        assert len(pre_check['pub']) >= 1 and len(pre_check['up']) >= 1, f'Missing badges after delayed hydration: {pre_check}'
        assert len(delayed_errors) == 0, f'Delayed bundle page runtime errors: {delayed_errors}'
        delayed_page.screenshot(path=str(ARTIFACTS_DIR / '01b_video_delayed_bundle.png'))
        delayed_page.close()

        # Scroll to comments & expand/check sub-replies
        for y in [600, 1100, 1600, 2100]:
            page.evaluate(f'window.scrollTo(0, {y})')
            page.wait_for_timeout(1000)
        page.wait_for_timeout(2500)

        comment_stats = page.evaluate("""() => {
            const host = document.querySelector('bili-comments');
            if (!host || !host.shadowRoot) return { err: 'no bili-comments' };
            const threads = [...host.shadowRoot.querySelectorAll('bili-comment-thread-renderer')];
            const topBadges = [];
            const subBadges = [];
            for (const t of threads) {
                const c = t.shadowRoot?.querySelector('bili-comment-renderer');
                const act = c?.shadowRoot?.querySelector('bili-comment-action-buttons-renderer');
                const cb = act?.shadowRoot?.querySelector('[data-bili-ip-kind="publish"]');
                if (cb) topBadges.push(cb.textContent.trim());
                const repliesBox = t.shadowRoot?.querySelector('bili-comment-replies-renderer');
                const subs = [...(repliesBox?.shadowRoot?.querySelectorAll('bili-comment-reply-renderer') || [])];
                for (const s of subs) {
                    const sact = s.shadowRoot?.querySelector('bili-comment-action-buttons-renderer');
                    const sb = sact?.shadowRoot?.querySelector('[data-bili-ip-kind="publish"]');
                    if (sb) subBadges.push(sb.textContent.trim());
                }
            }
            return { threadCount: threads.length, topBadgeCount: topBadges.length, subBadgeCount: subBadges.length, topSample: topBadges.slice(0, 5), subSample: subBadges.slice(0, 5) };
        }""")
        print('  Comments stats:', comment_stats)
        assert comment_stats.get('topBadgeCount', 0) >= 3, f'Expected >=3 top comment Publish IPs, got {comment_stats}'
        assert comment_stats.get('subBadgeCount', 0) >= 1, f'Expected >=1 sub-reply Publish IP, got {comment_stats}'
        page.screenshot(path=str(ARTIFACTS_DIR / '02_video_comments.png'))

        # Hover commenter name to test bili-user-profile hover card (unauthorized state first, then authenticated mocked state)
        r0_top = page.evaluate("""() => {
            const host = document.querySelector('bili-comments');
            const t = host?.shadowRoot?.querySelector('bili-comment-thread-renderer');
            const c = t?.shadowRoot?.querySelector('bili-comment-renderer');
            const ui = c?.shadowRoot?.querySelector('bili-comment-user-info');
            const el = ui?.shadowRoot?.querySelector('#user-name a');
            if (!el) return null;
            return el.getBoundingClientRect().top;
        }""")
        assert r0_top is not None, 'Could not find commenter link to hover'
        page.evaluate(f"window.scrollBy({{ top: {r0_top - 320}, behavior: 'instant' }})")
        page.wait_for_timeout(400)
        box = page.evaluate("""() => {
            const host = document.querySelector('bili-comments');
            const t = host?.shadowRoot?.querySelector('bili-comment-thread-renderer');
            const c = t?.shadowRoot?.querySelector('bili-comment-renderer');
            const ui = c?.shadowRoot?.querySelector('bili-comment-user-info');
            const el = ui?.shadowRoot?.querySelector('#user-name a');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }""")
        assert box is not None and 0 < box['y'] < 900, f'Invalid hover target box: {box}'
        page.mouse.move(box['x'], box['y'])
        page.wait_for_timeout(2000)

        hover_unauth = page.evaluate("""() => {
            const p = document.querySelector('bili-user-profile');
            const b = p?.shadowRoot?.querySelector('[data-bili-ip-kind]');
            const inTitle = !!p?.shadowRoot?.querySelector('#title [data-bili-ip-kind]');
            return b ? { kind: b.getAttribute('data-bili-ip-kind'), text: b.textContent.trim(), inTitle } : null;
        }""")
        print('  Comment hover card (unauth):', hover_unauth)
        assert hover_unauth and hover_unauth['kind'] == 'auth' and not hover_unauth['inTitle'], f'Expected auth row outside #title on hover card, got {hover_unauth}'
        page.screenshot(path=str(ARTIFACTS_DIR / '02b_comment_hover_card.png'))

        # ==========================================================
        # 2. SPACE PAGE: Unauthorized badge -> QR Modal -> Mocked Authenticated Home IP
        # ==========================================================
        print('[2] Testing Space Page (946974) + QR Modal...')
        page.goto('https://space.bilibili.com/946974', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => !!document.querySelector('.upinfo-detail [data-bili-ip-kind]')",
            timeout=12000,
        )
        page.wait_for_timeout(500)
        assert_navbar_intact(page, 'Space page')

        space_unauth = page.evaluate("""() => {
            const b = document.querySelector('.upinfo-detail [data-bili-ip-kind]');
            return b ? { kind: b.getAttribute('data-bili-ip-kind'), text: b.textContent.trim() } : null;
        }""")
        print('  Space unauth badge:', space_unauth)
        assert space_unauth and space_unauth['kind'] == 'auth', f'Expected space auth badge, got {space_unauth}'

        # Click auth badge to open QR Modal and test live TV QR generation!
        page.locator('.upinfo-detail [data-bili-ip-kind="auth"]').click()
        page.wait_for_timeout(500)
        page.evaluate("""() => {
            const host = document.getElementById('bili-ip-settings-modal-host');
            const btn = host.shadowRoot.querySelector('.btn-primary');
            btn.click();
        }""")
        page.wait_for_timeout(2500)
        qr_info = page.evaluate("""() => {
            const host = document.getElementById('bili-ip-settings-modal-host');
            const canvas = host?.shadowRoot?.querySelector('canvas');
            const qrMsg = host?.shadowRoot?.querySelector('.qr-msg')?.textContent || '';
            return {
                hasCanvas: !!canvas,
                width: canvas?.width || 0,
                height: canvas?.height || 0,
                dataUrl: canvas ? canvas.toDataURL('image/png') : '',
                qrMsg,
            };
        }""")
        print('  QR Modal live check:', {k: v for k, v in qr_info.items() if k != 'dataUrl'})
        assert qr_info['width'] > 150 and qr_info['width'] == qr_info['height'] and '扫码' in qr_info['qrMsg'], f'QR generation failed: {qr_info}'
        b64_png = qr_info['dataUrl'].split(',', 1)[1]
        arr = np.frombuffer(base64.b64decode(b64_png), dtype=np.uint8)
        qr_img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        decoded_qr, _, _ = cv2.QRCodeDetector().detectAndDecode(qr_img)
        print('  QR OpenCV decoded:', decoded_qr)
        assert decoded_qr.startswith('https://passport.bilibili.com/x/passport-tv-login/h5/qrcode/auth?auth_code='), f'Unscannable QR: {decoded_qr!r}'
        page.screenshot(path=str(ARTIFACTS_DIR / '03_space_qr_modal.png'))

        # Now enable mocked space_tag + save a dummy access_key in modal to verify authenticated Home IP rendering!
        mock_state['mock_space_tag'] = True
        page.evaluate("""() => {
            const host = document.getElementById('bili-ip-settings-modal-host');
            const input = host.shadowRoot.querySelector('input[type="text"]');
            input.value = 'test_mock_access_key_12345';
            const saveBtn = host.shadowRoot.querySelectorAll('.auth-box .btn')[0];
            saveBtn.click();
            host.shadowRoot.querySelector('.close-btn').click();
        }""")
        page.wait_for_timeout(1500)
        space_auth = page.evaluate("""() => {
            const b = document.querySelector('.upinfo-detail [data-bili-ip-kind]');
            return b ? { kind: b.getAttribute('data-bili-ip-kind'), text: b.textContent.trim() } : null;
        }""")
        print('  Space authenticated badge:', space_auth)
        assert space_auth and space_auth['kind'] == 'home' and '主页IP · 浙江' in space_auth['text'], f'Expected 主页IP · 浙江, got {space_auth}'
        page.screenshot(path=str(ARTIFACTS_DIR / '04_space_home_ip.png'))

        # Sync shared GM storage across origins (t.bilibili.com, www.bilibili.com) just like Tampermonkey
        page.wait_for_timeout(300)
        page.add_init_script(f"window.__BILI_IP_SHARED_INIT__ = {json.dumps(shared_store, ensure_ascii=False)};")

        # ==========================================================
        # 3. SPACE DYNAMIC TAB: Home IP vs Publish IP distinction
        # ==========================================================
        print('[3] Testing Space Dynamic Tab (/946974/dynamic)...')
        page.goto('https://space.bilibili.com/946974/dynamic', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(4500)
        dyn_space = page.evaluate("""() => {
            const pubBadges = [...document.querySelectorAll('.bili-dyn-item [data-bili-ip-kind="publish"]')].map(e => e.textContent.trim());
            const homeBadges = [...document.querySelectorAll('.bili-dyn-item [data-bili-ip-kind="home"]')].map(e => e.textContent.trim());
            return { pubCount: pubBadges.length, homeCount: homeBadges.length, pubSample: pubBadges.slice(0, 4), homeSample: homeBadges.slice(0, 4) };
        }""")
        print('  Space Dynamic badges:', dyn_space)
        assert dyn_space['pubCount'] >= 1 and dyn_space['homeCount'] >= 1, f'Expected both Home & Publish badges on dynamic tab, got {dyn_space}'
        page.screenshot(path=str(ARTIFACTS_DIR / '05_space_dynamic.png'))

        # ==========================================================
        # 4. T.BILIBILI.COM + CLASSIC HOVER CARD
        # ==========================================================
        print('[4] Testing t.bilibili.com + Classic Hover Card...')
        page.goto('https://t.bilibili.com/', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(4000)
        dyn_feed = page.evaluate("""() => {
            const pub = [...document.querySelectorAll('.bili-dyn-item [data-bili-ip-kind="publish"]')].map(e => e.textContent.trim());
            const home = [...document.querySelectorAll('.bili-dyn-item [data-bili-ip-kind="home"]')].map(e => e.textContent.trim());
            return { pubCount: pub.length, homeCount: home.length, pubSample: pub.slice(0, 4), homeSample: home.slice(0, 4) };
        }""")
        print('  t.bilibili.com badges:', dyn_feed)
        assert dyn_feed['homeCount'] >= 1, f'Expected Home IP badges on t.bilibili.com, got {dyn_feed}'

        dyn_hover_box = page.evaluate("""() => {
            const el = document.querySelector('.bili-dyn-item__avatar, .bili-dyn-title__text');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }""")
        if dyn_hover_box:
            page.mouse.move(dyn_hover_box['x'], dyn_hover_box['y'])
            page.wait_for_timeout(2000)
        classic_hover = page.evaluate("""() => {
            const b = document.querySelector('.bili-user-profile [data-bili-ip-kind="home"]');
            const inHeader = !!document.querySelector('.bili-user-profile-view__info__header [data-bili-ip-kind]');
            return b ? { text: b.textContent.trim(), inHeader } : null;
        }""")
        print('  t.bilibili.com hover card:', classic_hover)
        assert classic_hover and '主页IP' in classic_hover['text'] and not classic_hover['inHeader'], f'Expected 主页IP row outside header on classic hover card, got {classic_hover}'
        page.screenshot(path=str(ARTIFACTS_DIR / '06_dynamic_feed_and_hover.png'))

        # ==========================================================
        # 5. OPUS PAGE + OPUS COMMENTS
        # ==========================================================
        print('[5] Testing Opus Page (1271245104890249267)...')
        page.goto('https://www.bilibili.com/opus/1271245104890249267', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(4000)
        page.evaluate('window.scrollTo(0, 800)')
        page.wait_for_timeout(2500)
        opus_info = page.evaluate("""() => {
            const home = document.querySelector('.opus-module-author [data-bili-ip-kind="home"]')?.textContent?.trim() || null;
            const host = document.querySelector('bili-comments');
            const cBadges = [];
            for (const t of (host?.shadowRoot?.querySelectorAll('bili-comment-thread-renderer') || [])) {
                const c = t.shadowRoot?.querySelector('bili-comment-renderer');
                const act = c?.shadowRoot?.querySelector('bili-comment-action-buttons-renderer');
                const b = act?.shadowRoot?.querySelector('[data-bili-ip-kind="publish"]');
                if (b) cBadges.push(b.textContent.trim());
            }
            return { opusAuthorHome: home, opusCommentBadges: cBadges.slice(0, 5), count: cBadges.length };
        }""")
        print('  Opus info:', opus_info)
        assert opus_info['opusAuthorHome'] and '主页IP' in opus_info['opusAuthorHome'], f'Expected Opus author Home IP, got {opus_info}'
        assert opus_info['count'] >= 1, f'Expected Opus comment Publish IP badges, got {opus_info}'
        page.screenshot(path=str(ARTIFACTS_DIR / '07_opus_page.png'))

        # ==========================================================
        # 6. HOME PAGE + POPULAR PAGE (Video Cards Publish IP)
        # ==========================================================
        print('[6] Testing Home Page (www.bilibili.com)...')
        page.goto('https://www.bilibili.com/', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => document.querySelectorAll('.bili-video-card [data-bili-ip-kind=\"publish\"]').length >= 3",
            timeout=12000,
        )
        page.wait_for_timeout(500)
        assert_navbar_intact(page, 'Home page')
        home_cards = page.evaluate("""() => {
            const badges = [...document.querySelectorAll('.bili-video-card [data-bili-ip-kind="publish"]')].map(e => e.textContent.trim());
            return { count: badges.length, sample: badges.slice(0, 6) };
        }""")
        print('  Home cards:', home_cards)
        assert home_cards['count'] >= 3, f'Expected >=3 Home video cards with Publish IP, got {home_cards}'
        page.screenshot(path=str(ARTIFACTS_DIR / '08_home_cards.png'))

        print('[7] Testing Popular Page (www.bilibili.com/v/popular/all)...')
        page.goto('https://www.bilibili.com/v/popular/all', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(4000)
        pop_cards = page.evaluate("""() => {
            const badges = [...document.querySelectorAll('.video-card [data-bili-ip-kind="publish"], .bili-video-card [data-bili-ip-kind="publish"]')].map(e => e.textContent.trim());
            return { count: badges.length, sample: badges.slice(0, 6) };
        }""")
        print('  Popular cards:', pop_cards)
        assert pop_cards['count'] >= 3, f'Expected >=3 Popular video cards with Publish IP, got {pop_cards}'
        page.screenshot(path=str(ARTIFACTS_DIR / '09_popular_cards.png'))

        print('Page runtime errors:', page_errors)
        assert len(page_errors) == 0, f'Unexpected page errors: {page_errors}'

        browser.close()
        print('ALL E2E ASSERTIONS PASSED!')


if __name__ == '__main__':
    run_e2e()
