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


def _pb_varint(n: int) -> bytes:
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            break
    return bytes(out)


def _pb_bytes(field_no: int, data: bytes) -> bytes:
    return _pb_varint((field_no << 3) | 2) + _pb_varint(len(data)) + data


def _pb_int(field_no: int, val: int) -> bytes:
    return _pb_varint((field_no << 3) | 0) + _pb_varint(val)


def _build_dyn_detail_grpc(loc_text: str) -> bytes:
    author_msg = _pb_bytes(2, 'UP主'.encode('utf-8')) + _pb_bytes(14, loc_text.encode('utf-8'))
    mod_msg = _pb_int(1, 1) + _pb_bytes(2, author_msg)
    item_msg = _pb_int(1, 1) + _pb_bytes(3, mod_msg)
    reply_msg = _pb_bytes(1, item_msg)
    return b'\x00' + len(reply_msg).to_bytes(4, 'big') + reply_msg


def make_http_handler(mock_state):
    def handle_request(opts):
        url = opts.get('url', '')
        method = opts.get('method', 'GET').upper()
        headers = dict(opts.get('headers') or {})
        resp_type = opts.get('responseType', 'text')

        # Optional mock for app.bilibili.com/x/v2/space when testing authenticated Home IP rendering
        if mock_state['mock_space_tag'] and 'app.bilibili.com/x/v2/space' in url and 'access_key=' in url:
            if mock_state.get('space_delay_s', 0) > 0:
                time.sleep(mock_state['space_delay_s'])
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

        if mock_state['mock_space_tag'] and 'bilibili.app.dynamic.v2.Dynamic/DynDetail' in url:
            raw = _build_dyn_detail_grpc('IP属地：浙江')
            return {
                'status': 200,
                'responseBase64': base64.b64encode(raw).decode('ascii'),
                'responseText': '',
                'headers': '',
            }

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
    mock_state = {'mock_space_tag': False, 'space_delay_s': 0.0}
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
        # 1. VIDEO PAGE: Video Publish IP + Comments + Sub-replies + Hover
        # ==========================================================
        print('[1] Testing Video Page (BV1bLkWzBEx3)...')
        page.goto('https://www.bilibili.com/video/BV1bLkWzBEx3', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => !!document.querySelector('.video-info-detail-list [data-bili-ip-kind=\"publish\"]')",
            timeout=15000,
        )
        page.wait_for_timeout(800)
        assert_navbar_intact(page, 'Video normal load')

        vid_meta_badges = page.evaluate("""() => {
            const meta = document.querySelector('.video-info-detail-list');
            const up = document.querySelector('.up-detail-top');
            return {
                videoPubBadges: [...(meta?.querySelectorAll('[data-bili-ip-kind="publish"]') || [])].map(e => e.textContent.trim()),
                upBadges: [...(up?.querySelectorAll('[data-bili-ip-kind]') || [])].map(e => e.textContent.trim()),
                recBadges: [...document.querySelectorAll('.video-page-card-small [data-bili-ip-kind]')].map(e => e.textContent.trim()),
            };
        }""")
        print('  Video header/non-App check:', vid_meta_badges)
        assert any(t == 'IP属地：浙江' for t in vid_meta_badges['videoPubBadges']), f'Expected IP属地：浙江, got {vid_meta_badges}'
        assert len(vid_meta_badges['upBadges']) == 0, f'Expected 0 UP bar badges (App parity), got {vid_meta_badges}'
        assert len(vid_meta_badges['recBadges']) == 0, f'Expected 0 sidebar rec badges (App parity), got {vid_meta_badges}'
        page.screenshot(path=str(ARTIFACTS_DIR / '01_video_header_and_rec.png'))

        # Hover video UP avatar to verify .user-card-m-exp hover card (unauth state)
        up_box = page.evaluate("""() => {
            const el = document.querySelector('.up-info-container .up-avatar, .up-detail-top .up-name, .up-avatar');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }""")
        assert up_box is not None, 'Could not find video UP avatar/name to hover'
        page.mouse.move(up_box['x'], up_box['y'])
        page.wait_for_function(
            "() => !!document.querySelector('.user-card-m-exp.card-loaded [data-bili-ip-kind=\"auth\"]')",
            timeout=10000,
        )
        up_hover_unauth = page.evaluate("""() => {
            const card = document.querySelector('.user-card-m-exp.card-loaded');
            const b = card?.querySelector('[data-bili-ip-kind]');
            const inUser = !!card?.querySelector('.user [data-bili-ip-kind]');
            const nextCls = (b?.closest('[data-bili-ip-slot]') || b)?.nextElementSibling?.className || '';
            return b ? { kind: b.getAttribute('data-bili-ip-kind'), text: b.textContent.trim(), inUser, nextCls } : null;
        }""")
        print('  Video UP hover card (unauth):', up_hover_unauth)
        assert up_hover_unauth and up_hover_unauth['kind'] == 'auth' and up_hover_unauth['text'] == 'IP属地：点击扫码授权' and not up_hover_unauth['inUser'], (
            f'Expected auth row inside .user-card-m-exp .info above .btn-box, got {up_hover_unauth}'
        )
        page.mouse.move(10, 10)
        page.wait_for_timeout(400)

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
            "() => !!document.querySelector('.video-info-detail-list [data-bili-ip-kind=\"publish\"]')",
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
                rec: [...document.querySelectorAll('.video-page-card-small [data-bili-ip-kind]')].map(e => e.textContent.trim()),
            };
        }""")
        print('  Delayed bundle stats:', {'delayedCount': len(delayed_urls), **pre_check})
        assert len(delayed_urls) >= 1, f'Expected to intercept at least 1 video bundle JS, got {delayed_urls}'
        assert pre_check['pre'] and pre_check['pre']['maxBadgesWhileSsr'] == 0, (
            f'Badges mutated #app while data-server-rendered was still active: {pre_check}'
        )
        assert any(t == 'IP属地：广西' for t in pre_check['pub']), f'Missing IP属地：广西 after delayed hydration: {pre_check}'
        assert len(pre_check['up']) == 0 and len(pre_check['rec']) == 0, f'Unexpected non-App badges: {pre_check}'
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
            let homeCount = 0;
            for (const t of threads) {
                const c = t.shadowRoot?.querySelector('bili-comment-renderer');
                const ui = c?.shadowRoot?.querySelector('bili-comment-user-info');
                if (ui?.shadowRoot?.querySelector('[data-bili-ip-kind="home"]')) homeCount++;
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
            return { threadCount: threads.length, topBadgeCount: topBadges.length, subBadgeCount: subBadges.length, homeCount, topSample: topBadges.slice(0, 5), subSample: subBadges.slice(0, 5) };
        }""")
        print('  Comments stats:', comment_stats)
        assert comment_stats.get('topBadgeCount', 0) >= 3, f'Expected >=3 top comment IPs, got {comment_stats}'
        assert comment_stats.get('subBadgeCount', 0) >= 1, f'Expected >=1 sub-reply IP, got {comment_stats}'
        assert comment_stats.get('homeCount', 0) == 0, f'Expected 0 commenter Home IPs (App parity), got {comment_stats}'
        assert all(t.startswith('IP属地：') for t in comment_stats['topSample']), f'Expected native IP属地： format: {comment_stats}'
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
        assert hover_unauth and hover_unauth['kind'] == 'auth' and hover_unauth['text'] == 'IP属地：点击扫码授权' and not hover_unauth['inTitle'], f'Expected clean auth row outside #title on hover card, got {hover_unauth}'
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
        assert space_auth and space_auth['kind'] == 'home' and space_auth['text'] == 'IP属地：浙江', f'Expected IP属地：浙江, got {space_auth}'
        page.screenshot(path=str(ARTIFACTS_DIR / '04_space_home_ip.png'))

        # Sync shared GM storage across origins (t.bilibili.com, www.bilibili.com) just like Tampermonkey
        page.wait_for_timeout(300)
        page.add_init_script(f"window.__BILI_IP_SHARED_INIT__ = {json.dumps(shared_store, ensure_ascii=False)};")

        # ==========================================================
        # 3. SPACE DYNAMIC TAB: App-parity Publish IP next to time only
        # ==========================================================
        print('[3] Testing Space Dynamic Tab (/946974/dynamic)...')
        page.goto('https://space.bilibili.com/946974/dynamic', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(4500)
        dyn_space = page.evaluate("""() => {
            const pubBadges = [...document.querySelectorAll('.bili-dyn-item [data-bili-ip-kind="publish"]')];
            const titleBadges = [...document.querySelectorAll('.bili-dyn-item .bili-dyn-title [data-bili-ip-kind]')];
            const firstBadge = pubBadges[0];
            const firstTime = firstBadge?.closest('.bili-dyn-item')?.querySelector('.bili-dyn-time');
            const bcs = firstBadge ? getComputedStyle(firstBadge) : null;
            const tcs = firstTime ? getComputedStyle(firstTime) : null;
            return {
                pubCount: pubBadges.length,
                titleCount: titleBadges.length,
                pubSample: pubBadges.slice(0, 4).map(e => e.textContent.trim()),
                typoMatch: !!(bcs && tcs && bcs.fontSize === tcs.fontSize && bcs.lineHeight === tcs.lineHeight),
                badgeTypo: bcs ? { fontSize: bcs.fontSize, lineHeight: bcs.lineHeight } : null,
                timeTypo: tcs ? { fontSize: tcs.fontSize, lineHeight: tcs.lineHeight } : null,
            };
        }""")
        print('  Space Dynamic badges:', dyn_space)
        assert dyn_space['pubCount'] >= 1 and any(t.startswith('IP属地：') for t in dyn_space['pubSample']), f'Expected native IP属地： badges on dynamic tab, got {dyn_space}'
        assert dyn_space['titleCount'] == 0, f'Expected 0 badges on .bili-dyn-title (App parity), got {dyn_space}'
        assert dyn_space['typoMatch'], f'Dynamic badge typography mismatch: {dyn_space}'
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
            const titleBadges = [...document.querySelectorAll('.bili-dyn-title [data-bili-ip-kind]')].length;
            return { pubCount: pub.length, homeCount: home.length, titleBadges, pubSample: pub.slice(0, 4) };
        }""")
        print('  t.bilibili.com badges:', dyn_feed)
        assert dyn_feed['homeCount'] == 0 and dyn_feed['titleBadges'] == 0, f'Expected 0 author Home IP badges on dynamic feed (App parity), got {dyn_feed}'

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
        assert classic_hover and classic_hover['text'].startswith('IP属地：') and not classic_hover['inHeader'], f'Expected native IP属地 row outside header on classic hover card, got {classic_hover}'
        page.screenshot(path=str(ARTIFACTS_DIR / '06_dynamic_feed_and_hover.png'))

        # ==========================================================
        # 4b. DYNAMIC DETAIL TYPOGRAPHY REGRESSION (t.bilibili.com/1279100011662016553)
        # ==========================================================
        print('[4b] Testing Dynamic Detail Typography (t.bilibili.com/1279100011662016553)...')
        page.goto('https://t.bilibili.com/1279100011662016553', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => !!document.querySelector('.bili-dyn-item [data-bili-ip-slot=\"dyn-pub-ip\"]')",
            timeout=12000,
        )
        page.wait_for_timeout(500)
        dyn_detail_typo = page.evaluate("""() => {
            const badge = document.querySelector('.bili-dyn-item [data-bili-ip-slot="dyn-pub-ip"]');
            const timeEl = document.querySelector('.bili-dyn-item .bili-dyn-time');
            const bcs = badge ? getComputedStyle(badge) : null;
            const tcs = timeEl ? getComputedStyle(timeEl) : null;
            return {
                text: badge?.textContent?.trim() || '',
                badgeTypo: bcs ? { fontSize: bcs.fontSize, lineHeight: bcs.lineHeight } : null,
                timeTypo: tcs ? { fontSize: tcs.fontSize, lineHeight: tcs.lineHeight } : null,
            };
        }""")
        print('  Dynamic detail typography:', dyn_detail_typo)
        assert dyn_detail_typo['text'].startswith('IP属地：'), f'Expected dynamic detail IP, got {dyn_detail_typo}'
        assert dyn_detail_typo['badgeTypo'] == dyn_detail_typo['timeTypo'], (
            f'Typography mismatch with .bili-dyn-time: {dyn_detail_typo}'
        )
        page.screenshot(path=str(ARTIFACTS_DIR / '06b_dynamic_detail_typography.png'))

        # ==========================================================
        # 5. OPUS PAGE + OPUS COMMENTS
        # ==========================================================
        print('[5] Testing Opus Page (1271245104890249267)...')
        page.goto('https://www.bilibili.com/opus/1271245104890249267', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => !!document.querySelector('.opus-module-author [data-bili-ip-kind=\"publish\"]')",
            timeout=12000,
        )
        page.evaluate('window.scrollTo(0, 800)')
        page.wait_for_timeout(2500)
        opus_info = page.evaluate("""() => {
            const pub = document.querySelector('.opus-module-author [data-bili-ip-kind="publish"]')?.textContent?.trim() || null;
            const nameBadges = document.querySelectorAll('.opus-module-author__name ~ [data-bili-ip-kind], .opus-module-author [data-bili-ip-kind="home"]').length;
            const host = document.querySelector('bili-comments');
            const cBadges = [];
            for (const t of (host?.shadowRoot?.querySelectorAll('bili-comment-thread-renderer') || [])) {
                const c = t.shadowRoot?.querySelector('bili-comment-renderer');
                const act = c?.shadowRoot?.querySelector('bili-comment-action-buttons-renderer');
                const b = act?.shadowRoot?.querySelector('[data-bili-ip-kind="publish"]');
                if (b) cBadges.push(b.textContent.trim());
            }
            return { opusPub: pub, nameBadges, opusCommentBadges: cBadges.slice(0, 5), count: cBadges.length };
        }""")
        print('  Opus info:', opus_info)
        assert opus_info['opusPub'] == 'IP属地：浙江', f'Expected Opus Publish IP IP属地：浙江, got {opus_info}'
        assert opus_info['nameBadges'] == 0, f'Expected 0 author name badges on Opus, got {opus_info}'
        assert opus_info['count'] >= 1 and all(t.startswith('IP属地：') for t in opus_info['opusCommentBadges']), f'Expected Opus comment IP属地 badges, got {opus_info}'
        page.screenshot(path=str(ARTIFACTS_DIR / '07_opus_page.png'))

        # ==========================================================
        # 6. HOME PAGE: Navbar intact & ZERO clutter on video cards
        # ==========================================================
        print('[6] Testing Home Page (www.bilibili.com)...')
        page.goto('https://www.bilibili.com/', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => document.querySelectorAll('.bili-video-card').length >= 6",
            timeout=12000,
        )
        page.wait_for_timeout(1500)
        assert_navbar_intact(page, 'Home page')
        home_cards = page.evaluate("""() => {
            const cardCount = document.querySelectorAll('.bili-video-card').length;
            const badges = [...document.querySelectorAll('.bili-video-card [data-bili-ip-kind]')].map(e => e.textContent.trim());
            return { cardCount, badgeCount: badges.length };
        }""")
        print('  Home cards:', home_cards)
        assert home_cards['cardCount'] >= 6 and home_cards['badgeCount'] == 0, f'Expected 0 Home video card badges (App parity), got {home_cards}'
        page.screenshot(path=str(ARTIFACTS_DIR / '08_home_cards.png'))

        # Hover navbar self avatar to verify .avatar-panel-popover Home IP
        nav_avatar_box = page.evaluate("""() => {
            const el = document.querySelector('.header-avatar-wrap .header-entry-mini, .header-avatar-wrap');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }""")
        assert nav_avatar_box is not None, 'Could not find navbar avatar element'
        page.mouse.move(nav_avatar_box['x'], nav_avatar_box['y'])
        page.wait_for_function(
            """() => {
                const pop = document.querySelector('.avatar-panel-popover');
                const b = pop?.querySelector('[data-bili-ip-kind="home"]');
                const r = pop?.getBoundingClientRect();
                return !!(b && r && r.height > 100 && getComputedStyle(pop).display !== 'none');
            }""",
            timeout=10000,
        )
        page.wait_for_timeout(350)
        nav_popover_info = page.evaluate("""() => {
            const pop = document.querySelector('.avatar-panel-popover');
            const coins = pop?.querySelector('.coins-item');
            const b = coins?.querySelector('[data-bili-ip-kind="home"]');
            const coinLink = coins?.querySelector('a:last-of-type');
            const br = b?.getBoundingClientRect();
            const cr = coinLink?.getBoundingClientRect();
            return b ? {
                kind: b.getAttribute('data-bili-ip-kind'),
                text: b.textContent.trim(),
                inCoinsRow: true,
                alignedY: !!(br && cr && Math.abs(br.top - cr.top) <= 4),
            } : null;
        }""")
        print('  Navbar avatar popover:', nav_popover_info)
        assert nav_popover_info and nav_popover_info['inCoinsRow'] and nav_popover_info['text'].startswith('IP属地:') and nav_popover_info['alignedY'], (
            f'Expected inline IP属地 aligned with coins row inside .avatar-panel-popover, got {nav_popover_info}'
        )
        page.screenshot(path=str(ARTIFACTS_DIR / '08b_navbar_avatar_popover.png'))
        page.mouse.move(10, 10)
        page.wait_for_timeout(300)

        # ==========================================================
        # 7. VIDEO UP HOVER CARD + ZERO-BOUNCE SHIMMER ON DYNAMIC CARD
        # ==========================================================
        print('[7] Testing Video UP Hover Card Authenticated (BV1bLkWzBEx3)...')
        page.goto('https://www.bilibili.com/video/BV1bLkWzBEx3', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_function(
            "() => !!document.querySelector('.video-info-detail-list [data-bili-ip-kind=\"publish\"]') && !!document.querySelector('.up-avatar')",
            timeout=15000,
        )
        page.wait_for_timeout(800)
        up_auth_box = page.evaluate("""() => {
            const el = document.querySelector('.up-avatar');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }""")
        assert up_auth_box is not None
        page.mouse.move(up_auth_box['x'], up_auth_box['y'])
        page.wait_for_function(
            "() => !!document.querySelector('.user-card-m-exp.card-loaded [data-bili-ip-kind=\"home\"]')",
            timeout=10000,
        )
        up_hover_auth = page.evaluate("""() => {
            const card = document.querySelector('.user-card-m-exp.card-loaded');
            const b = card?.querySelector('[data-bili-ip-kind="home"]');
            const inUser = !!card?.querySelector('.user [data-bili-ip-kind]');
            const nextCls = (b?.closest('[data-bili-ip-slot]') || b)?.nextElementSibling?.className || '';
            return b ? { kind: b.getAttribute('data-bili-ip-kind'), text: b.textContent.trim(), inUser, nextCls } : null;
        }""")
        print('  Video UP hover card (auth):', up_hover_auth)
        assert up_hover_auth and up_hover_auth['text'] == 'IP属地：浙江' and not up_hover_auth['inUser'] and 'btn-box' in up_hover_auth['nextCls'], (
            f'Expected authenticated IP属地：浙江 above .btn-box on video UP hover card, got {up_hover_auth}'
        )
        page.screenshot(path=str(ARTIFACTS_DIR / '01c_video_up_hover_card.png'))

        print('[7b] Testing Zero-Bounce Loading Shimmer on .bili-user-profile (t.bilibili.com)...')
        shared_store.pop('bili_ip_cache_v1', None)
        bounce_page = ctx.new_page()
        bounce_page.on('pageerror', lambda err: page_errors.append(str(err)))
        bounce_page.add_init_script(f"window.__BILI_IP_SHARED_INIT__ = {json.dumps(shared_store, ensure_ascii=False)};")
        bounce_page.add_init_script("""
        (() => {
          if (location.hostname === 't.bilibili.com') {
            try { localStorage.removeItem('__bili_ip_test__bili_ip_cache_v1'); } catch {}
          }
          const st = { sawLoading: false, loadingHeight: null, loadedHeight: null, log: [] };
          const save = () => {
            if (document.documentElement) {
              document.documentElement.dataset.biliIpBounceCheck = JSON.stringify(st);
            }
          };
          const inspect = () => {
            const card = document.querySelector('.bili-user-profile');
            if (!card) return false;
            const b = card.querySelector('[data-bili-ip-kind]');
            const kind = b ? b.getAttribute('data-bili-ip-kind') : null;
            const h = Math.round(card.getBoundingClientRect().height * 10) / 10;
            st.log.push([Math.round(performance.now()), kind, h]);
            save();
            if (kind === 'loading' && h > 0 && !st.sawLoading) {
              st.sawLoading = true;
              st.loadingHeight = h;
              save();
            } else if (kind === 'home' && h > 0) {
              st.loadedHeight = h;
              save();
              return true;
            }
            return false;
          };
          document.addEventListener('DOMContentLoaded', () => {
            const mo = new MutationObserver(() => {
              if (inspect()) mo.disconnect();
            });
            mo.observe(document.body || document.documentElement, {
              childList: true,
              subtree: true,
              attributes: true,
              attributeFilter: ['style', 'class', 'data-bili-ip-kind'],
            });
          }, { once: true });
        })();
        """)
        mock_state['space_delay_s'] = 1.4
        try:
            bounce_page.goto('https://t.bilibili.com/', wait_until='load', timeout=30000)
            bounce_page.wait_for_selector('.bili-dyn-item__avatar, .bili-dyn-title__text', timeout=15000)
            bounce_page.wait_for_timeout(1300)
            dyn_box = bounce_page.evaluate("""() => {
                const el = document.querySelector('.bili-dyn-item__avatar, .bili-dyn-title__text');
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
            }""")
            assert dyn_box is not None
            bounce_page.mouse.move(dyn_box['x'], dyn_box['y'])
            bounce_page.wait_for_function(
                "() => !!document.querySelector('.bili-user-profile [data-bili-ip-kind=\"home\"]')",
                timeout=10000,
            )
            bounce = bounce_page.evaluate("""() => {
                try {
                    const raw = document.documentElement?.dataset?.biliIpBounceCheck;
                    return raw ? JSON.parse(raw) : null;
                } catch { return null; }
            }""")
            print('  .bili-user-profile zero-bounce check:', bounce)
            assert bounce and bounce['sawLoading'] and bounce['loadingHeight'] and bounce['loadedHeight'], (
                f'Expected loading skeleton transition on uncached .bili-user-profile, got {bounce}'
            )
            assert abs(bounce['loadedHeight'] - bounce['loadingHeight']) <= 1, (
                f'Hover card height bounced during load: {bounce}'
            )
        finally:
            mock_state['space_delay_s'] = 0.0
            bounce_page.close()

        print('Page runtime errors:', page_errors)
        assert len(page_errors) == 0, f'Unexpected page errors: {page_errors}'

        browser.close()
        print('ALL E2E ASSERTIONS PASSED!')


if __name__ == '__main__':
    run_e2e()
