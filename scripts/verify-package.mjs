import assert from 'node:assert/strict';
import { access, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';

import { parseChannelSelection } from '../plugin-src/host/channel-selection.mjs';

const root = resolve(import.meta.dirname, '..');
const read = (path) => readFile(resolve(root, path), 'utf8');

for (const path of [
  'lib/index.js',
  'lib/client.js',
  'bin/dsh-im.mjs',
  'cordis.patch.yml',
  'src/channels/dingtalk/dingtalk-shortcuts.mjs',
  'src/channels/dingtalk/dingtalk-runtime.mjs',
  'plugin-src/host/channels/dingtalk/index.mjs',
  'plugin-src/client/channels/dingtalk/index.js',
  'README.md',
  'README.en.md',
  'docs/dingtalk-shortcuts.md',
  'docs/dingtalk-multi-bot-roles.md',
  'examples/dingtalk-roles/code-reviewer/.dsh/skills/code-review/SKILL.md',
  'examples/dingtalk-roles/researcher/.dsh/skills/source-research/SKILL.md',
  'examples/dingtalk-roles/operations/.dsh/skills/copywriting/SKILL.md',
  'LICENSE',
  'THIRD_PARTY_NOTICES.md',
]) {
  await access(resolve(root, path));
}

const [client, host, patch, manifestText, lockText] = await Promise.all([
  read('lib/client.js'),
  read('lib/index.js'),
  read('cordis.patch.yml'),
  read('package.json'),
  read('package-lock.json'),
]);
const manifest = JSON.parse(manifestText);
const lock = JSON.parse(lockText);

assert.equal(manifest.dependencies && Object.keys(manifest.dependencies).sort().join(','),
  'dingtalk-stream,qrcode');
assert.equal(Object.keys(manifest.optionalDependencies ?? {}).join(','), 'sharp');
assert.equal(manifest.dependencies['dingtalk-stream'], '2.1.4');
assert.equal(manifest.dependencies.qrcode, '1.5.4');
for (const name of [
  '@matrix-org/olm', '@tencent-connect/qqbot-connector', '@tencent-connect/qqbot-nodejs',
  '@wecom/aibot-node-sdk', '@larksuiteoapi/node-sdk', '@whiskeysockets/baileys',
  'imapflow', 'mailparser', 'nodemailer', 'silk-wasm', 'mpg123-decoder',
]) {
  assert.equal(manifest.dependencies?.[name] ?? manifest.devDependencies?.[name]
    ?? manifest.optionalDependencies?.[name], undefined, `${name} leaked into the DingTalk-only manifest`);
  assert.ok(!Object.hasOwn(lock.packages ?? {}, `node_modules/${name}`),
    `${name} is still present in package-lock.json`);
}
assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies);
assert.deepEqual(lock.packages[''].devDependencies, manifest.devDependencies);
assert.equal(lock.packages[''].version, manifest.version);
assert.equal(lock.packages[''].optionalDependencies?.sharp, '0.35.5');
assert.equal(manifest.bin?.['dsh-im'], 'bin/dsh-im.mjs');
assert.match(manifest.description, /钉钉/);
assert.doesNotMatch(JSON.stringify(manifest.keywords), /feishu|weixin|wecom|telegram|discord|whatsapp|matrix/i);
assert.match(patch, /name: '@xmanrui\/dsh-im'/);
assert.doesNotMatch(patch, /dsh-(?:feishu|weixin|wechat|wecom|qq|telegram|discord|whatsapp|matrix|slack)/i);
assert.match(manifest.dsh?.bundle?.patch ?? '', /cordis\.patch\.yml$/);
assert.ok(manifest.files?.includes('docs/dingtalk-shortcuts.md'));
assert.ok(manifest.files?.includes('docs/dingtalk-multi-bot-roles.md'));
assert.ok(manifest.files?.includes('examples/dingtalk-roles'));
assert.equal(manifest.scripts?.['build:full'], 'npm run build');
assert.match(manifest.scripts?.build ?? '', /--channels=dingtalk/);

// The shared build gate defaults to the only shipped channel.
const selection = parseChannelSelection(undefined);
assert.deepEqual(selection.selected, ['dingtalk']);
assert.equal(selection.disabled.length, 13);
assert.ok(!selection.disabled.includes('dingtalk'));
assert.throws(() => parseChannelSelection('feishu'), /DingTalk-only build/u);

// Host: only the DingTalk RPC provider was linked. Exact quoted routes avoid
// matching ordinary docs text in the bundled source.
for (const route of ['/dingtalk']) assert.ok(host.includes(`"${route}"`), `missing ${route}`);
for (const route of [
  '/feishu', '/weixin', '/wecom', '/qq', '/slack', '/telegram',
  '/discord', '/whatsapp', '/matrix', '/office',
]) {
  assert.ok(!host.includes(`"${route}"`), `${route} is still an active route in the Host bundle`);
}
for (const marker of [
  'list-sessions', 'list-workspaces', 'picker-cancel', 'rename-usage',
  'bindWorkspaceSession', 'workspace-manual-edit-disabled',
]) {
  assert.ok(host.includes(marker), `Host bundle is missing ${marker}`);
}
assert.ok(!/@xmanrui\/dsh-(?:feishu|weixin|dingtalk)/.test(host));
const hostSpecifiers = new Set();
for (const match of host.matchAll(/(?:from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/gu)) {
  const specifier = match[1];
  if (!specifier.startsWith('.') && !specifier.startsWith('node:')) hostSpecifiers.add(specifier);
}
const allowedRuntime = new Set([
  'dingtalk-stream', 'qrcode', 'sharp',
  ...Object.keys(manifest.dependencies ?? {}),
  ...Object.keys(manifest.optionalDependencies ?? {}),
]);
for (const specifier of hostSpecifiers) {
  assert.ok(allowedRuntime.has(specifier), `Host imports undeclared runtime package ${specifier}`);
}

// Client: esbuild inlined the same 13-channel disabled list produced by the
// build gate, which hides every settings tab other than DingTalk at runtime.
const disabledMatch = client.match(
  /define_DSH_IM_DISABLED_CHANNELS_default = (\[[^\]]*\]);/u,
);
assert.ok(disabledMatch, 'client bundle is missing the disabled-channel projection');
const disabledInClient = JSON.parse(disabledMatch[1]);
assert.equal(disabledInClient.length, 13);
assert.ok(!disabledInClient.includes('dingtalk'));
assert.ok(disabledInClient.includes('feishu') && disabledInClient.includes('wecomApp'));
assert.ok(client.includes('id: "@xmanrui/dsh-im"'));
assert.ok(client.includes('xmanrui-dsh-im'));
assert.ok(client.includes('settings.section'));
assert.ok(client.includes('DingtalkSettingsTab'));
assert.ok(client.includes('dingtalkRpcCall'));
assert.ok(!client.includes('settings.plugins.tab'));
assert.ok(client.includes('"dingtalk"'));
assert.ok(client.includes('"feishu"'));

const statClient = await stat(resolve(root, 'lib/client.js'));
const statHost = await stat(resolve(root, 'lib/index.js'));
assert.ok(statClient.size > 100_000, 'client bundle unexpectedly small');
assert.ok(statHost.size > 100_000, 'host bundle unexpectedly small');
if (process.platform !== 'win32') {
  const executable = await stat(resolve(root, 'bin/dsh-im.mjs'));
  assert.ok((executable.mode & 0o111) !== 0, 'dsh-im CLI is not executable');
}
assert.doesNotMatch(host + client, /private-bot-token|must-be-rolled-back|DEEPSEEK_API_KEY=/);

console.log('Verified DingTalk-only dsh-im package artifacts.');
