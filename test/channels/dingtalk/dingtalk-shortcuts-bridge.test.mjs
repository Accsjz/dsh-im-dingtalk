import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  COMMAND_PERMISSION_DENIED_MESSAGE,
} from '../access-policy-fixture.mjs';
import { DingtalkHarnessBridge } from '../../../src/channels/dingtalk/dingtalk-bridge.mjs';
import {
  createAccessPolicy,
  createAccessPolicyScope,
} from '../../../src/channels/shared/access-policy.mjs';

const GROUP_ID = 'shared-group';
const GROUP_KEY = `group:${GROUP_ID}`;
const DIRECT_KEY = 'p2p:staff-a';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function eventually(predicate, message = 'condition was not met') {
  const deadline = Date.now() + 1_500;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  assert.fail(message);
}

function message(id, text, overrides = {}) {
  return {
    msgId: id,
    msgtype: 'text',
    text: { content: text },
    conversationType: '2',
    conversationId: GROUP_ID,
    isInAtList: true,
    senderStaffId: 'staff-a',
    senderNick: '钉钉用户',
    sessionWebhook: `https://oapi.dingtalk.com/robot/reply?ticket=${id}`,
    ...overrides,
  };
}

function stateFixture(initial = {}) {
  const sessions = new Map(Object.entries(initial));
  const seen = new Set();
  return {
    sessions,
    seen,
    hasSeen: (id) => seen.has(id),
    markSeen: async (id) => seen.add(id),
    rememberAuthor: async () => {},
    rememberOutboundMessage: async () => {},
    recentOutboundTextFor: () => null,
    sessionFor: (key) => sessions.get(key) ?? null,
    setSession: async (key, sessionId) => { sessions.set(key, sessionId); return true; },
    clearSession: async (key) => { sessions.delete(key); },
    pendingSenders: () => [],
  };
}

function promptText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    return value.filter((block) => block?.type === 'text').map((block) => block.text).join('\n');
  }
  return '';
}

async function fixture(t, { initialState = { [GROUP_KEY]: 'session-a1' }, accessPolicy } = {}) {
  const root = await mkdtemp(join(tmpdir(), 'dsh-dingtalk-shortcut-bridge-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directoryA = join(root, 'project-a');
  const directoryB = join(root, 'project-b');
  await mkdir(directoryA);
  await mkdir(directoryB);
  const sessionsByDirectory = {
    [directoryA]: [
      { sessionId: 'session-a1', title: '修复登录' },
      { sessionId: 'session-a2', title: '补充测试' },
    ],
    [directoryB]: [{ sessionId: 'session-b1', title: '设计评审' }],
  };
  const titles = { [directoryA]: '项目甲', [directoryB]: '项目乙' };
  const workspaceOfSession = new Map();
  const sessionTitles = new Map();
  for (const [directory, sessions] of Object.entries(sessionsByDirectory)) {
    for (const session of sessions) {
      workspaceOfSession.set(session.sessionId, directory);
      sessionTitles.set(session.sessionId, session.title);
    }
  }
  let currentWorkspace = directoryA;
  const state = stateFixture(initialState);
  const sent = [];
  const asked = [];
  const calls = { bind: [], switchConversation: [], create: [], ask: [] };
  const harness = {
    currentWorkspace: () => currentWorkspace,
    listWorkspaceEntries: async () => [directoryA, directoryB].map((path) => ({ path, title: titles[path] })),
    resolveConversationWorkspace: async () => currentWorkspace,
    assertWorkspaceScope: () => {},
    ensureRunning: async () => {},
    sessionExists: async () => true,
    listWorkspaceSessions: async (workspace) => ({ workspace, sessions: sessionsByDirectory[workspace] ?? [] }),
    bindWorkspaceSession: async (key, sessionId) => {
      calls.bind.push({ key, sessionId });
      const workspace = workspaceOfSession.get(sessionId);
      assert.ok(workspace, `unknown session ${sessionId}`);
      currentWorkspace = workspace;
      await state.setSession(key, sessionId);
      return { sessionId, title: sessionTitles.get(sessionId) ?? '', workspace, archived: false };
    },
    switchConversationWorkspace: async (key, workspace) => {
      calls.switchConversation.push({ key, workspace });
      currentWorkspace = workspace;
      const bound = state.sessionFor(key);
      if (bound && workspaceOfSession.get(bound) !== workspace) await state.clearSession(key);
      return workspace;
    },
    createSession: async (options) => {
      calls.create.push(options);
      return `session-new-${calls.create.length}`;
    },
    ask: async (_sessionId, content) => {
      const text = promptText(content);
      calls.ask.push(text);
      asked.push(text);
      return `模型收到：${text}`;
    },
  };
  const bridge = new DingtalkHarnessBridge({
    api: { sendText: async ({ text }) => { sent.push(text); } },
    clientId: 'ding-client',
    clientSecret: 'host-secret',
    harness,
    state,
    ...(accessPolicy ? { accessPolicy } : {}),
  });
  return { bridge, state, harness, sent, asked, calls, directoryA, directoryB, sessionsByDirectory };
}

test('DingTalk accepts 会话/项目/number/新建会话 as local commands in their designed order', async (t) => {
  const f = await fixture(t);

  await f.bridge.accept(message('shortcut-list', '会话'));
  assert.match(f.sent.at(-1), /全部会话（3 个，来自 2 个项目）/);
  assert.match(f.sent.at(-1), /1\. 修复登录.*（当前会话）/);
  assert.match(f.sent.at(-1), /3\. 设计评审/);
  assert.equal(f.calls.bind.length, 0);
  assert.equal(f.asked.length, 0);

  // Another group member's "2" is ordinary text, not staff-a's pending picker.
  await f.bridge.accept(message('intruder-number', '2', { senderStaffId: 'staff-b', senderNick: '乙' }));
  assert.deepEqual(f.asked, ['2']);
  assert.equal(f.state.sessionFor(GROUP_KEY), 'session-a1');
  assert.equal(f.calls.bind.length, 0);

  await f.bridge.accept(message('shortcut-pick-session', '3'));
  assert.equal(f.state.sessionFor(GROUP_KEY), 'session-b1');
  assert.deepEqual(f.calls.bind, [{ key: GROUP_KEY, sessionId: 'session-b1' }]);
  assert.match(f.sent.at(-1), /当前聊天已绑定会话/);
  assert.match(f.sent.at(-1), /设计评审/);
  assert.equal(f.asked.length, 1);

  await f.bridge.accept(message('shortcut-projects', '项目'));
  assert.match(f.sent.at(-1), /全部项目（2）/);
  assert.match(f.sent.at(-1), /1\. 项目乙 — .*（当前）/);
  assert.match(f.sent.at(-1), /2\. 项目甲 — /);
  await f.bridge.accept(message('shortcut-pick-project', '2'));
  assert.deepEqual(f.calls.switchConversation, [{ key: GROUP_KEY, workspace: f.directoryA }]);
  assert.equal(f.state.sessionFor(GROUP_KEY), null);
  assert.match(f.sent.at(-1), /原会话仍保留/);
  assert.equal(f.asked.length, 1);

  await f.bridge.accept(message('shortcut-new', '新建会话 发布检查'));
  assert.equal(f.state.sessionFor(GROUP_KEY), 'session-new-1');
  assert.equal(f.calls.create.length, 1);
  assert.equal(f.calls.create[0].conversationKey, GROUP_KEY);
  assert.match(f.sent.at(-1), /已开启新会话/);
  assert.match(f.sent.at(-1), /标题：发布检查/);
  assert.equal(f.asked.length, 1);

  // The gesture was consumed. A later number is an ordinary prompt again.
  await f.bridge.accept(message('plain-number-after', '2'));
  assert.deepEqual(f.asked, ['2', '2']);
  assert.match(f.sent.at(-1), /模型收到：2/);
});

test('帮助 exposes the default shortcuts while the picker respects command allowlists', async (t) => {
  const scope = createAccessPolicyScope({
    mode: 'open',
    open: {
      defaultCanExecuteCommands: false,
      commandPermissionOverrides: [],
      commandAllowlist: ['help', 'sessionlist', 'session', 'workspacelist'],
    },
    allowlist: { users: [] },
  });
  const accessPolicy = {
    getSettings: () => createAccessPolicy({ direct: scope, group: scope }),
    isPrivileged: () => false,
  };
  const f = await fixture(t, {
    initialState: { [DIRECT_KEY]: 'session-a1' },
    accessPolicy,
  });
  const direct = (id, text) => message(id, text, { conversationType: '1', conversationId: 'direct-room' });

  await f.bridge.accept(direct('allow-help', '帮助'));
  assert.match(f.sent.at(-1), /钉钉快捷指令/);
  assert.match(f.sent.at(-1), /新建会话 \[标题\]/);
  assert.match(f.sent.at(-1), /回复数字切换/);

  // Listing projects maps to workspacelist and is allowed. Picking one maps to
  // workspace, which this allowlist intentionally omits.
  await f.bridge.accept(direct('allow-project-list', '项目'));
  assert.match(f.sent.at(-1), /全部项目（2）/);
  await f.bridge.accept(direct('deny-project-pick', '2'));
  assert.equal(f.sent.at(-1), COMMAND_PERMISSION_DENIED_MESSAGE);
  assert.deepEqual(f.calls.switchConversation, []);
  // The denied attempt ended the gesture: the same number is ordinary prose,
  // not a second attempt at an unauthorized project switch.
  await f.bridge.accept(direct('deny-picker-cleared', '2'));
  assert.deepEqual(f.asked, ['2']);
  assert.deepEqual(f.calls.switchConversation, []);

  // A new list replaces the old one. Its numeric reply maps to "session",
  // which this allowlist explicitly grants.
  await f.bridge.accept(direct('allow-session-list', '会话'));
  assert.match(f.sent.at(-1), /全部会话（3 个/);
  await f.bridge.accept(direct('allow-session-pick', '2'));
  assert.equal(f.state.sessionFor(DIRECT_KEY), 'session-a2');
  assert.deepEqual(f.calls.bind, [{ key: DIRECT_KEY, sessionId: 'session-a2' }]);
});

test('a numeric reply answers a pending Harness question before any active shortcut picker', async (t) => {
  const f = await fixture(t);
  const submitted = deferred();
  let answer = null;
  f.harness.ask = async (sessionId, content, options) => {
    const text = promptText(content);
    f.calls.ask.push(text);
    f.asked.push(text);
    if (text !== '开始问答') return `模型收到：${text}`;
    await options.onInteraction({
      kind: 'question',
      interactionId: 'dingtalk-shortcut-question',
      rpcId: 'dingtalk-shortcut-question',
      sessionId,
      payload: {
        type: 'question/requested',
        sessionId,
        questions: [{ id: 'choice', question: '请选择编号' }],
      },
      respond: async (result) => {
        answer = result;
        submitted.resolve(result);
        return { accepted: true };
      },
    });
    await submitted.promise;
    return '问答完成';
  };

  const asking = f.bridge.accept(message('question-start', '开始问答'));
  await eventually(() => f.sent.some((text) => text.includes('请选择编号')));

  // Listing remains available while a question is pending, so a picker exists.
  await f.bridge.accept(message('question-list', '会话'));
  assert.match(f.sent.at(-1), /全部会话/);

  // "2" is the answer to the question, not a session switch.
  await f.bridge.accept(message('question-number', '2'));
  await asking;
  assert.equal(answer.value.answer.answers[0].custom, '2');
  assert.equal(f.state.sessionFor(GROUP_KEY), 'session-a1');
  assert.equal(f.calls.bind.length, 0);
  assert.equal(f.sent.at(-1), '问答完成');

  // The pending gesture was cleared by the answer; a later number is prose.
  const before = f.calls.ask.length;
  await f.bridge.accept(message('question-number-after', '2'));
  assert.equal(f.calls.bind.length, 0);
  assert.equal(f.calls.ask.length, before + 1);
});
