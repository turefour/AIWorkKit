/**
 * 手动录入的能力块。
 *
 * 自动扫描只能认出「装了什么」，认不出「用这些东西做过什么」。
 * 比如「给检定台账做过批量填写」「给某系统做过离线发布」，这类事实机器判断不了，
 * 得由人写进来一次。写在 memory/capabilities-manual.json，与自动探测结果合并展示。
 *
 * 与自动探测的区别：手动项带 manual=true，页面上标注来源，可随时删改；
 * 自动项每次扫描重建，不需要维护。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

import { KIT_ROOT } from './paths.mjs';

const FILE = path.join(KIT_ROOT, 'memory', 'capabilities-manual.json');

/** 领域枚举：与自动能力的分组保持一致，多出来的落「其他」 */
const AREAS = ['文档', '图形', '开发', '其他'];

const LIMITS = {
  max: 300,
  name: 40,
  detail: 200,
  note: 200
};

const FILE_VERSION = 1;

function emptyDoc() {
  return { version: FILE_VERSION, updatedAt: 0, items: [] };
}

function readDoc() {
  try {
    const raw = fs.readFileSync(FILE, 'utf8').replace(/^\uFEFF/, '');
    const j = JSON.parse(raw);
    if (!j || typeof j !== 'object') return emptyDoc();
    if (!Array.isArray(j.items)) j.items = [];
    j.items = j.items.filter((x) => x && typeof x === 'object' && x.name);
    return j;
  } catch (_) {
    return emptyDoc();
  }
}

function writeDoc(doc) {
  doc.version = FILE_VERSION;
  doc.updatedAt = Date.now();
  const dir = path.dirname(FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  // 原子写：先写临时文件再改名，避免半截文件
  const tmp = FILE + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, FILE);
  return doc;
}

const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

export function listManual() {
  return readDoc().items.slice();
}

/**
 * 新增或更新一条手动能力。
 * 带 id 则更新（找不到就当新增），不带 id 生成新的。
 */
export function upsertManual(input) {
  const name = clip(input && input.name, LIMITS.name);
  if (!name) throw new Error('名称不能为空');

  const area = AREAS.includes(String(input.area || '')) ? String(input.area) : '其他';
  const detail = clip(input.detail, LIMITS.detail);
  const note = clip(input.note, LIMITS.note);

  const doc = readDoc();
  let item = input.id ? doc.items.find((x) => x.id === input.id) : null;

  if (item) {
    item.name = name;
    item.area = area;
    item.detail = detail;
    item.note = note;
    item.updatedAt = Date.now();
  } else {
    if (doc.items.length >= LIMITS.max) throw new Error('手动能力已达上限 ' + LIMITS.max + ' 条');
    item = {
      id: 'm-' + crypto.randomBytes(4).toString('hex'),
      name,
      area,
      detail,
      note,
      createdAt: Date.now(),
      updatedAt: Date.now()
    };
    doc.items.push(item);
  }

  writeDoc(doc);
  return { ok: true, item, total: doc.items.length };
}

export function removeManual(id) {
  const key = String(id || '').trim();
  if (!key) return { ok: false, error: '缺少 id' };

  const doc = readDoc();
  const before = doc.items.length;
  doc.items = doc.items.filter((x) => x.id !== key);
  if (doc.items.length === before) return { ok: false, error: '未找到该条目' };

  writeDoc(doc);
  return { ok: true, removed: key, total: doc.items.length };
}

export { AREAS as MANUAL_AREAS, FILE as MANUAL_FILE };
