import test from 'node:test';
import assert from 'node:assert/strict';

import { md5, appSign } from '../src/core/md5.js';
import { normalizeLocation, extractBvid, extractMidFromUrl } from '../src/core/location.js';
import { encodeQrMatrix } from '../src/core/qr.js';
import {
  pbStr,
  pbInt,
  pbBytes,
  pbConcat,
  grpcFrame,
  extractDynDetailLocationFromGrpc,
} from '../src/core/protobuf.js';
import { TtlCache, RequestQueue, sharedCache } from '../src/core/cache.js';
import { saveSettings } from '../src/core/gm.js';
import {
  parseSpaceTagLocation,
  getCachedHomeIp,
  generateBuvid,
  getOrCreateBuvid,
  generateBiliTraceId,
} from '../src/core/api.js';
import { passiveStore } from '../src/core/interceptor.js';
import {
  isHostHydrating,
  isDocumentHydrating,
  createHydrationGate,
} from '../src/core/hydration.js';
import { parseColorLuminance } from '../src/ui/settingsModal.js';
import { injectBbCommentLocationHtml } from '../src/modules/comments.js';

test('md5 & appSign match bilibili-API-collect/docs/misc/sign/APP.md exact vector', () => {
  assert.equal(md5('hello'), '5d41402abc4b2a76b9719d911017c592');
  const qs = appSign(
    { id: 114514, str: '1919810', test: 'いいよ，こいよ' },
    '1d8b6e7d45233436',
    '560c52ccd288fed045859ed18bffd973'
  );
  const sp = new URLSearchParams(qs);
  assert.equal(sp.get('sign'), '01479cf20504d865519ac50f33ba3a7d');
});

test('normalizeLocation strips prefixes, separates view counts, and rejects non-location labels', () => {
  assert.equal(normalizeLocation('IP属地：广东'), '广东');
  assert.equal(normalizeLocation('IP属地: 中国香港'), '中国香港');
  assert.equal(normalizeLocation('发布于 浙江'), '浙江');
  assert.equal(normalizeLocation('IP：江苏'), '江苏');
  assert.equal(normalizeLocation('  上海  '), '上海');
  assert.equal(normalizeLocation('20浏览 IP属地：广东'), '广东');
  assert.equal(normalizeLocation('1.2万浏览 · IP属地：中国香港'), '中国香港');
  assert.equal(normalizeLocation('2026年08月23日 15:16 · 20浏览 IP属地：广东'), '广东');
  assert.equal(normalizeLocation('IP属地：广东 · 20浏览'), '广东');
  assert.equal(normalizeLocation('20浏览'), '');
  assert.equal(normalizeLocation('1.2万浏览'), '');
  assert.equal(normalizeLocation('2026年08月23日 15:16'), '');
  assert.equal(normalizeLocation(''), '');
  assert.equal(normalizeLocation(null), '');
});

test('extractBvid and extractMidFromUrl handle typical Bilibili URLs', () => {
  assert.equal(extractBvid('https://www.bilibili.com/video/BV1bLkWzBEx3/?spm=1'), 'BV1bLkWzBEx3');
  assert.equal(extractBvid('/video/BV1xw4W6VEYm'), 'BV1xw4W6VEYm');
  assert.equal(extractBvid('https://www.bilibili.com/opus/123'), null);
  assert.equal(extractMidFromUrl('//space.bilibili.com/946974/dynamic'), '946974');
  assert.equal(extractMidFromUrl('https://space.bilibili.com/3494379073309365'), '3494379073309365');
  assert.equal(extractMidFromUrl('https://www.bilibili.com'), null);
});

test('encodeQrMatrix encodes TV auth URL with valid finder, format, and V7 version patterns', () => {
  const url = 'https://passport.bilibili.com/x/passport-tv-login/h5/qrcode/auth?auth_code=0123456789abcdef0123456789abcdef';
  const matrix = encodeQrMatrix(url);
  const n = matrix.length;
  assert.equal(n, 45, `Expected Version 7 (45x45) for 107-byte TV URL, got ${n}`);
  // Top-left 7x7 finder corners must be dark
  assert.equal(matrix[0][0], 1);
  assert.equal(matrix[0][6], 1);
  assert.equal(matrix[6][0], 1);
  assert.equal(matrix[3][3], 1);
  assert.equal(matrix[1][1], 0);
  // Top-right & bottom-left finder centers
  assert.equal(matrix[3][n - 4], 1);
  assert.equal(matrix[n - 4][3], 1);
  // Format Copy 1 and Copy 2 must match identically
  const copy1 = [
    matrix[8][0], matrix[8][1], matrix[8][2], matrix[8][3], matrix[8][4], matrix[8][5], matrix[8][7], matrix[8][8],
    matrix[7][8], matrix[5][8], matrix[4][8], matrix[3][8], matrix[2][8], matrix[1][8], matrix[0][8],
  ].join('');
  const copy2 = [
    matrix[n - 1][8], matrix[n - 2][8], matrix[n - 3][8], matrix[n - 4][8], matrix[n - 5][8], matrix[n - 6][8], matrix[n - 7][8],
    matrix[8][n - 8], matrix[8][n - 7], matrix[8][n - 6], matrix[8][n - 5], matrix[8][n - 4], matrix[8][n - 3], matrix[8][n - 2], matrix[8][n - 1],
  ].join('');
  assert.equal(copy1, copy2);
  // V7 Version Info blocks must be symmetric transposes
  for (let r = 0; r < 6; r++) {
    for (let c = 0; c < 3; c++) {
      assert.equal(matrix[r][n - 11 + c], matrix[n - 11 + c][r]);
    }
  }
});

test('protobuf DynDetailReply parser extracts ptime_location_text and normalizes prefixed views', () => {
  const authorMsg = pbConcat(pbStr(2, 'UP主'), pbStr(14, 'IP属地：浙江'));
  const modMsg = pbConcat(pbInt(1, 1), pbBytes(2, authorMsg));
  const itemMsg = pbConcat(pbInt(1, 1), pbBytes(3, modMsg));
  const replyMsg = pbBytes(1, itemMsg);
  const framed = grpcFrame(replyMsg);
  assert.equal(extractDynDetailLocationFromGrpc(framed), 'IP属地：浙江');

  const viewAuthorMsg = pbConcat(pbStr(2, 'UP主'), pbStr(14, '20浏览 IP属地：广东'));
  const viewModMsg = pbConcat(pbInt(1, 1), pbBytes(2, viewAuthorMsg));
  const viewItemMsg = pbConcat(pbInt(1, 1), pbBytes(3, viewModMsg));
  const viewFramed = grpcFrame(pbBytes(1, viewItemMsg));
  assert.equal(normalizeLocation(extractDynDetailLocationFromGrpc(viewFramed)), '广东');
});

test('parseSpaceTagLocation checks both space_tag and space_tag_bottom', () => {
  assert.equal(
    parseSpaceTagLocation({
      data: { card: { space_tag: [{ type: 'honour', title: '百大' }, { type: 'location', title: 'IP属地：浙江' }] } },
    }),
    '浙江'
  );
  assert.equal(
    parseSpaceTagLocation({
      data: { card: { space_tag: [], space_tag_bottom: [{ type: 'location', title: 'IP属地：北京' }] } },
    }),
    '北京'
  );
  assert.equal(parseSpaceTagLocation({ data: { card: { space_tag: [] } } }), '');
});

test('TtlCache expires entries and RequestQueue deduplicates in-flight calls', async () => {
  const cache = new TtlCache({ maxMemory: 10, persist: false });
  cache.set('k1', '广东', 50);
  assert.equal(cache.get('k1'), '广东');
  await new Promise((r) => setTimeout(r, 70));
  assert.equal(cache.get('k1'), undefined);

  const q = new RequestQueue({ concurrency: 2, intervalMs: 10 });
  let calls = 0;
  const fn = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 25));
    return '浙江';
  };
  const [a, b, c] = await Promise.all([q.run('same', fn), q.run('same', fn), q.run('same', fn)]);
  assert.equal(calls, 1);
  assert.deepEqual([a, b, c], ['浙江', '浙江', '浙江']);
});

test('passiveStore ingests comments, sub-replies, related videos, and dynamics', () => {
  passiveStore.ingestUrlAndJson('https://api.bilibili.com/x/v2/reply/wbi/main?oid=1', {
    data: {
      replies: [
        {
          rpid_str: '1001',
          mid: 888,
          content: { message: '太棒了  视频' },
          reply_control: { location: 'IP属地：广东', time_desc: '2026-12-05 11:44' },
          replies: [
            {
              rpid_str: '1002',
              mid: 999,
              content: { message: '确实如此' },
              reply_control: { location: 'IP属地：上海', time_desc: '2026-12-05 12:00' },
            },
          ],
        },
      ],
    },
  });
  assert.equal(passiveStore.lookupReplyLocation({ rpid: '1001' }), '广东');
  assert.equal(
    passiveStore.lookupReplyLocation({ mid: '888', text: '太棒了视频' }),
    '广东'
  );
  assert.equal(
    passiveStore.lookupReplyLocation({ mid: '999', timeText: '2026-12-05 12:00' }),
    '上海'
  );

  passiveStore.ingestUrlAndJson('https://api.bilibili.com/x/web-interface/view/detail?bvid=BV1xxx', {
    data: {
      View: { bvid: 'BV1bLkWzBEx3', pub_location: '' },
      Related: [{ bvid: 'BV1k9wDzKEvS', pub_location: '浙江' }],
    },
  });
  assert.equal(passiveStore.getVideoLocation('BV1k9wDzKEvS'), '浙江');

  passiveStore.ingestUrlAndJson('https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space', {
    data: {
      items: [
        {
          id_str: '1279022435917627496',
          type: 'DYNAMIC_TYPE_AV',
          modules: {
            module_author: { mid: 946974, name: '影视飓风', pub_time: '12小时前', pub_location_text: '' },
            module_dynamic: { major: { archive: { bvid: 'BV1bLkWzBEx3' } } },
          },
        },
      ],
    },
  });
  const dyn = passiveStore.dynamics.get('1279022435917627496');
  assert.equal(dyn?.bvid, 'BV1bLkWzBEx3');
  assert.equal(dyn?.mid, '946974');
});

function createMockSsrDom({ ssrAttr = false, insertScripts = null, readyState = 'loading' } = {}) {
  const attrs = new Map();
  if (ssrAttr) attrs.set('data-server-rendered', 'true');

  const app = {
    id: 'app',
    parentNode: null,
    firstElementChild: null,
    getAttribute(name) {
      return attrs.has(name) ? attrs.get(name) : null;
    },
    setAttribute(name, val) {
      attrs.set(name, String(val));
    },
    removeAttribute(name) {
      attrs.delete(name);
    },
  };

  const child = {
    parentNode: app,
    getAttribute() {
      return null;
    },
  };
  app.firstElementChild = child;

  const doc = {
    readyState,
    getElementById(id) {
      return id === 'app' ? app : null;
    },
    querySelector(sel) {
      if (sel === '[data-server-rendered]' && attrs.has('data-server-rendered')) {
        return app;
      }
      return null;
    },
  };

  const win = {
    __INITIAL_STATE__: insertScripts ? { insertScripts } : undefined,
  };

  return { win, doc, app, child };
}

test('hydration: data-server-rendered blocks host and document until removed', () => {
  const { win, doc, app, child } = createMockSsrDom({ ssrAttr: true });
  assert.equal(isHostHydrating(child, win, doc), true);
  assert.equal(isDocumentHydrating(win, doc), true);

  app.removeAttribute('data-server-rendered');
  assert.equal(isHostHydrating(child, win, doc), false);
  assert.equal(isDocumentHydrating(win, doc), false);
});

test('hydration: traverses ShadowRoot host boundaries to detect data-server-rendered ancestor', () => {
  const { win, doc, app, child } = createMockSsrDom({ ssrAttr: true });
  const shadowHost = { parentNode: child };
  const shadowRoot = { parentNode: null, host: shadowHost };
  const shadowChild = { parentNode: shadowRoot };

  assert.equal(isHostHydrating(shadowChild, win, doc), true);
  app.removeAttribute('data-server-rendered');
  assert.equal(isHostHydrating(shadowChild, win, doc), false);
});

test('hydration: deferred __INITIAL_STATE__.insertScripts blocks until Vue 2 or Vue 3 mounts', () => {
  const { win, doc, app, child } = createMockSsrDom({
    ssrAttr: false,
    insertScripts: ['//s1.hdslb.com/bfs/static/jinkela/video/video.mock.js'],
  });

  assert.equal(isHostHydrating(child, win, doc), true);
  assert.equal(isDocumentHydrating(win, doc), true);

  app.__vue__ = { _isVue: true };
  assert.equal(isHostHydrating(child, win, doc), false);
  assert.equal(isDocumentHydrating(win, doc), false);

  delete app.__vue__;
  assert.equal(isHostHydrating(child, win, doc), true);

  app.__vue_app__ = { _instance: {} };
  assert.equal(isHostHydrating(child, win, doc), false);
});

test('hydration gate: never bypassed by timeout while SSR active, and requires fresh settleMs post-hydration', () => {
  let clock = 1000;
  const { win, doc, app, child } = createMockSsrDom({
    ssrAttr: true,
    insertScripts: ['//s1.hdslb.com/bfs/static/jinkela/video/video.mock.js'],
    readyState: 'interactive',
  });

  const gate = createHydrationGate({
    win,
    doc,
    postLoadWaitMs: 400,
    settleMs: 600,
    loadFallbackMs: 8000,
    now: () => clock,
  });

  // Before load & before hydration
  assert.equal(gate.canInject(child), false);

  // Page load completes at t=2000, but video.*.js hasn't hydrated yet
  gate.markLoaded(2000);
  clock = 15000; // far past postLoadWaitMs, loadFallbackMs, and settleMs
  assert.equal(gate.canInject(child), false, 'SSR marker must never be bypassed by timeouts');

  // Hydration finishes at t=15000: remove attribute + mount Vue
  app.removeAttribute('data-server-rendered');
  app.__vue__ = { _isVue: true };

  // First check after hydration starts fresh settle window and returns false
  assert.equal(gate.canInject(child), false, 'First check after hydration starts settle timer');
  clock = 15599;
  assert.equal(gate.canInject(child), false, 'Still within settleMs window');
  clock = 15600;
  assert.equal(gate.canInject(child), true, 'Allowed once settleMs elapses');
});

test('hydration gate: non-SSR complete page starts settle timer on first check and allows after settleMs', () => {
  let clock = 5000;
  const { win, doc, app, child } = createMockSsrDom({
    ssrAttr: false,
    insertScripts: null,
    readyState: 'complete',
  });
  // Even without #app or SSR markers
  const nonSsrDoc = {
    ...doc,
    getElementById: () => null,
    querySelector: () => null,
  };
  void app;

  const gate = createHydrationGate({
    win,
    doc: nonSsrDoc,
    settleMs: 600,
    now: () => clock,
  });

  assert.equal(gate.canInject(child), false, 'Starts settle window on first check');
  clock = 5599;
  assert.equal(gate.canInject(child), false);
  clock = 5600;
  assert.equal(gate.canInject(child), true);
});

test('getCachedHomeIp returns no_auth, null on miss, and ok synchronously when cached', () => {
  sharedCache.clear();
  saveSettings({ accessKey: '' });
  assert.deepEqual(getCachedHomeIp('946974'), { status: 'no_auth', location: '' });

  saveSettings({ accessKey: 'mock_key_abc' });
  assert.equal(getCachedHomeIp('946974'), null);

  sharedCache.set('home:946974', { status: 'ok', location: '浙江' }, 60000);
  assert.deepEqual(getCachedHomeIp('946974'), { status: 'ok', location: '浙江' });
  sharedCache.clear();
  saveSettings({ accessKey: '' });
});

test('parseColorLuminance distinguishes light, dark, and ignores transparent colors', () => {
  assert.ok(parseColorLuminance('#fff') > 250);
  assert.ok(parseColorLuminance('#FFFFFF') > 250);
  assert.ok(parseColorLuminance('rgb(241, 242, 243)') > 200);
  assert.ok(parseColorLuminance('#17181a') < 40);
  assert.ok(parseColorLuminance('rgb(10, 11, 12)') < 40);
  assert.ok(parseColorLuminance('rgba(23, 24, 26, 0.9)') < 40);
  assert.equal(parseColorLuminance('rgba(0, 0, 0, 0)'), null);
  assert.equal(parseColorLuminance('transparent'), null);
  assert.equal(parseColorLuminance(''), null);
});

test('generateBuvid, getOrCreateBuvid, and generateBiliTraceId match official format and persist', () => {
  const b1 = generateBuvid();
  const b2 = generateBuvid();
  assert.match(b1, /^XY[0-9A-F]{35}$/);
  assert.match(b2, /^XY[0-9A-F]{35}$/);
  assert.notEqual(b1, b2);
  assert.equal(b1[2], b1[7]);
  assert.equal(b1[3], b1[17]);
  assert.equal(b1[4], b1[27]);

  const p1 = getOrCreateBuvid();
  const p2 = getOrCreateBuvid();
  assert.match(p1, /^XY[0-9A-F]{35}$/);
  assert.equal(p1, p2);

  const t1 = generateBiliTraceId();
  const t2 = generateBiliTraceId();
  assert.match(t1, /^[0-9a-f]{32}:[0-9a-f]{16}:0:0$/);
  assert.match(t2, /^[0-9a-f]{32}:[0-9a-f]{16}:0:0$/);
  assert.notEqual(t1, t2);
});

test('injectBbCommentLocationHtml handles standard reply-time, variation time, escaping, and idempotency', () => {
  const standard = '<div class="info"><span class="reply-time">2026-12-20 10:00</span></div>';
  const out1 = injectBbCommentLocationHtml(standard, 'IP属地：广东');
  assert.ok(out1.includes('</span><span class="bili-ip-badge bili-ip-badge--publish"'));
  assert.ok(out1.includes('data-bili-ip-slot="comment-pub-ip"'));
  assert.ok(out1.includes('>IP属地：广东</span>'));
  assert.equal(injectBbCommentLocationHtml(out1, 'IP属地：广东'), out1);

  const variation = '<div class="info"><span class="time">2026-12-20</span></div>';
  const out2 = injectBbCommentLocationHtml(variation, 'IP属地：中国香港');
  assert.ok(out2.includes('<span class="time">2026-12-20</span><span class="bili-ip-badge'));
  assert.ok(out2.includes('>IP属地：中国香港</span>'));

  const escaped = injectBbCommentLocationHtml(variation, 'IP属地：<script>');
  assert.ok(!escaped.includes('<script>'));
  assert.ok(escaped.includes('&lt;script&gt;'));

  assert.equal(injectBbCommentLocationHtml(standard, ''), standard);
  assert.equal(injectBbCommentLocationHtml(standard, '20浏览'), standard);
});
