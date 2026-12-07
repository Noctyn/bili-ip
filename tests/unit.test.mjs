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
import { TtlCache, RequestQueue } from '../src/core/cache.js';
import { parseSpaceTagLocation } from '../src/core/api.js';
import { passiveStore } from '../src/core/interceptor.js';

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

test('normalizeLocation strips prefixes cleanly', () => {
  assert.equal(normalizeLocation('IP属地：广东'), '广东');
  assert.equal(normalizeLocation('IP属地: 中国香港'), '中国香港');
  assert.equal(normalizeLocation('发布于 浙江'), '浙江');
  assert.equal(normalizeLocation('IP：江苏'), '江苏');
  assert.equal(normalizeLocation('  上海  '), '上海');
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

test('protobuf DynDetailReply parser extracts ptime_location_text', () => {
  const authorMsg = pbConcat(pbStr(2, 'UP主'), pbStr(14, 'IP属地：浙江'));
  const modMsg = pbConcat(pbInt(1, 1), pbBytes(2, authorMsg));
  const itemMsg = pbConcat(pbInt(1, 1), pbBytes(3, modMsg));
  const replyMsg = pbBytes(1, itemMsg);
  const framed = grpcFrame(replyMsg);
  assert.equal(extractDynDetailLocationFromGrpc(framed), 'IP属地：浙江');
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
