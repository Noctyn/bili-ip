import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const entryFile = path.join(srcDir, 'main.js');
const outFile = path.join(rootDir, 'bili-ip.user.js');

const METADATA = `// ==UserScript==
// @name         Bilibili IP 属地增强显示 (区分主页IP与发布IP)
// @namespace    https://github.com/bili-ip/bili-ip
// @version      1.1.1
// @description  为 B 站网页版主页、悬浮卡片、视频详情/推荐卡片、评论区、动态与专栏显示 IP 属地，并严格区分「主页 IP（账号近期常用属地）」与「发布 IP（内容发布时的属地）」
// @author       bili-ip
// @match        https://www.bilibili.com/*
// @match        https://space.bilibili.com/*
// @match        https://t.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://live.bilibili.com/*
// @match        https://message.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @grant        window.onurlchange
// @connect      app.bilibili.com
// @connect      api.bilibili.com
// @connect      passport.bilibili.com
// @run-at       document-start
// ==/UserScript==`;

const visited = new Set();
const ordered = [];

function resolveImport(fromFile, spec) {
  let target = path.resolve(path.dirname(fromFile), spec);
  if (!target.endsWith('.js')) target += '.js';
  return target;
}

function collect(file) {
  const norm = path.resolve(file);
  if (visited.has(norm)) return;
  visited.add(norm);
  const code = fs.readFileSync(norm, 'utf8');
  const importRe = /^\s*import\s+(?:[\s\S]*?)\s+from\s+['"](.+?)['"];?\s*$/gm;
  let m;
  while ((m = importRe.exec(code)) !== null) {
    const dep = resolveImport(norm, m[1]);
    collect(dep);
  }
  ordered.push({ file: norm, code });
}

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?\s+from\s+['"].+?['"];?\r?\n?/gm, '')
    .replace(/^\s*export\s+(?=(async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '')
    .replace(/^\s*export\s*\{[^}]*\};?\r?\n?/gm, '')
    .trim();
}

collect(entryFile);

const chunks = ordered.map(({ file, code }) => {
  const rel = path.relative(rootDir, file).replace(/\\/g, '/');
  return `  // --- ${rel} ---\n${stripModuleSyntax(code)
    .split('\n')
    .map((line) => (line ? '  ' + line : ''))
    .join('\n')}`;
});

const bundle = `${METADATA}

(() => {
  'use strict';

${chunks.join('\n\n')}
})();
`;

fs.writeFileSync(outFile, bundle, 'utf8');
console.log(`Built ${path.relative(rootDir, outFile)} (${ordered.length} modules, ${Buffer.byteLength(bundle, 'utf8')} bytes)`);
