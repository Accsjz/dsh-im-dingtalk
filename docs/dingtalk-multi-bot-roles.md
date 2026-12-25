# 同一钉钉群里的多机器人、不同角色与 Skill

## 结论

**能，而且当前代码已经具备多机器人基础，不需要把多个机器人合并成一个进程连接。**

在钉钉开放平台为每个角色各创建一个企业内部应用机器人，分别取得 Client ID / Client Secret，然后在 DSH 的钉钉设置页逐个接入。把几个机器人都拉进同一个钉钉群后，在群里 @ 特定机器人即可把问题交给对应角色。每个机器人可以独立配置：

| 维度 | 隔离位置 | 用途 |
| --- | --- | --- |
| 凭据与 Stream 连接 | 每机器人 `clientId` / Secret、独立 `DWClient` | 每条机器人各自接收事件、各自回复 |
| 聊天到会话的映射 | `bots/<botId>/state.json` | 同一群里的不同机器人不会共享当前会话 |
| 工作区（项目） | `BotWorkspaceStore` 的每机器人 workspace | 一个角色一套资料、项目文件与项目级 Skill |
| 模型 | 每机器人模型设置 | 轻量角色用快模型，复杂审阅用强模型 |
| Agent Preset | 每机器人 Preset | 不同人格提示词、工具集合、Skill 来源与可见性 |
| 访问策略 | 每机器人独立 | 群内哪些人可以使用、哪些命令可执行 |

钉钉官方接收消息文档说明：用户 @群机器人或单聊机器人时，钉钉才向**该机器人**的回调投递消息（[接收消息协议](https://open.dingtalk.com/document/robots/receive-message.md)）。本插件群聊侧沿用 `conversationType === "2"` 时必须 `isInAtList === true` 的门槛，并使用每个机器人自己的 Stream 客户端。

> 真机注意事项：不同钉钉租户对群内 @ 机器人/机器人之间互动的投递可能有细微差异。上线前请用测试群逐一 @ 每个机器人，确认只回复目标机器人；需要多个机器人同时回答时再在同一条消息中显式 @ 它们。不要把 `@所有人` 当成定点触发。如果实际租户把未 @ 本机器人的群消息也投递过来，请反馈事件里的 `isInAtList`、`atUsers`、`robotCode`，再按真实样本补目标校验。

## 已有实现与测试证据

- `DingtalkController` 用 `#runtimes` 按 `botId` 管理多个 runtime；`initialize()` 逐个读取已配置机器人。测试：`initialize manages multiple configured bot runtimes independently`。
- `plugin-src/host/channels/dingtalk/production.mjs` 为每个 runtime 创建 `createBotWorkspaceScope`，传入各自的 `state`、`accessPolicy`、`contextEnhancement`；状态路径是 `bots/<botId>/state.json`。
- `BotWorkspaceStore` 按 `botId` 保存工作区、模型、Agent Preset、上下文增强、访问策略。`createSession` 会把当前机器人的 `agentPreset` 和 `workspace` 传给 Harness。
- `test/channels/dingtalk/production.test.mjs` 验证每机器人状态路径和默认 Preset 的独立性；设置页可重复扫码或用凭据添加多个机器人。

也就是说，不需要为“同群多机器人”再发明一个新容器；关键是**每个角色使用不同机器人账号、不同 Preset/工作区，并把权限收紧**。

## 推荐部署：三个角色示例

| 钉钉机器人 | 角色 | 建议工作区/资料 | 建议 Skill 示例 |
| --- | --- | --- | --- |
| 审阅助手 | 代码审查、风险检查 | 待审项目目录或只读副本 | `code-review` |
| 调研助手 | 检索、资料归纳 | 资料库/调研目录 | `source-research` |
| 运营助手 | 公告、文案、培训材料 | 运营资料目录 | `copywriting` |

仓库提供了可复制的角色 Skill 模板：

```text
examples/dingtalk-roles/
  code-reviewer/.dsh/skills/code-review/SKILL.md
  researcher/.dsh/skills/source-research/SKILL.md
  operations/.dsh/skills/copywriting/SKILL.md
```

> **一定要先复制到仓库之外。** DSH 的本地 Skill 发现会把最近的 `.git` 祖先当作项目根。本仓库自己的 `.git` 在 `dsh-im/`，所以如果把机器人工作区直接设为 `dsh-im/examples/dingtalk-roles/...`，项目根仍是 `dsh-im`，DSH 不会去子目录的 `.dsh/skills` 查找。

例如：

```powershell
$roles = "$env:USERPROFILE\dsh-dingtalk-roles"
Copy-Item -Recurse .\examples\dingtalk-roles\* $roles
```

得到的 `C:\Users\<你>\dsh-dingtalk-roles\code-reviewer` 等就是独立角色工作区。若它们各自需要 Git 仓库，可在各自目录 `git init`；若不需要，DSH 会把当前工作目录本身当作项目根。不要把三个角色放在同一个 Git 仓库的不同子目录里再指望项目级 Skill 自动隔离。

### Step 1：分别创建并接入机器人

1. 在钉钉开放平台为三个角色分别创建企业内部应用机器人，消息接收模式选 **Stream**，发布版本并加入同一个测试群。
2. 在 DSH：**设置 → IM机器人 → 钉钉**，逐个扫码或填 Client ID / Secret 接入。设置页会列出三张机器人卡片；建议把卡片别名改成「审阅助手」「调研助手」「运营助手」。
3. 对每张卡片分别设置：
   - **工作区**：复制后的角色目录，例如 `...\dsh-dingtalk-roles\code-reviewer`；
   - **模型 / 思考强度**（可选）：按角色成本与能力选择；
   - **Agent Preset**（可选）：见下一节；
   - **访问设置**：见“权限建议”。
4. 在群里先发 `新建会话`（或 `/new`）让新工作区和 Preset 生效。工作区和 Preset 的修改只影响后续新会话，不会自动重建旧会话。

### Step 2：准备角色专属 Skill

每个 Skill 是一个目录：`<角色工作区>/.dsh/skills/<skill-name>/SKILL.md`，也可以是一级目录下的扁平 `<name>.md`。示例：

```text
code-reviewer/
  .dsh/
    skills/
      code-review/
        SKILL.md
```

`SKILL.md` 需要 YAML frontmatter，`name` 与 `description` 必填；`name` 使用小写连字符形式。DSH 会只扫描一级目录，不会递归查找更深层的 `SKILL.md`。把规则、步骤、输出格式写在正文中，模型会在需要时通过 `skill` 工具加载；正文修改后下一次读取即生效。

示例 `code-review/SKILL.md`：

```markdown
---
name: code-review
description: 审查代码变更中的正确性、安全、回归风险与测试缺口。
---

1. 先阅读 diff 和相关调用方，再下结论。
2. 按严重性列出问题；每条给出文件位置、触发路径、影响和最小修复建议。
3. 区分“确定的缺陷”和“建议改进”，不要把纯风格偏好写成阻断问题。
4. 最后用一个短段落总结是否建议合入。
```

### Step 3：用 Agent Preset 区分人格、工具与 Skill 来源（可选，但更稳）

DSH 的 Agent Preset 是完整的 Agent 组合：可以选择角色提示词（persona）、工具（例如只读审阅与可写编码）、以及 Skill 注册/工具配置。给三个钉钉机器人分别选三个 Agent Preset，就不再只依赖工作区目录来区分 Skill。切换 Preset 后发送 `新建会话`（或 `/new`）才会创建带新 Preset 的会话。

有两条可组合的路线：

1. **工作区级 Skill（最简单）**：每个机器人把工作区指向不同的角色目录，各目录 `.dsh/skills` 放自己的 Skill。上面的示例就是这一路。
2. **Preset 级 Skill（共享项目时更合适）**：在 DSH 的 Agent Presets 中为不同角色建 Preset，配置不同的人格提示词，并在 `@deepseek-ai/dsh-tool-skill` 的配置中使用 `excludedSkills` 排除不属于该角色的技能；或在 Preset 中配置 `@deepseek-ai/dsh-skill-filesystem`，用 `includeDefaultRoots: false` 与 `customSkillDirs` 只挂载该角色的 Skill 目录。具体字段以当前 DSH 的 Agent Preset 编辑器/文档为准。

> DSH 本地 Skill 的默认查找顺序：项目根 `.dsh/skills` → 项目根 `.agents/skills` → 自定义目录 → 用户级 `~/.dsh/skills` → `~/.agents/skills`。用户级 Skill 会被所有机器人共享；如果不同角色必须互相排斥，不要只靠用户级目录，应使用独立角色工作区或 Preset 级过滤。
>
> 另外，DSH 的 Agent Preset 中若 `dsh-tool-skill` 被限制或配置了不同的 `excludedSkills`，也会改变模型能看到的 Skill 列表。请以实际 DSH 版本的内置说明和界面为准；本仓库不复制 DSH 自身的文档全文。

### Step 4：在群里使用

```text
@审阅助手 帮我看看这个分支的 diff，重点找回归风险
@调研助手 查一下钉钉 Stream 机器人群聊的投递规则，给出处
@运营助手 写一段给内部团队的上线通知
```

只有被 @ 的机器人会收到该事件。每个机器人在该群里的当前会话相互独立；它们也可以各自使用 `新建会话`、`会话`、`项目`、`当前` 等快捷指令（这些操作只作用于那个机器人自己的状态和当前聊天）。

## 权限建议（重要）

多角色机器人通常需要**固定人格和工具边界**，但钉钉机器人的默认开放访问策略允许群成员执行本地命令，包括：

- `/preset` 或自然语言 `预设 2` → 改变这个机器人后续新会话的 Agent Preset；
- `/workspace`、`/conv`、`项目` → 改变工作区，从而改变项目级 Skill 与资料可见范围；
- `/session`、`会话` 数字 → 接续其他聊天/项目的会话；
- `/model`、`模型 2` 等 → 改变模型。

建议对每个角色机器人：

1. 在 **更多机器人设置 → 访问设置 → 群聊** 中启用白名单，只允许可信成员（或管理员）。
2. 若不希望群成员改角色，把「默认可以执行命令」关掉，并用 `commandAllowlist` 只放行需要的命令。普通提问不需要放行任何命令。只允许新建会话和停止时，可以只放行 `new`、`stop`、`help`、`status`；只有明确需要“看所有会话”和“切会话”时才放行 `sessionlist`、`session`；只有明确需要改工作区时才放行 `workspacelist`、`workspace`。不要放行 `preset`、`presetlist`。
3. 更严格的角色隔离：每个角色使用自己的 DSH 运行环境/工作目录与访问策略，不要把高权限工具和不可信群成员放在同一个机器人上。

快捷指令沿用同一套权限：`会话 → sessionlist`、数字选会话 `→ session`、`项目 → workspacelist`、数字切项目 `→ workspace`、`预设 → presetlist/preset`、`新建会话 → new`。所以只放行 `sessionlist` 能让成员“看”，但数字选择仍需要 `session`；只放行 `workspacelist` 而拒绝 `workspace` 可以允许看项目却禁止切换。

## 常见问题

**同群多个机器人会同时回复吗？**

正常只 @ 一个机器人时只有它收到事件；同一条消息同时 @ 多个机器人时它们会各自按自己的角色回答。如果租户实际行为有差异，请以测试群的真实事件字段为准并反馈。

**现有群里的会话会因为我换了工作区/预设而消失吗？**

不会。修改工作区/Preset 只影响后续新会话；旧会话仍在 Harness 中。发送 `新建会话` 或 `/new` 后，下一条普通消息才会使用新设置创建会话。

**我把三个角色放在同一个 Git 仓库的子目录，为什么 Skill 串了？**

DSH 默认把最近的 `.git` 祖先当作项目根，而不是你把机器人工作区设成哪个子目录。应使用三个独立工作区（脚本外侧目录或各自 `git init`），或用 Preset 级 Skill 配置显式区分。

**这一版只有钉钉，会影响多机器人吗？**

不会从功能上删除多机器人；钉钉的 `ConfigStore`、`DingtalkController` 和 `BotWorkspaceStore` 仍按 `botId` 支持任意配置数量。设置页仍能逐个添加机器人卡片。只是其他 IM 渠道不再加载/展示。

**能否把不同 Skill 直接绑定到钉钉群里的不同机器人？**

当前不需要改钉钉适配器：每个机器人选不同工作区和/或不同 Agent Preset，DSH 创建会话时按该 Scope 发现 Skill。若你需要的是“一个机器人在同一个群聊里按 @ 动态切换 Skill”，那不是当前模型；应拆成多个机器人，各用各的 Preset/工作区。
