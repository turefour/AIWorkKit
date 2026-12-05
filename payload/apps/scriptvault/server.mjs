#!/usr/bin/env node
/**
 * @name scriptvault-server
 * @category scaffold
 * @purpose HTTP front end for the reusable script library: browse lib/tools/py/tests,
 *          read a file's header metadata and preview its source.
 * @input  --port N (default 57913)
 * @usage  node apps/scriptvault/server.mjs --port 57913
 * @reuse  yes
 *
 * Routes
 *   GET  /                    Library browser (single page)
 *   GET  /api/health          Liveness probe (app=scriptvault)
 *   GET  /api/index           Live scan: summary + categories + entries
 *   GET  /api/file?path=...   Source of one script (sandboxed to scan dirs)
 *   POST /api/reindex         Rescan and rewrite index.json
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createApp } from '../_shared/httpserver.mjs';
import { parseMeta, CATEGORY_LABELS, SCAN_DIRS } from './lib/meta.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.join(HERE, 'web');
const INDEX_FILE = path.join(HERE, 'index.json');
const SCRIPT_EXT = /\.(mjs|js|py)$/;
const MAX_FILE = 512 * 1024;

const HOST = process.env.SCRIPTVAULT_HOST || '127.0.0.1';
let PORT = Number(process.env.SCRIPTVAULT_PORT || 57913);

/** Walk the scan directories and read every script's header metadata. */
function scan() {
  const entries = [];
  for (const dir of SCAN_DIRS) {
    const full = path.join(HERE, dir);
    if (!fs.existsSync(full)) continue;
    for (const item of fs.readdirSync(full, { withFileTypes: true })) {
      if (!item.isFile() || !SCRIPT_EXT.test(item.name)) continue;
      const file = path.join(full, item.name);
      let stat;
      let text = '';
      try {
        stat = fs.statSync(file);
        text = fs.readFileSync(file, 'utf8');
      } catch {
        continue;
      }
      const meta = parseMeta(text, path.basename(item.name, path.extname(item.name)));
      entries.push({
        kind: dir,
        file: item.name,
        path: dir + '/' + item.name,
        bytes: stat.size,
        lines: text ? text.split('\n').length : 0,
        mtime: new Date(stat.mtimeMs).toISOString().slice(0, 10),
        ...meta,
        categoryLabel: CATEGORY_LABELS[meta.category] || meta.category
      });
    }
  }
  entries.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind.localeCompare(b.kind)));
  return entries;
}

function buildIndex() {
  const entries = scan();
  const counts = {};
  for (const entry of entries) counts[entry.category] = (counts[entry.category] || 0) + 1;
  return {
    schema: 1,
    generatedAt: new Date().toISOString().slice(0, 10),
    root: HERE,
    summary: {
      total: entries.length,
      modules: entries.filter((e) => e.kind === 'lib').length,
      tools: entries.filter((e) => e.kind === 'tools').length,
      python: entries.filter((e) => e.kind === 'py').length,
      tests: entries.filter((e) => e.kind === 'tests').length,
      documented: entries.filter((e) => e.purpose).length,
      reusable: entries.filter((e) => e.reuse).length
    },
    categories: Object.keys(counts)
      .sort()
      .map((id) => ({ id, label: CATEGORY_LABELS[id] || id, count: counts[id] })),
    entries
  };
}

/* A short cache keeps rapid filter clicks from rescanning the tree every time. */
let cache = null;
let cacheAt = 0;
function indexCached() {
  const now = Date.now();
  if (!cache || now - cacheAt > 3000) {
    cache = buildIndex();
    cacheAt = now;
  }
  return cache;
}

/** Resolve a requested path only when it stays inside the scanned directories. */
function resolveScript(rel) {
  const clean = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const abs = path.resolve(HERE, clean);
  const inside = SCAN_DIRS.some((dir) => {
    const base = path.join(HERE, dir) + path.sep;
    return abs.startsWith(base);
  });
  if (!inside || !SCRIPT_EXT.test(abs)) return null;
  return abs;
}

const app = createApp({ root: WEB_DIR });

app.get('/api/health', (ctx) => {
  ctx.json(200, {
    ok: true,
    app: 'scriptvault',
    pid: process.pid,
    port: PORT,
    total: indexCached().summary.total
  });
});

app.get('/api/index', (ctx) => {
  ctx.json(200, { ok: true, ...indexCached() });
});

app.get('/api/file', (ctx) => {
  const abs = resolveScript(ctx.query.get('path'));
  if (!abs) return ctx.json(400, { ok: false, error: '路径不在脚本库范围内' });
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return ctx.json(404, { ok: false, error: '文件不存在' });
  }
  if (stat.size > MAX_FILE) return ctx.json(413, { ok: false, error: '文件过大（>512KB）' });
  const text = fs.readFileSync(abs, 'utf8');
  return ctx.json(200, {
    ok: true,
    path: path.relative(HERE, abs).replace(/\\/g, '/'),
    bytes: stat.size,
    lines: text.split('\n').length,
    mtime: new Date(stat.mtimeMs).toISOString().slice(0, 10),
    text
  });
});

app.post('/api/reindex', (ctx) => {
  const index = buildIndex();
  fs.writeFileSync(INDEX_FILE, JSON.stringify(index, null, 2) + '\n', 'utf8');
  cache = index;
  cacheAt = Date.now();
  ctx.json(200, { ok: true, total: index.summary.total, generatedAt: index.generatedAt });
});

/* ---------------------------------------------------------------- boot */

const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === '--port' && argv[i + 1]) PORT = Number(argv[++i]);
  else if (/^\d+$/.test(argv[i])) PORT = Number(argv[i]);
}

const server = app.listen(PORT, HOST);

server.on('listening', () => {
  const s = indexCached().summary;
  console.log(
    '[scriptvault] http://' + HOST + ':' + PORT + '/  (pid ' + process.pid +
      ', scripts ' + s.total + ', documented ' + s.documented + ')'
  );
});

server.on('error', (err) => {
  console.error('[scriptvault] ' + err.message);
  process.exit(1);
});

function shutdown(sig) {
  console.log('[scriptvault] shutting down (' + sig + ')');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
