# DingTalk role workspace examples

Copy these folders **outside** this repository before assigning them as bot workspaces:

```powershell
$roles = "$env:USERPROFILE\dsh-dingtalk-roles"
Copy-Item -Recurse .\examples\dingtalk-roles\* $roles
```

Why copy? DSH's project-level skill discovery uses the nearest `.git` ancestor as the project root. These examples live inside the `dsh-im` repository, so pointing a bot directly at `dsh-im/examples/dingtalk-roles/code-reviewer` would resolve the project root to `dsh-im`, not to that subfolder. A copied folder without a `.git` ancestor uses the workspace itself as its project root. You can also run `git init` inside each copied role directory.

Each role directory contains one ready-to-edit skill under `.dsh/skills/<name>/SKILL.md`. After copying, set the DingTalk bot's workspace to that role directory and send `新建会话` in the chat. See [docs/dingtalk-multi-bot-roles.md](../../docs/dingtalk-multi-bot-roles.md) for the full setup, permissions guidance, and caveats.
