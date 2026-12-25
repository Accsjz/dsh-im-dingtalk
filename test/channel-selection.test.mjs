import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  CHANNEL_KEYS,
  SHIPPED_CHANNEL_KEYS,
  channelSelectionArgument,
  describeSelection,
  disabledChannelStubs,
  findChannel,
  parseChannelSelection,
} from '../plugin-src/host/channel-selection.mjs';

test('no selection, empty values and all resolve to the DingTalk-only build', () => {
  for (const raw of [undefined, null, '', '   ', 'all']) {
    const selection = parseChannelSelection(raw);
    assert.deepEqual(selection.selected, ['dingtalk']);
    assert.deepEqual(selection.selected, [...SHIPPED_CHANNEL_KEYS]);
    assert.equal(selection.disabled.length, CHANNEL_KEYS.length - 1);
    assert.ok(!selection.disabled.includes('dingtalk'));
    assert.ok(selection.disabled.includes('feishu'));
    assert.ok(selection.disabled.includes('weixin'));
  }
});

test('a build for another channel fails instead of returning a partial bundle', () => {
  for (const raw of ['feishu', 'weixin', 'wecom-app', 'telegram', 'dingtalk,feishu']) {
    assert.throws(() => parseChannelSelection(raw), /DingTalk-only build/u);
  }
});

test('the only shipped channel is accepted in its documented spellings', () => {
  for (const raw of ['dingtalk', 'dingtalk,dingtalk', ' dingtalk ', 'all,dingtalk']) {
    const selection = parseChannelSelection(raw);
    assert.deepEqual(selection.selected, ['dingtalk'], raw);
    assert.equal(selection.disabled.length, CHANNEL_KEYS.length - 1, raw);
  }
});

test('an unknown channel fails the build instead of shipping a surprise', () => {
  assert.throws(() => parseChannelSelection('dingtalk,wechat'), /unknown channel\(s\) wechat/u);
});

test('the flag wins over the environment variable', () => {
  const env = { DSH_IM_CHANNELS: 'feishu' };
  assert.equal(channelSelectionArgument([], env), 'feishu');
  assert.equal(channelSelectionArgument(['--channels=telegram'], env), 'telegram');
  assert.equal(channelSelectionArgument(['--minify'], {}), undefined);
});

test('every channel has a distinct key and directory', () => {
  const keys = new Set();
  const dirs = new Set();
  for (const key of CHANNEL_KEYS) {
    const channel = findChannel(key);
    assert.ok(channel, `${key} resolves`);
    assert.ok(!keys.has(channel.key), `${channel.key} is unique`);
    assert.ok(!dirs.has(channel.dir), `${channel.dir} is unique`);
    keys.add(channel.key);
    dirs.add(channel.dir);
  }
  assert.equal(findChannel('wecom-app').key, 'wecomApp');
  assert.equal(findChannel('nope'), null);
});

test('the stub plugin only intercepts dropped channel entries', async () => {
  const plugin = disabledChannelStubs(['weixin']);
  const resolved = [];
  const loaded = [];
  plugin.setup({
    onResolve(_options, callback) {
      for (const path of [
        './channels/weixin/index.mjs',
        './channels/feishu/index.mjs',
        './channels/weixin/rpc.mjs',
      ]) {
        resolved.push([path, callback({ path }, {})]);
      }
    },
    onLoad(_options, callback) {
      loaded.push(callback({ path: './channels/weixin/index.mjs', namespace: 'dsh-im-disabled-channel' }));
    },
  });
  const byPath = new Map(resolved);
  assert.deepEqual(byPath.get('./channels/weixin/index.mjs'), {
    path: './channels/weixin/index.mjs',
    namespace: 'dsh-im-disabled-channel',
  });
  // A kept channel and a deeper module of the dropped one stay untouched.
  assert.equal(byPath.get('./channels/feishu/index.mjs'), null);
  assert.equal(byPath.get('./channels/weixin/rpc.mjs'), null);
  assert.match(loaded[0].contents, /export async function apply/u);
});

test('the build log names what went in', () => {
  assert.equal(describeSelection(parseChannelSelection(undefined)), `channels: dingtalk (stubbed: ${CHANNEL_KEYS.length - 1})`);
  assert.match(describeSelection(parseChannelSelection('dingtalk')), /^channels: dingtalk \(stubbed: 13\)$/u);
});
