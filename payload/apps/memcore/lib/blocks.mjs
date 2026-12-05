/**
 * memcore 分块视图：把记忆库压成「项目 → 方向/命令 → 条目/语法」三级块。
 *
 * 一级 项目  按会话 cwd 归并（labelForCwd 用 CodeVault 项目名，未登记则目录名）
 * 二级 方向  该项目的会话标题；常用命令 = 历史指令里的高频动作词 + 脚本/路径/参数片段
 * 三级 语法  该项目沉淀的规则条目（constraint/habit/lesson/decision/preference）
 *            与操作片段（脚本名、绝对路径、命令行开关）
 *
 * 全部来自 store 里已有数据，不做任何补写或推断。
 */

import { readStore } from './store.mjs';
import { loadProjects, labelForCwd } from './sources.mjs';

/* 用户指令里的高频诉求词：中文里「继续/新增/修改」这类动词最能代表一条指令想干什么 */
const ACTION_WORDS = [
  '继续', '新增', '添加', '修改', '优化', '生成', '创建', '删除', '移除', '修复',
  '重构', '校验', '验证', '集成', '部署', '打包', '发布', '上传', '录入', '查询',
  '检索', '测试', '审查', '设计', '整理', '补全', '替换', '合并', '拆分', '同步',
  '导出', '导入', '转换', '绘制', '出图', '标注', '重写', '迁移', '清理'
];

/* 操作片段：脚本/文档文件名、Windows 绝对路径、命令行开关 */
const ATOM_PATTERNS = [
  { kind: 'script', re: /[A-Za-z0-9_\-\u4e00-\u9fa5.\\/]*\.(?:ps1|mjs|cjs|js|py|bat|cmd|json|md|html|sql|ya?ml|xlsx|docx|pdf|zip|exe)\b/gi },
  { kind: 'path', re: /[A-Za-z]:\\[^\s，,。；;：:"'`）)]{2,80}/g },
  { kind: 'flag', re: /(?:^|\s)(--[a-z][\w-]{1,20})/gi }
];

const MAX_DIRECTIONS = 8;
const MAX_ACTIONS = 8;
const MAX_ATOMS = 12;
const MAX_RULES = 24;

const TYPE_LABEL = {
  constraint: '约束',
  habit: '习惯',
  lesson: '教训',
  decision: '决策',
  preference: '偏好',
  direction: '方向',
  'task-end': '收尾',
  pointer: '指针'
};

function normCwd(cwd) {
  return String(cwd || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function newBucket(key, name, dirPath, loose) {
  return {
    key,
    name,
    path: dirPath,
    loose,
    sessions: [],
    messages: 0,
    facts: [],
    notes: [],
    lastAt: 0,
    actions: new Map(),
    atoms: new Map()
  };
}

function bump(map, key, sample, kind) {
  const prev = map.get(key);
  if (prev) {
    prev.count += 1;
    if (!prev.sample && sample) prev.sample = sample;
    return;
  }
  map.set(key, { key, kind, sample: sample || '', count: 1 });
}

/** 统计一条指令里的动作词（按出现次数计） */
function scanActions(text, bucket) {
  for (const w of ACTION_WORDS) {
    let from = 0;
    for (;;) {
      const i = text.indexOf(w, from);
      if (i === -1) break;
      bump(bucket.actions, w, '', 'action');
      from = i + w.length;
    }
  }
}

/** 抽取一段文本里的脚本名 / 路径 / 开关 */
function scanAtoms(text, bucket) {
  for (const { kind, re } of ATOM_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text))) {
      let raw = String(m[1] || m[0] || '').trim();
      // 去掉包裹符号与前置分隔符，开关统一成 --xxx 形态
      raw = raw
        .replace(/^[\s"'`（(：:]+/, '')
        .replace(/[\s"'`）),，。；;]+$/, '')
        .replace(/^[\\/]+/, '');
      if (kind === 'flag' && !/^--/.test(raw)) continue;
      if (kind === 'path' && raw.replace(/\\/g, '').length < 5) continue;
      // 文件名必须以字母/数字/中文开头，「.ps1」「*.json」这种通配符不入库
      if (kind === 'script' && !/^[A-Za-z0-9\u4e00-\u9fa5]/.test(raw)) continue;
      if (raw.length < 3) continue;
      bump(bucket.atoms, raw.toLowerCase(), raw, kind);
    }
  }
}

function topEntries(map, limit) {
  return [...map.values()]
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, limit);
}

let CACHE = null;
let CACHE_AT = 0;
const TTL = 8000;

/** 构建三级块；8 秒内复用同一份结果，避免连续请求重复扫 store */
export function blocks(options = {}) {
  const now = Date.now();
  if (!options.force && CACHE && now - CACHE_AT < TTL) return CACHE;

  const store = readStore();
  const projects = loadProjects();
  const known = new Map();
  projects.forEach((p) => { if (p.path) known.set(p.path, p.name); });

  const buckets = new Map();
  const bucketFor = (cwdRaw) => {
    const cwd = normCwd(cwdRaw);
    if (!cwd) {
      if (!buckets.has('::loose')) buckets.set('::loose', newBucket('::loose', '未登记项目', '', true));
      return buckets.get('::loose');
    }
    // 会话目录可能是项目子目录：向上找到已登记的项目根再归并
    let key = cwd;
    if (!known.has(cwd)) {
      for (const p of known.keys()) {
        if (cwd === p || cwd.startsWith(p + '/')) { key = p; break; }
      }
    }
    if (!buckets.has(key)) {
      buckets.set(key, newBucket(key, labelForCwd(key, projects), key, false));
    }
    return buckets.get(key);
  };

  /* ---------- 会话 ---------- */
  for (const [id, s] of Object.entries(store.sessions || {})) {
    const b = bucketFor(s.cwd);
    const at = Number(s.updatedAt || s.ts || 0);
    b.sessions.push({ id, title: String(s.title || '').trim(), at, cwd: s.cwd || '' });
    if (at > b.lastAt) b.lastAt = at;
  }

  const sessionBucket = new Map();
  for (const b of buckets.values()) for (const s of b.sessions) sessionBucket.set(s.id, b);

  /* ---------- 指令 ---------- */
  for (const m of store.messages || []) {
    const b = sessionBucket.get(m.c) || bucketFor('');
    b.messages += 1;
    if (Number(m.t || 0) > b.lastAt) b.lastAt = Number(m.t || 0);
    const text = String(m.x || '');
    scanActions(text, b);
    scanAtoms(text, b);
  }

  /* ---------- 分类记忆 ---------- */
  for (const f of store.facts || []) {
    const b = bucketFor(f.cwd);
    const text = String(f.text || '');
    b.facts.push({
      type: f.type,
      label: TYPE_LABEL[f.type] || f.type,
      text,
      score: Number(f.score || 0),
      at: Number(f.at || 0),
      source: f.source || ''
    });
    if (Number(f.at || 0) > b.lastAt) b.lastAt = Number(f.at || 0);
    // 规则正文里的脚本与路径，本身就是「功能语法」的素材
    scanAtoms(text, b);
  }

  /* ---------- 人工条目（无 cwd，归到未登记块） ---------- */
  for (const n of store.notes || []) {
    const b = bucketFor('');
    const at = Date.parse(n.updatedAt || n.createdAt || '') || 0;
    b.notes.push({
      type: n.type,
      label: TYPE_LABEL[n.type] || n.type,
      text: String(n.text || ''),
      scope: n.scope || '',
      at,
      count: Number(n.count || 1)
    });
    if (at > b.lastAt) b.lastAt = at;
  }

  /* ---------- 组装三级 ---------- */
  const msgCountBySession = new Map();
  for (const m of store.messages || []) {
    msgCountBySession.set(m.c, (msgCountBySession.get(m.c) || 0) + 1);
  }

  const list = [];
  for (const b of buckets.values()) {
    const seen = new Set();
    const directions = b.sessions
      .filter((s) => s.title)
      .sort((x, y) => y.at - x.at)
      .filter((s) => {
        const k = s.title.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, MAX_DIRECTIONS)
      .map((s) => ({ title: s.title, at: s.at, conv: s.id, msgs: msgCountBySession.get(s.id) || 0 }));

    const actions = topEntries(b.actions, MAX_ACTIONS).map((x) => ({ kind: 'action', text: x.key, count: x.count }));
    const atoms = topEntries(b.atoms, MAX_ATOMS).map((x) => ({ kind: x.kind, text: x.sample || x.key, count: x.count }));

    const rules = [...b.facts, ...b.notes]
      .sort((x, y) => (y.score || 0) - (x.score || 0) || y.at - x.at)
      .slice(0, MAX_RULES);

    list.push({
      id: b.key,
      name: b.name,
      path: b.path,
      loose: b.loose,
      stats: {
        sessions: b.sessions.length,
        messages: b.messages,
        facts: b.facts.length + b.notes.length,
        directions: directions.length,
        actions: actions.length,
        atoms: atoms.length,
        lastAt: b.lastAt
      },
      directions,
      actions,
      atoms,
      rules
    });
  }

  list.sort((a, b) => (a.loose === b.loose ? b.stats.lastAt - a.stats.lastAt : a.loose ? 1 : -1));

  const result = {
    ok: true,
    generatedAt: new Date().toISOString(),
    totals: {
      projects: list.filter((x) => !x.loose).length,
      sessions: Object.keys(store.sessions || {}).length,
      messages: (store.messages || []).length,
      facts: (store.facts || []).length,
      notes: (store.notes || []).length,
      commands: list.reduce((sum, x) => sum + x.atoms.length, 0)
    },
    blocks: list
  };

  CACHE = result;
  CACHE_AT = now;
  return result;
}

export { TYPE_LABEL };
