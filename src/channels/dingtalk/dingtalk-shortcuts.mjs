import { t } from '../shared/i18n.mjs';
import { normalizeSessionTitle } from '../shared/session-title.mjs';
import {
  conversationSessionWorkspace,
  runWorkspaceCommand,
  workspacePathSnapshot,
} from '../shared/workspace-command.mjs';
import { createConversationSession } from '../shared/new-command.mjs';
import { runCompactCommand } from '../shared/compact-command.mjs';
import { runClearCommand } from '../shared/clear-command.mjs';
import { runResetCommand } from '../shared/reset-command.mjs';
import { runHistoryCommand } from '../shared/history-command.mjs';
import { runControlCommand } from '../shared/control-command.mjs';
import { runModelCommand } from '../shared/model-command.mjs';
import { runPresetCommand } from '../shared/preset-command.mjs';
import { runSessionNavTextCommand } from '../shared/session-nav-command.mjs';
import { WORKSPACE_SESSION_STALE } from '../shared/workspace-session.mjs';

/**
 * A numbered list is a short-lived input gesture, not saved conversation
 * state. It is scoped to one chat route and one sender, claimed once, and
 * invalidated after five minutes. The token fences a numeric reply against a
 * newer list that was displayed before that reply could run.
 */
export const DINGTALK_SHORTCUT_TTL_MS = 5 * 60_000;
export const DINGTALK_SHORTCUT_TTL_MINUTES = 5;
const MAX_SHORTCUT_ENTRIES = 256;
const MAX_DISPLAY_CHARS = 160;
const INVALID_ID = /[\s\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const UNSAFE_DISPLAY = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu;

export const DINGTALK_SHORTCUT_HELP_LINES = Object.freeze([
  '钉钉快捷指令（直接发送，无需加 /）',
  '会话、项目｜查看全部会话或项目；回复数字切换（5 分钟内有效）',
  '新建会话 [标题]｜当前｜上一个会话｜下一个会话｜重命名会话 新标题',
  '历史 [条数]｜模型 [序号]｜预设 [序号]｜推理等级 [序号]',
  '状态｜帮助｜停止任务｜压缩上下文｜清空上下文｜重置会话',
  '列表选择时回复「取消」退出；回答提问、审批或批量输入时，数字优先用于当前交互。',
]);

const SESSION_LIST_ALIASES = new Set([
  '会话', '会话列表', '全部会话', '所有会话', '查看会话', '查看会话列表', '查看全部会话', '查看所有会话',
]);
const WORKSPACE_LIST_ALIASES = new Set([
  '项目', '项目列表', '全部项目', '所有项目', '查看项目', '查看项目列表', '查看全部项目', '查看所有项目',
  '工作区', '工作区列表', '全部工作区', '所有工作区', '查看工作区', '查看工作区列表', '查看全部工作区', '查看所有工作区',
]);
const RENAME_WORKSPACE_ALIASES = new Set(['当前项目', '当前工作区']);
const RENAME_SESSION_ALIASES = new Set(['当前会话']);
const HELP_ALIASES = new Set(['帮助', '命令', '指令', '命令帮助', '使用说明', '快捷指令', '快捷命令']);
const STATUS_ALIASES = new Set(['状态', '连接状态']);
const STOP_ALIASES = new Set(['停止', '停止任务', '终止任务']);
const COMPACT_ALIASES = new Set(['压缩上下文', '压缩会话']);
const PREV_ALIASES = new Set(['上一个会话', '上个会话', '前一个会话']);
const NEXT_ALIASES = new Set(['下一个会话', '下个会话', '后一个会话']);
const CANCEL_ALIASES = new Set(['取消', '退出']);

const NEW_COMMAND = /^(?:新建会话|新会话|创建会话|开启新会话)(?:[ \t]+([\s\S]+))?$/u;
const HISTORY_COMMAND = /^(?:历史|历史记录|聊天记录|最近记录|最近聊天)(?:[ \t]+(\d+))?$/u;
const RENAME_SESSION_COMMAND = /^(?:重命名当前会话|重命名会话|会话改名)(?:[ \t]+([\s\S]+))?$/u;
const MODEL_COMMAND = /^(?:模型|查看模型)(?:[ \t]+(\d+))?$/u;
const PRESET_COMMAND = /^(?:预设|查看预设)(?:[ \t]+(\d+|默认|跟随默认|--default))?$/u;
const REASONING_COMMAND = /^(?:推理等级|查看推理等级)(?:[ \t]+(\d+|默认|--default))?$/u;

function commandPlan(slash) {
  const commandName = slash.replace(/^\//u, '').split(/\s+/u)[0].toLowerCase();
  return { type: 'command', slash, commandName };
}

/**
 * Parse only complete, explicit DingTalk shortcut phrases. A bare number is a
 * command only while a picker is active, so ordinary numeric prompts remain
 * untouched otherwise.
 */
export function parseDingtalkShortcut(text, { picker = null } = {}) {
  if (typeof text !== 'string') return null;
  const command = text.trim();
  if (!command) return null;

  if (picker && /^\d+$/u.test(command)) {
    const value = Number(command);
    return {
      type: 'picker',
      pickerKind: picker.kind,
      pickerToken: picker.token,
      number: Number.isSafeInteger(value) ? value : -1,
      commandName: picker.kind === 'session' ? 'session' : 'workspace',
    };
  }
  if (picker && CANCEL_ALIASES.has(command)) {
    return { type: 'picker-cancel', commandName: 'cancel' };
  }

  if (SESSION_LIST_ALIASES.has(command)) {
    return { type: 'list-sessions', commandName: 'sessionlist' };
  }
  if (WORKSPACE_LIST_ALIASES.has(command)) {
    return { type: 'list-workspaces', commandName: 'workspacelist' };
  }
  const created = NEW_COMMAND.exec(command);
  if (created) {
    return {
      type: 'new',
      commandName: 'new',
      title: normalizeSessionTitle(created[1] ?? ''),
    };
  }
  if (RENAME_WORKSPACE_ALIASES.has(command)) {
    return { type: 'current', commandName: 'status', scope: 'workspace' };
  }
  if (RENAME_SESSION_ALIASES.has(command)) {
    return { type: 'current', commandName: 'status', scope: 'session' };
  }
  if (command === '当前' || command === '当前状态') {
    return { type: 'current', commandName: 'status', scope: 'all' };
  }
  if (HELP_ALIASES.has(command)) return { type: 'help', commandName: 'help' };
  if (STATUS_ALIASES.has(command)) return { type: 'status', commandName: 'status' };
  if (STOP_ALIASES.has(command)) return commandPlan('/stop');
  if (COMPACT_ALIASES.has(command)) return commandPlan('/compact');
  if (command === '清空上下文') return commandPlan('/clear');
  if (command === '重置会话') return commandPlan('/reset');
  if (PREV_ALIASES.has(command)) return commandPlan('/prev');
  if (NEXT_ALIASES.has(command)) return commandPlan('/next');

  const history = HISTORY_COMMAND.exec(command);
  if (history) return commandPlan(history[1] ? `/history ${history[1]}` : '/history');

  const renamed = RENAME_SESSION_COMMAND.exec(command);
  if (renamed) {
    const title = normalizeSessionTitle(renamed[1] ?? '');
    return title
      ? commandPlan(`/title ${title}`)
      : { type: 'message', commandName: 'title', messageKey: 'rename-usage' };
  }

  const model = MODEL_COMMAND.exec(command);
  if (model) return commandPlan(model[1] ? `/model ${model[1]}` : '/models');

  const preset = PRESET_COMMAND.exec(command);
  if (preset) {
    if (!preset[1]) return commandPlan('/presetlist');
    return commandPlan(/^\d+$/u.test(preset[1]) ? `/preset ${preset[1]}` : '/preset --default');
  }

  const reasoning = REASONING_COMMAND.exec(command);
  if (reasoning) {
    if (!reasoning[1]) return commandPlan('/reasoninglist');
    return commandPlan(/^\d+$/u.test(reasoning[1])
      ? `/reasoning ${reasoning[1]}` : '/reasoning --default');
  }
  return null;
}

export class DingtalkShortcutStore {
  #entries = new Map();
  #now;
  #ttlMs;
  #maxEntries;
  #sequence = 0;

  constructor({
    now = Date.now,
    ttlMs = DINGTALK_SHORTCUT_TTL_MS,
    maxEntries = MAX_SHORTCUT_ENTRIES,
  } = {}) {
    if (typeof now !== 'function') throw new TypeError('now must be a function');
    if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new TypeError('ttlMs must be positive');
    if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
      throw new TypeError('maxEntries must be a positive integer');
    }
    this.#now = now;
    this.#ttlMs = ttlMs;
    this.#maxEntries = maxEntries;
  }

  #key(route, actor) {
    return `${route}\0${actor}`;
  }

  peek(route, actor) {
    const entry = this.#entries.get(this.#key(route, actor));
    if (!entry) return null;
    return Object.freeze({
      kind: entry.kind,
      token: entry.token,
      expiresAt: entry.expiresAt,
      expired: entry.expiresAt <= this.#now(),
    });
  }

  clear(route, actor) {
    return this.#entries.delete(this.#key(route, actor));
  }

  set(route, actor, kind, choices) {
    if (kind !== 'session' && kind !== 'workspace') {
      throw new TypeError('unsupported shortcut picker kind');
    }
    if (!Array.isArray(choices)) throw new TypeError('choices must be an array');
    if (typeof route !== 'string' || !route || typeof actor !== 'string' || !actor) {
      throw new TypeError('route and actor are required');
    }
    const key = this.#key(route, actor);
    this.#entries.delete(key);
    const entry = {
      kind,
      token: `${++this.#sequence}`,
      choices: Object.freeze(choices.map((choice) => Object.freeze({ ...choice }))),
      expiresAt: this.#now() + this.#ttlMs,
    };
    this.#entries.set(key, entry);
    while (this.#entries.size > this.#maxEntries) {
      this.#entries.delete(this.#entries.keys().next().value);
    }
    return { kind: entry.kind, token: entry.token, expiresAt: entry.expiresAt };
  }

  resolve(route, actor, number, token) {
    const key = this.#key(route, actor);
    const entry = this.#entries.get(key);
    if (!entry || entry.token !== token) return { status: 'missing' };
    if (entry.expiresAt <= this.#now()) {
      this.#entries.delete(key);
      return { status: 'expired', kind: entry.kind };
    }
    if (!Number.isSafeInteger(number) || number < 1 || number > entry.choices.length) {
      return {
        status: 'invalid',
        kind: entry.kind,
        count: entry.choices.length,
        number: Number.isSafeInteger(number) && number > 0 ? number : null,
      };
    }
    this.#entries.delete(key);
    return { status: 'selected', kind: entry.kind, number, choice: entry.choices[number - 1] };
  }
}

function safeText(value, limit = MAX_DISPLAY_CHARS) {
  if (typeof value !== 'string') return '';
  const cleaned = value.replace(UNSAFE_DISPLAY, ' ').replace(/\s+/gu, ' ').trim();
  const chars = [...cleaned];
  return chars.length > limit ? `${chars.slice(0, limit - 1).join('')}…` : cleaned;
}

function validSessionId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 256
    && !INVALID_ID.test(value);
}

function projectLabel(path, titles) {
  const title = safeText(titles?.[path], 80);
  return title ? `${title} — ${path}` : path;
}

function relativeTime(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value) => String(value).padStart(2, '0');
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const startOfDay = (value) => new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  const now = new Date();
  const days = Math.round((startOfDay(now) - startOfDay(date)) / 86_400_000);
  if (days === 0) return t('今天 {time}', { time });
  if (days === 1) return t('昨天 {time}', { time });
  if (days === 2) return t('前天 {time}', { time });
  if (date.getFullYear() === now.getFullYear()) {
    return t('{month}月{day}日 {time}', { month: date.getMonth() + 1, day: date.getDate(), time });
  }
  return t('{year}年{month}月{day}日', {
    year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(),
  });
}

function result(message, extra = {}) {
  return { handled: true, message, ...extra };
}

function assertNotAborted(signal) {
  signal?.throwIfAborted();
}

async function loadCatalog(harness, key, signal) {
  return workspacePathSnapshot(harness, {
    includeTitles: true,
    conversationKey: key,
    ...(signal ? { signal } : {}),
  });
}

function listError(error, signal) {
  if (signal?.aborted || error?.name === 'AbortError') throw error;
  if (error?.code === 'workspace-bot-not-found') {
    return t('机器人正在移除或已重新接入，无法列出原会话的工作区。');
  }
  return null;
}

export async function listDingtalkSessions({ harness, state, key, store, actor, signal }) {
  if (typeof harness?.listWorkspaceSessions !== 'function'
    || (typeof harness.listWorkspaces !== 'function'
      && typeof harness.listWorkspaceEntries !== 'function')) {
    return result(t('当前机器人暂不支持跨工作区列出会话。'));
  }
  let snapshot;
  try {
    snapshot = await loadCatalog(harness, key, signal);
  } catch (error) {
    return result(listError(error, signal) ?? t('暂时无法获取会话列表，请稍后重试。'));
  }
  const { current, paths, titles } = snapshot;
  if (paths.length === 0) return result(t('当前 Harness Host 上没有仍然存在的已登记工作区。'));

  const boundSessionId = typeof state?.sessionFor === 'function' ? state.sessionFor(key) : null;
  const choices = [];
  const groups = [];
  const seen = new Set();
  let hidden = 0;
  let failed = 0;
  let invalid = 0;
  for (const workspace of paths) {
    assertNotAborted(signal);
    let listed;
    try {
      listed = await harness.listWorkspaceSessions(workspace, signal ? { signal } : {});
      if (!listed || !Array.isArray(listed.sessions)) {
        throw new TypeError('Harness returned an invalid workspace session list');
      }
    } catch (error) {
      if (error?.code === 'workspace-bot-not-found') {
        return result(listError(error, signal));
      }
      if (signal?.aborted || error?.name === 'AbortError') throw error;
      failed += 1;
      continue;
    }
    const sessions = [];
    for (const item of listed.sessions) {
      if (!validSessionId(item?.sessionId)) {
        invalid += 1;
        continue;
      }
      if (item.archived === true) {
        hidden += 1;
        continue;
      }
      if (seen.has(item.sessionId)) continue;
      seen.add(item.sessionId);
      const title = item.summaryAvailable === false
        ? t('标题暂不可用')
        : safeText(item.title, 72) || t('暂无标题');
      const time = relativeTime(item.time);
      const session = {
        number: choices.length + 1,
        sessionId: item.sessionId,
        title,
        time,
        current: item.sessionId === boundSessionId,
        workspace,
      };
      sessions.push(session);
      choices.push({
        sessionId: session.sessionId,
        title: safeText(item.title, 72) || t('暂无标题'),
        workspace,
      });
    }
    groups.push({ workspace, label: projectLabel(workspace, titles), sessions });
  }
  harness.assertWorkspaceScope?.();
  assertNotAborted(signal);
  if (groups.length === 0) return result(t('暂时无法获取会话列表，请稍后重试。'));
  if (choices.length === 0) {
    const lines = [t('全部项目中暂无可切换的会话。')];
    if (failed > 0) lines.push(t('另有 {count} 个项目暂时无法读取，未包含在列表中。', { count: failed }));
    if (hidden > 0) lines.push(t('已隐藏 {count} 个归档会话。', { count: hidden }));
    return result(lines.join('\n'));
  }

  const lines = [
    t('全部会话（{count} 个，来自 {projects} 个项目）：', {
      count: choices.length, projects: groups.length,
    }),
    t('回复列表中的数字即可切换；{minutes} 分钟内有效，回复「取消」退出。', {
      minutes: DINGTALK_SHORTCUT_TTL_MINUTES,
    }),
  ];
  if (failed > 0) lines.push(t('另有 {count} 个项目暂时无法读取，未包含在列表中。', { count: failed }));
  if (invalid > 0) lines.push(t('有 {count} 条无效会话记录，已跳过。', { count: invalid }));
  if (hidden > 0) lines.push(t('已隐藏 {count} 个归档会话。', { count: hidden }));
  for (const group of groups) {
    lines.push('', t('项目：{project}', { project: group.label }));
    if (group.sessions.length === 0) lines.push(`  ${t('（该项目暂无可切换的会话）')}`);
    for (const session of group.sessions) {
      lines.push(`  ${session.number}. ${session.title}${session.time ? ` · ${session.time}` : ''}${session.current ? ` ${t('（当前会话）')}` : ''}`);
    }
  }
  store.set(key, actor, 'session', choices);
  return result(lines.join('\n'));
}

export async function listDingtalkProjects({ harness, store, actor, key, signal }) {
  if (typeof harness?.listWorkspaces !== 'function'
    && typeof harness?.listWorkspaceEntries !== 'function') {
    return result(t('当前机器人暂不支持列出工作区。'));
  }
  let snapshot;
  try {
    snapshot = await loadCatalog(harness, key, signal);
  } catch (error) {
    return result(listError(error, signal) ?? t('暂时无法获取项目列表，请稍后重试。'));
  }
  const { current, paths, titles } = snapshot;
  if (paths.length === 0) return result(t('当前 Harness Host 上没有仍然存在的已登记工作区。'));
  const choices = paths.map((path) => ({ path }));
  const lines = [
    t('当前项目：{project}', { project: current ?? t('未设置') }),
    '',
    t('全部项目（{count}）：', { count: paths.length }),
    t('回复数字切换当前聊天的项目；{minutes} 分钟内有效，回复「取消」退出。', {
      minutes: DINGTALK_SHORTCUT_TTL_MINUTES,
    }),
  ];
  for (const [index, path] of paths.entries()) {
    const title = safeText(titles?.[path], 80);
    const label = title ? `${title} — ${path}` : path;
    lines.push(`${index + 1}. ${label}${path === current ? t('（当前）') : ''}`);
  }
  lines.push('', t('这里只切换当前聊天使用的项目，不影响其他聊天。'));
  store.set(key, actor, 'workspace', choices);
  return result(lines.join('\n'));
}

async function currentStatus({ harness, state, key, scope, signal }) {
  let workspacePath = null;
  let workspaceFailed = false;
  try {
    workspacePath = await conversationSessionWorkspace(harness, key, signal ? { signal } : {});
    harness.assertWorkspaceScope?.();
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw error;
    workspaceFailed = true;
  }
  const sessionId = typeof state?.sessionFor === 'function' ? state.sessionFor(key) : null;
  let title = null;
  if (sessionId && workspacePath && typeof harness?.listWorkspaceSessions === 'function') {
    try {
      const listed = await harness.listWorkspaceSessions(workspacePath, signal ? { signal } : {});
      const found = Array.isArray(listed?.sessions)
        ? listed.sessions.find((item) => item?.sessionId === sessionId)
        : null;
      if (found) {
        title = found.summaryAvailable === false
          ? t('标题暂不可用')
          : safeText(found.title, 100) || null;
      }
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') throw error;
      // The binding and workspace remain useful even if the title cannot load.
    }
  }
  const lines = [];
  if (scope !== 'session') {
    lines.push(t('当前项目：{project}', {
      project: workspaceFailed
        ? t('暂时无法读取当前项目。')
        : (safeText(workspacePath, 500) || t('未设置')),
    }));
  }
  if (scope !== 'workspace') {
    if (!sessionId) lines.push(t('当前会话：尚未绑定（发送「新建会话」或直接提问）'));
    else if (title) lines.push(t('当前会话：{title}', { title }), `ID：${sessionId}`);
    else lines.push(t('当前会话：{id}', { id: sessionId }));
  }
  if (scope === 'all') {
    lines.push('', t('发送「会话」或「项目」查看列表，再回复数字切换。'));
  }
  return result(lines.join('\n'));
}

async function selectSession({ choice, harness, key, signal }) {
  assertNotAborted(signal);
  // Explicit Session IDs use the existing, tested adoption transaction. It
  // checks the live workspace and Session state and reports existing errors in
  // the same terms as /session <ID>.
  const selected = await runWorkspaceCommand(`/session ${choice.sessionId}`, harness, key);
  if (!selected) return result(t('暂时无法绑定会话，请稍后重试。'));
  return { ...selected, handled: true };
}

async function switchProject({ choice, harness, state, key, signal }) {
  assertNotAborted(signal);
  const previousSessionId = typeof state?.sessionFor === 'function' ? state.sessionFor(key) : null;
  let project = choice.path;
  try {
    if (typeof harness?.switchConversationWorkspace === 'function') {
      project = await harness.switchConversationWorkspace(key, choice.path);
    } else if (typeof harness?.switchWorkspace === 'function') {
      // Older compatible hosts only expose the bot-wide command. Keep it
      // usable there, while modern hosts switch this conversation only.
      const fallback = await runWorkspaceCommand(`/workspace ${choice.path}`, harness, key);
      if (!fallback) return result(t('当前机器人暂不支持按聊天切换项目。'));
      return { ...fallback, handled: true };
    } else {
      return result(t('当前机器人暂不支持按聊天切换项目。'));
    }
    harness.assertWorkspaceScope?.();
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw error;
    if (error?.code === 'workspace-manual-edit-disabled') {
      return result(t('当前机器人已启用会话目录隔离，不能手动切换项目。'));
    }
    if (['workspace-not-absolute', 'workspace-not-found', 'workspace-not-directory'].includes(error?.code)) {
      return result(t('这个项目已不可用，请重新发送「项目」查看列表。'));
    }
    if (error?.code === 'workspace-bot-not-found') {
      return result(t('机器人正在移除或已重新接入，无法切换项目。'));
    }
    if ([WORKSPACE_SESSION_STALE, 'agent-busy', 'session-conflict', 'workspace-conflict'].includes(error?.code)) {
      return result(t('项目或会话状态已发生变化，请重新发送「项目」后再试。'));
    }
    return result(t('暂时无法切换项目，请稍后重试。'));
  }
  const lines = [t('已切换当前聊天的项目为：{project}', { project })];
  if (previousSessionId && state?.sessionFor?.(key) !== previousSessionId) {
    lines.push(t('原会话仍保留在「会话」列表中，可以输入数字切回。'));
  }
  lines.push(t('接下来发送的消息会在新项目中处理。'));
  return result(lines.join('\n'));
}

function pickerFailure(resolved) {
  if (resolved.status === 'missing') {
    return result(t('选择列表已失效，请重新发送「会话」或「项目」。'));
  }
  if (resolved.status === 'expired') {
    return result(t('列表选择已过期，请重新发送「会话」或「项目」。'));
  }
  return result(resolved.number
    ? t('列表中没有编号 {number}。请选择 1–{count}，或回复「取消」退出。', {
      number: resolved.number, count: resolved.count,
    })
    : t('列表中没有这个编号。请回复列表中的数字，或回复「取消」退出。'));
}

async function runMappedCommand(command, { harness, state, key, options }) {
  return await runModelCommand(command, harness, state, key, options)
    ?? await runPresetCommand(command, harness, state, key, options)
    ?? await runControlCommand(command, harness, state, key, options)
    ?? await runHistoryCommand(command, harness, state, key, options)
    ?? await runCompactCommand(command, harness, state, key, options)
    ?? await runResetCommand(command, harness, state, key, options)
    ?? await runClearCommand(command, harness, state, key, options)
    ?? await runSessionNavTextCommand(command, harness, state, key, {
      signal: options.signal,
    });
}

/**
 * Execute one parsed shortcut. All state transitions happen before the first
 * awaited mutation for picker choices, so two queued numeric replies cannot
 * both claim the same list entry.
 */
export async function runDingtalkShortcut(plan, {
  harness,
  state,
  key,
  actor,
  store,
  options = {},
  helpText,
}) {
  if (!plan) return null;
  const signal = options.signal;
  if (plan.type === 'list-sessions') {
    return await listDingtalkSessions({ harness, state, key, store, actor, signal });
  }
  if (plan.type === 'list-workspaces') {
    return await listDingtalkProjects({ harness, store, actor, key, signal });
  }
  if (plan.type === 'picker') {
    const resolved = store.resolve(key, actor, plan.number, plan.pickerToken);
    if (resolved.status !== 'selected') return pickerFailure(resolved);
    if (resolved.kind === 'session') {
      return await selectSession({ choice: resolved.choice, harness, key, signal });
    }
    return await switchProject({ choice: resolved.choice, harness, state, key, signal });
  }
  if (plan.type === 'picker-cancel') {
    store.clear(key, actor);
    return result(t('已取消本次选择。'));
  }
  if (plan.type === 'new') {
    const created = await createConversationSession({
      state, harness, key, title: plan.title,
    });
    if (created.failed) return result(t('暂时无法创建新会话，请稍后重试。'));
    const lines = [t('已开启新会话。请发送你的问题。')];
    if (plan.title) lines.push(t('标题：{title}', { title: plan.title }));
    if (created.warning) lines.push(created.warning);
    return result(lines.join('\n'));
  }
  if (plan.type === 'current') {
    return await currentStatus({ harness, state, key, scope: plan.scope, signal });
  }
  if (plan.type === 'help') return result(helpText());
  if (plan.type === 'status') {
    await harness.ensureRunning({ signal });
    return result(t('钉钉机器人与 DeepSeek Harness 连接正常。'));
  }
  if (plan.type === 'message') {
    if (plan.messageKey === 'rename-usage') {
      return result(t('请在「重命名会话」后加上新标题，例如：重命名会话 修复登录。'));
    }
    return result('');
  }
  if (plan.type === 'command') {
    const response = await runMappedCommand(plan.slash, { harness, state, key, options });
    return response ?? result('');
  }
  return null;
}
