# dsh-im · DingTalk edition

A DingTalk-only fork of [xmanrui/dsh-im](https://github.com/xmanrui/dsh-im), based on `5.14.1`.

- **Only DingTalk is built and loaded.** The Host build stubs other channel entries, the Host bundle only registers `/dingtalk`, the settings page hides all other channel tabs, and runtime dependencies are trimmed to `dingtalk-stream`, `qrcode`, and optional `sharp`. Upstream channel sources and shared Client components remain in the repository for history but are not enabled or shown.
- **Built-in Chinese shortcuts.** Send `会话` (sessions), `项目` (projects), `新建会话` (new session), `当前` (current), `历史` (history), `模型 2` (model 2), `预设 2` (preset 2), `停止任务` (stop), and similar phrases without a slash. `会话` and `项目` show numbered lists; reply with a number to switch. The gesture is scoped to the same chat and sender, expires after five minutes, is one-shot, and yields to pending questions, approvals, and batch input.
- **Per-bot roles and skills are supported.** Multiple DingTalk bots can be added in the same group. Each has its own credentials, Stream connection, state, workspace, model, and Agent Preset. Point each bot at a role workspace containing its own `.dsh/skills/<name>/SKILL.md`, and/or select a role-specific DSH Agent Preset. Use `新建会话` after changing a preset. See the [Chinese guide](docs/dingtalk-multi-bot-roles.md) for details and an important note about DSH project-root discovery.

This is a local customization. Do not use the built-in online updater: the upstream npm package contains other channels and would overwrite this fork.

## Commands

```sh
npm install
npm run check
```

The deliverables are `lib/index.js` (Host) and `lib/client.js` (Client). For DSH Desktop, use **Plugins → Add local plugin** and select this directory. Disable or remove any previously installed upstream `@xmanrui/dsh-im` first.

See [README.md](README.md) for the command table. Full shortcut semantics, aliases, permission names, and edge cases are documented in [docs/dingtalk-shortcuts.md](docs/dingtalk-shortcuts.md) (Chinese).
