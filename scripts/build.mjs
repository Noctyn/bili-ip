import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'src');
const entryFile = path.join(srcDir, 'main.js');
const iconFile = path.join(rootDir, 'assets', 'icon.svg');
const pkgFile = path.join(rootDir, 'package.json');
const outFile = path.join(rootDir, 'bili-ip.user.js');

const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8'));
const VERSION = String(pkg.version || '0.0.0').trim();

const iconSvgCompact = fs.readFileSync(iconFile, 'utf8').replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
const iconDataUri = `data:image/svg+xml;base64,${Buffer.from(iconSvgCompact, 'utf8').toString('base64')}`;

const METADATA = `// ==UserScript==
// @name         哔哩哔哩网页版 IP 属地
// @namespace    https://github.com/Noctyn/bili-ip
// @version      ${VERSION}
// @description  在 B 站网页版视频、评论、动态、个人主页及用户悬浮名片上显示 IP 属地
// @author       Noctyn
// @license      MIT
// @icon         ${iconDataUri}
// @homepageURL  https://github.com/Noctyn/bili-ip
// @supportURL   https://github.com/Noctyn/bili-ip/issues
// @updateURL    https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js
// @downloadURL  https://raw.githubusercontent.com/Noctyn/bili-ip/main/bili-ip.user.js
// @match        https://www.bilibili.com/*
// @match        https://space.bilibili.com/*
// @match        https://t.bilibili.com/*
// @match        https://search.bilibili.com/*
// @match        https://live.bilibili.com/*
// @match        https://message.bilibili.com/*
// @match        https://manga.bilibili.com/*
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
  const code = fs.readFileSync(norm, 'utf8').replace(/\r\n/g, '\n');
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

  const BILI_IP_VERSION = ${JSON.stringify(VERSION)};

${chunks.join('\n\n')}
})();
`;

fs.writeFileSync(outFile, bundle, 'utf8');
console.log(`Built ${path.relative(rootDir, outFile)} (${ordered.length} modules, ${Buffer.byteLength(bundle, 'utf8')} bytes)`);
