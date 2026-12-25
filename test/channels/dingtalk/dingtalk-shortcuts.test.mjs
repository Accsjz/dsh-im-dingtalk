import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  DINGTALK_SHORTCUT_TTL_MS,
  DingtalkShortcutStore,
  parseDingtalkShortcut,
  runDingtalkShortcut,
} from '../../../src/channels/dingtalk/dingtalk-shortcuts.mjs';

const KEY = 'group:shared-group';
const ACTOR = 'staff-a';

function stateFixture(initial = {}) {
  const sessions = new Map(Object.entries(initial));
  return {
    sessions,
    sessionFor: (key) => sessions.get(key) ?? null,
    setSession: async (key, sessionId) => { sessions.set(key, sessionId); return true; },
    clearSession: async (key) => { sessions.delete(key); },
  };
}

function harnessFor({ directories, titles, sessionsByDirectory, current, state }) {
  const calls = { bind: [], switchConversation: [], create: [] };
  let sessionTitles = new Map();
  for (const sessions of Object.values(sessionsByDirectory)) {
    for (const session of sessions) {
      if (session?.sessionId && session.title) sessionTitles.set(session.sessionId, session.title);
    }
  }
  const workspaceOfSession = new Map();
  for (const [directory, sessions] of Object.entries(sessionsByDirectory)) {
    for (const session of sessions) {
      if (session?.sessionId) workspaceOfSession.set(session.sessionId, directory);
    }
  }
  let currentWorkspace = current;
  const harness = {
    currentWorkspace: () => currentWorkspace,
    listWorkspaceEntries: async () => directories.map((path) => ({ path, title: titles[path] })),
    resolveConversationWorkspace: async () => currentWorkspace,
    assertWorkspaceScope: () => {},
    listWorkspaceSessions: async (workspace) => {
      const sessions = sessionsByDirectory[workspace];
      if (sessions instanceof Error) throw sessions;
      return { workspace, sessions: sessions ?? [] };
    },
    bindWorkspaceSession: async (key, sessionId) => {
      calls.bind.push({ key, sessionId });
      const workspace = workspaceOfSession.get(sessionId);
      assert.ok(workspace, `unknown session ${sessionId}`);
      currentWorkspace = workspace;
      await state.setSession(key, sessionId);
      return {
        sessionId,
        title: sessionTitles.get(sessionId) ?? '',
        workspace,
        archived: false,
      };
    },
    switchConversationWorkspace: async (key, workspace) => {
      calls.switchConversation.push({ key, workspace });
      currentWorkspace = workspace;
      const sessionId = state.sessionFor(key);
      if (sessionId && workspaceOfSession.get(sessionId) !== workspace) {
        await state.clearSession(key);
      }
      return workspace;
    },
    createSession: async (options) => {
      calls.create.push(options);
      return `session-new-${calls.create.length}`;
    },
  };
  return { harness, calls };
}

async function catalogFixture(t, { nowTime } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-dingtalk-shortcuts-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directoryA = join(root, 'project-a');
  const directoryB = join(root, 'project-b');
  const { mkdir } = await import('node:fs/promises');
  await mkdir(directoryA);
  await mkdir(directoryB);
  const now = nowTime ?? Date.now();
  const sessionsByDirectory = {
    [directoryA]: [
      { sessionId: 'session-a1', title: '修复登录', time: now - 60_000 },
      { sessionId: 'session-archived', title: '旧记录', archived: true },
      { sessionId: 'session-a2', title: '补充测试', time: now - 2 * 86_400_000 },
    ],
    [directoryB]: [{ sessionId: 'session-b1', title: '设计评审' }],
  };
  const state = stateFixture({ [KEY]: 'session-a1' });
  const created = harnessFor({
    directories: [directoryA, directoryB],
    titles: { [directoryA]: '项目甲', [directoryB]: '项目乙' },
    sessionsByDirectory,
    current: directoryA,
    state,
  });
  return { state, directoryA, directoryB, ...created };
}

test('shortcut parser accepts only complete phrases and maps them to canonical commands', () => {
  const expected = new Map([
    ['会话', { type: 'list-sessions', commandName: 'sessionlist' }],
    ['会话列表', { type: 'list-sessions', commandName: 'sessionlist' }],
    ['全部会话', { type: 'list-sessions', commandName: 'sessionlist' }],
    ['查看所有会话', { type: 'list-sessions', commandName: 'sessionlist' }],
    ['项目', { type: 'list-workspaces', commandName: 'workspacelist' }],
    ['全部项目', { type: 'list-workspaces', commandName: 'workspacelist' }],
    ['工作区列表', { type: 'list-workspaces', commandName: 'workspacelist' }],
    ['当前', { type: 'current', commandName: 'status', scope: 'all' }],
    ['当前项目', { type: 'current', commandName: 'status', scope: 'workspace' }],
    ['当前会话', { type: 'current', commandName: 'status', scope: 'session' }],
    ['帮助', { type: 'help', commandName: 'help' }],
    ['状态', { type: 'status', commandName: 'status' }],
    ['停止', { type: 'command', commandName: 'stop', slash: '/stop' }],
    ['压缩上下文', { type: 'command', commandName: 'compact', slash: '/compact' }],
    ['清空上下文', { type: 'command', commandName: 'clear', slash: '/clear' }],
    ['重置会话', { type: 'command', commandName: 'reset', slash: '/reset' }],
    ['上一个会话', { type: 'command', commandName: 'prev', slash: '/prev' }],
    ['下一个会话', { type: 'command', commandName: 'next', slash: '/next' }],
    ['历史', { type: 'command', commandName: 'history', slash: '/history' }],
    ['历史 5', { type: 'command', commandName: 'history', slash: '/history 5' }],
    ['模型', { type: 'command', commandName: 'models', slash: '/models' }],
    ['模型 2', { type: 'command', commandName: 'model', slash: '/model 2' }],
    ['预设', { type: 'command', commandName: 'presetlist', slash: '/presetlist' }],
    ['预设 2', { type: 'command', commandName: 'preset', slash: '/preset 2' }],
    ['预设 默认', { type: 'command', commandName: 'preset', slash: '/preset --default' }],
    ['推理等级', { type: 'command', commandName: 'reasoninglist', slash: '/reasoninglist' }],
    ['推理等级 2', { type: 'command', commandName: 'reasoning', slash: '/reasoning 2' }],
    ['推理等级 默认', { type: 'command', commandName: 'reasoning', slash: '/reasoning --default' }],
    ['重命名会话 修复 登录', { type: 'command', commandName: 'title', slash: '/title 修复 登录' }],
  ]);
  for (const [phrase, plan] of expected) {
    assert.deepEqual(parseDingtalkShortcut(phrase), plan, phrase);
  }
  const created = parseDingtalkShortcut('新建会话 修复登录');
  assert.equal(created.type, 'new');
  assert.equal(created.commandName, 'new');
  assert.equal(created.title, '修复登录');
  assert.equal(parseDingtalkShortcut('新建会话').title, null);
  assert.equal(parseDingtalkShortcut('重命名会话').type, 'message');

  for (const ordinaryPrompt of [
    '2', '0', '会话 2', '查询会话', '帮我新建会话', '模型性能怎么样',
    '预设是什么意思', '历史上有哪些版本', '取消', '停止服务', '',
  ]) {
    assert.equal(parseDingtalkShortcut(ordinaryPrompt), null, ordinaryPrompt);
  }
});

test('numbered shortcut store is chat/actor scoped, one-shot, expiring and token fenced', () => {
  let now = 1_000;
  const store = new DingtalkShortcutStore({ now: () => now });
  const first = store.set(KEY, ACTOR, 'session', [{ sessionId: 'session-a' }, { sessionId: 'session-b' }]);
  assert.deepEqual(store.peek(KEY, ACTOR), {
    kind: 'session', token: first.token, expiresAt: 1_000 + DINGTALK_SHORTCUT_TTL_MS, expired: false,
  });
  assert.equal(store.peek('group:another', ACTOR), null);
  assert.equal(store.peek(KEY, 'staff-b'), null);
  assert.deepEqual(store.resolve(KEY, ACTOR, 1, 'stale-token'), { status: 'missing' });
  assert.deepEqual(store.resolve(KEY, ACTOR, 1, first.token), {
    status: 'selected', kind: 'session', number: 1, choice: { sessionId: 'session-a' },
  });
  assert.equal(store.peek(KEY, ACTOR), null);

  const second = store.set(KEY, ACTOR, 'workspace', [{ path: 'C:\\a' }]);
  assert.deepEqual(store.resolve(KEY, ACTOR, 4, second.token), {
    status: 'invalid', kind: 'workspace', count: 1, number: 4,
  });
  assert.ok(store.peek(KEY, ACTOR), 'an out-of-range reply leaves the list available for a correction');
  now += DINGTALK_SHORTCUT_TTL_MS;
  assert.equal(store.peek(KEY, ACTOR).expired, true);
  assert.deepEqual(store.resolve(KEY, ACTOR, 1, second.token), {
    status: 'expired', kind: 'workspace',
  });
  assert.equal(store.peek(KEY, ACTOR), null);
});

test('会话 lists live sessions across projects and a numeric reply binds the chosen session', async (t) => {
  const fixture = await catalogFixture(t);
  const store = new DingtalkShortcutStore();
  const context = {
    harness: fixture.harness, state: fixture.state, key: KEY, actor: ACTOR, store, helpText: () => '',
  };
  const listed = await runDingtalkShortcut(parseDingtalkShortcut('会话'), context);
  assert.match(listed.message, /全部会话（3 个，来自 2 个项目）/);
  assert.match(listed.message, /项目：项目甲 — /);
  assert.match(listed.message, /项目：项目乙 — /);
  assert.match(listed.message, /1\. 修复登录.*（当前会话）/);
  assert.match(listed.message, /2\. 补充测试/);
  assert.match(listed.message, /3\. 设计评审/);
  assert.match(listed.message, /已隐藏 1 个归档会话/);
  assert.doesNotMatch(listed.message, /旧记录/);
  assert.equal(fixture.calls.bind.length, 0, 'listing never changes the binding');

  const peek = store.peek(KEY, ACTOR);
  assert.equal(parseDingtalkShortcut('3', { picker: peek }).commandName, 'session');
  assert.equal(parseDingtalkShortcut('3'), null, 'a number is ordinary text without a list');
  const selected = await runDingtalkShortcut(parseDingtalkShortcut('3', { picker: peek }), context);
  assert.equal(fixture.state.sessionFor(KEY), 'session-b1');
  assert.deepEqual(fixture.calls.bind, [{ key: KEY, sessionId: 'session-b1' }]);
  assert.match(selected.message, /当前聊天已绑定会话/);
  assert.match(selected.message, /设计评审/);
  assert.equal(store.peek(KEY, ACTOR), null);
  assert.equal(fixture.calls.switchConversation.length, 0, 'explicit Session IDs keep the established binding rules');
});

test('会话 skips unreadable projects and reports an out-of-range choice without consuming the list', async (t) => {
  const fixture = await catalogFixture(t);
  fixture.harness.listWorkspaceSessions = async (workspace) => {
    if (workspace === fixture.directoryB) throw new Error('private read failure');
    return {
      workspace,
      sessions: [{ sessionId: 'session-a1', title: '修复登录' }],
    };
  };
  const store = new DingtalkShortcutStore();
  const context = {
    harness: fixture.harness, state: fixture.state, key: KEY, actor: ACTOR, store,
  };
  const listed = await runDingtalkShortcut(parseDingtalkShortcut('会话'), context);
  assert.match(listed.message, /另有 1 个项目暂时无法读取/);
  assert.doesNotMatch(listed.message, /private read failure/);
  const invalid = await runDingtalkShortcut(
    parseDingtalkShortcut('9', { picker: store.peek(KEY, ACTOR) }),
    context,
  );
  assert.match(invalid.message, /列表中没有编号 9/);
  assert.ok(store.peek(KEY, ACTOR), 'an invalid number can be corrected with a valid one');
  const pick = parseDingtalkShortcut('1', { picker: store.peek(KEY, ACTOR) });
  const picked = await runDingtalkShortcut(pick, context);
  assert.match(picked.message, /当前聊天已绑定会话/);
  assert.equal(store.peek(KEY, ACTOR), null);
  const repeated = await runDingtalkShortcut(pick, context);
  assert.match(repeated.message, /选择列表已失效/);
});

test('expired or cancelled numbered choices never reach the model as prompts', async (t) => {
  const fixture = await catalogFixture(t);
  let now = 50_000;
  const store = new DingtalkShortcutStore({ now: () => now });
  const context = {
    harness: fixture.harness, state: fixture.state, key: KEY, actor: ACTOR, store,
  };
  await runDingtalkShortcut(parseDingtalkShortcut('项目'), context);
  const expiredPlan = parseDingtalkShortcut('1', { picker: store.peek(KEY, ACTOR) });
  now += DINGTALK_SHORTCUT_TTL_MS;
  const expired = await runDingtalkShortcut(expiredPlan, context);
  assert.match(expired.message, /列表选择已过期/);
  assert.equal(fixture.calls.switchConversation.length, 0);
  assert.equal(store.peek(KEY, ACTOR), null);

  await runDingtalkShortcut(parseDingtalkShortcut('会话'), context);
  assert.ok(store.peek(KEY, ACTOR));
  const cancel = parseDingtalkShortcut('取消', { picker: store.peek(KEY, ACTOR) });
  assert.equal(cancel.type, 'picker-cancel');
  const cancelled = await runDingtalkShortcut(cancel, context);
  assert.match(cancelled.message, /已取消本次选择/);
  assert.equal(store.peek(KEY, ACTOR), null);
  assert.equal(fixture.calls.bind.length, 0);
});

test('项目 lists projects, marks the current one and a numeric reply switches only this chat', async (t) => {
  const fixture = await catalogFixture(t);
  const store = new DingtalkShortcutStore();
  const context = {
    harness: fixture.harness, state: fixture.state, key: KEY, actor: ACTOR, store,
  };
  const listed = await runDingtalkShortcut(parseDingtalkShortcut('项目'), context);
  assert.match(listed.message, /当前项目：/);
  assert.match(listed.message, /全部项目（2）/);
  assert.match(listed.message, /1\. 项目甲 — .*（当前）/);
  assert.match(listed.message, /2\. 项目乙 — /);
  assert.match(listed.message, /不影响其他聊天/);
  const picker = store.peek(KEY, ACTOR);
  assert.equal(picker.kind, 'workspace');
  assert.equal(parseDingtalkShortcut('2', { picker }).commandName, 'workspace');
  const picked = await runDingtalkShortcut(parseDingtalkShortcut('2', { picker }), context);
  assert.deepEqual(fixture.calls.switchConversation, [{ key: KEY, workspace: fixture.directoryB }]);
  assert.equal(fixture.state.sessionFor(KEY), null);
  assert.match(picked.message, new RegExp(fixture.directoryB.replaceAll('\\', '\\\\')));
  assert.match(picked.message, /原会话仍保留/);
  assert.equal(fixture.calls.bind.length, 0);
});

test('当前, 新建会话 and mapped local commands work without calling the model', async (t) => {
  const fixture = await catalogFixture(t);
  const store = new DingtalkShortcutStore();
  let helpCalls = 0;
  const context = {
    harness: fixture.harness, state: fixture.state, key: KEY, actor: ACTOR, store,
    options: { signal: new AbortController().signal }, helpText: () => {
      helpCalls += 1;
      return 'test help';
    },
  };
  const current = await runDingtalkShortcut(parseDingtalkShortcut('当前'), context);
  assert.match(current.message, /当前项目：/);
  assert.match(current.message, /当前会话：修复登录/);
  assert.match(current.message, /ID：session-a1/);

  const help = await runDingtalkShortcut(parseDingtalkShortcut('帮助'), context);
  assert.equal(help.message, 'test help');
  assert.equal(helpCalls, 1);

  const created = await runDingtalkShortcut(parseDingtalkShortcut('新建会话 发布检查'), context);
  assert.match(created.message, /已开启新会话/);
  assert.match(created.message, /标题：发布检查/);
  assert.equal(fixture.calls.create.length, 1);
  assert.equal(fixture.state.sessionFor(KEY), 'session-new-1');
  assert.equal(fixture.calls.create[0].conversationKey, KEY);

  const usage = await runDingtalkShortcut(parseDingtalkShortcut('重命名会话'), context);
  assert.match(usage.message, /重命名会话/);
});
