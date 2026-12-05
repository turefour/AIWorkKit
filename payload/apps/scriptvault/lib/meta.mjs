#!/usr/bin/env node
/**
 * @name meta
 * @category scaffold
 * @purpose Shared header-metadata parser, scan directory list and category labels
 *          for the script index; used by build-index.mjs and the web server.
 * @input  (module import)
 * @usage  import { parseMeta, CATEGORY_LABELS, SCAN_DIRS } from '../lib/meta.mjs';
 * @reuse  yes
 */

/** Directories scanned for reusable scripts, in display order. */
export const SCAN_DIRS = ['lib', 'tools', 'py', 'tests'];

/** Human labels for @category values. Unknown ids fall back to the raw id. */
export const CATEGORY_LABELS = {
  core: '核心模块',
  browser: '浏览器 / CDP',
  cad: '制图 / DXF',
  doc: '文档 / PDF / 表格',
  data: '数据处理',
  system: '系统 / 进程',
  web: '抓取 / 接口',
  test: '回归测试',
  scaffold: '脚手架 / 索引'
};

/** Human labels for the directory a script lives in. */
export const KIND_LABELS = {
  lib: '模块',
  tools: '工具',
  py: 'Python',
  tests: '测试'
};

/** Read @name/@category/@purpose/@input/@usage/@reuse out of a file header. */
export function parseMeta(text, fallbackName) {
  const head = text.slice(0, 2600);
  const block = /\/\*\*([\s\S]*?)\*\//.exec(head);
  const docstring = /"""([\s\S]*?)"""/.exec(head);
  const body = (block && block[1]) || (docstring && docstring[1]) || '';
  const get = (key) => {
    const match = new RegExp('@' + key + '\\s+([^\\n*]+)').exec(body);
    return match ? match[1].trim() : '';
  };
  return {
    name: get('name') || fallbackName,
    category: get('category') || 'system',
    purpose: get('purpose') || '',
    input: get('input') || '',
    usage: get('usage') || '',
    reuse: (get('reuse') || '').toLowerCase() === 'yes'
  };
}

/** Category id → label, tolerating ids that have no label yet. */
export function categoryLabel(id) {
  return CATEGORY_LABELS[id] || id;
}

/** Directory name → label. */
export function kindLabel(kind) {
  return KIND_LABELS[kind] || kind;
}
