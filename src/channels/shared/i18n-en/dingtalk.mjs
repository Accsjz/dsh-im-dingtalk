// English translations (dingtalk area). Keys are exact Chinese literals passed to t().
export default {
  // Bot chat replies and card text (dingtalk-bridge.mjs, dingtalk-card-stream.mjs,
  // dingtalk-api.mjs)
  '已连接 DeepSeek Harness，正在思考…': 'Connected to DeepSeek Harness, thinking…',

  '钉钉机器人已连接 DeepSeek Harness。': 'The DingTalk bot is connected to DeepSeek Harness.',
  '/m 或 /menu  打开下拉操作菜单': '/m or /menu  Open the dropdown action menu',
  '钉钉快捷指令（直接发送，无需加 /）': 'DingTalk shortcuts (send directly, no / needed)',
  '会话、项目｜查看全部会话或项目；回复数字切换（5 分钟内有效）':
    '会话 (sessions), 项目 (projects) | List all sessions or projects; reply with a number to switch (valid for 5 minutes)',
  '新建会话 [标题]｜当前｜上一个会话｜下一个会话｜重命名会话 新标题':
    '新建会话 [title] (new session) | 当前 (current) | 上一个会话 / 下一个会话 (previous / next session) | 重命名会话 NEW_TITLE (rename session)',
  '历史 [条数]｜模型 [序号]｜预设 [序号]｜推理等级 [序号]':
    '历史 [count] (history) | 模型 [number] (model) | 预设 [number] (preset) | 推理等级 [number] (reasoning effort)',
  '状态｜帮助｜停止任务｜压缩上下文｜清空上下文｜重置会话':
    '状态 (status) | 帮助 (help) | 停止任务 (stop) | 压缩上下文 (compact) | 清空上下文 (clear context) | 重置会话 (reset session)',
  '列表选择时回复「取消」退出；回答提问、审批或批量输入时，数字优先用于当前交互。':
    'Reply 取消 to dismiss a numbered list. Numbers answer a pending question or approval, and belong to batch input while it is collecting.',
  '以下为完整的 / 命令：': 'Complete slash commands:',
  '全部会话（{count} 个，来自 {projects} 个项目）：': 'All sessions ({count} in {projects} projects):',
  '回复列表中的数字即可切换；{minutes} 分钟内有效，回复「取消」退出。':
    'Reply with a number from the list to switch; valid for {minutes} minutes. Reply 取消 to dismiss.',
  '另有 {count} 个项目暂时无法读取，未包含在列表中。':
    '{count} more projects could not be read and are not included.',
  '有 {count} 条无效会话记录，已跳过。': 'Skipped {count} invalid session records.',
  '已隐藏 {count} 个归档会话。': '{count} archived sessions are hidden.',
  '项目：{project}': 'Project: {project}',
  '（该项目暂无可切换的会话）': '(No sessions available in this project)',
  '（当前会话）': '(current session)',
  '全部项目中暂无可切换的会话。': 'There are no sessions available to switch to in any project.',
  '暂时无法获取项目列表，请稍后重试。': 'Could not load the project list right now. Try again later.',
  '当前项目：{project}': 'Current project: {project}',
  '全部项目（{count}）：': 'All projects ({count}):',
  '回复数字切换当前聊天的项目；{minutes} 分钟内有效，回复「取消」退出。':
    'Reply with a number to switch this chat\'s project; valid for {minutes} minutes. Reply 取消 to dismiss.',
  '这里只切换当前聊天使用的项目，不影响其他聊天。':
    'Only this chat changes project; other chats are unaffected.',
  '当前会话：尚未绑定（发送「新建会话」或直接提问）':
    'Current session: none (send 新建会话 or just ask a question)',
  '当前会话：{id}': 'Current session: {id}',
  '暂时无法读取当前项目。': 'The current project is temporarily unavailable.',
  '发送「会话」或「项目」查看列表，再回复数字切换。':
    'Send 会话 or 项目 to view a list, then reply with a number to switch.',
  '选择列表已失效，请重新发送「会话」或「项目」。':
    'This numbered list is no longer active. Send 会话 or 项目 to see a fresh list.',
  '列表选择已过期，请重新发送「会话」或「项目」。':
    'The numbered list has expired. Send 会话 or 项目 to see a fresh list.',
  '列表中没有编号 {number}。请选择 1–{count}，或回复「取消」退出。':
    'There is no number {number} in the list. Choose 1–{count}, or reply 取消 to dismiss.',
  '列表中没有这个编号。请回复列表中的数字，或回复「取消」退出。':
    'There is no such number in the list. Reply with a number from the list, or reply 取消 to dismiss.',
  '已取消本次选择。': 'Selection cancelled.',
  '请在「重命名会话」后加上新标题，例如：重命名会话 修复登录。':
    'Add the new title after 重命名会话, for example: 重命名会话 Fix login.',
  '当前机器人已启用会话目录隔离，不能手动切换项目。':
    'Session-directory isolation is enabled for this bot, so its project cannot be changed manually.',
  '这个项目已不可用，请重新发送「项目」查看列表。':
    'This project is no longer available. Send 项目 to see the current list.',
  '机器人正在移除或已重新接入，无法切换项目。':
    'The bot is being removed or was reconnected, so the project could not be switched.',
  '项目或会话状态已发生变化，请重新发送「项目」后再试。':
    'The project or session state changed. Send 项目 again and retry.',
  '当前机器人暂不支持按聊天切换项目。': 'This bot cannot switch projects per chat.',
  '暂时无法切换项目，请稍后重试。': 'Could not switch the project right now. Try again later.',
  '已切换当前聊天的项目为：{project}': 'This chat now uses the project: {project}',
  '原会话仍保留在「会话」列表中，可以输入数字切回。':
    'The previous session is still listed under 会话; reply with its number to switch back.',
  '接下来发送的消息会在新项目中处理。': 'Your next messages will use the new project.',
  '会话或工作区已变化，请重新发送 /m。': 'The session or workspace changed. Send /m again.',
  '会话或工作区已变化，菜单已刷新，请重新选择。': 'The session or workspace changed. The menu was refreshed; please select again.',
  '当前任务尚未结束，请先停止任务或等待完成后再操作。': 'A task is still running. Stop it or wait until it finishes before making changes.',
  '操作未完成，请重新发送 /m 后重试。': 'The action did not complete. Send /m again and retry.',




  '钉钉未能换取图片下载地址，请重新发送；若持续失败，请检查机器人的“企业内机器人发送消息权限”。': 'DingTalk could not provide the image download address. Please resend; if it keeps failing, check the bot\'s "Send messages as an internal robot" permission.',
  '钉钉没有返回图片下载地址，请重新发送。': 'DingTalk did not return an image download address. Please resend.',
  '钉钉未提供引用附件的下载信息，无法读取原附件。请直接重新发送附件后再提问。': 'DingTalk did not provide download information for the quoted attachment, so it cannot be read. Please resend the attachment directly with your question.',
  '钉钉返回的图片临时地址无法读取，请重新发送。': 'The temporary image address returned by DingTalk could not be read. Please resend.',
  '结果文件「{name}」发送结果未能确认，请先检查聊天内是否已收到，不要立即重试。': 'Delivery of the result file "{name}" could not be confirmed. Please check whether it already arrived in the chat before retrying.',
  '结果文件「{name}」已生成，但钉钉应用或机器人缺少文件消息权限。请开通应用 qyapi_base 权限，并确认机器人具备文件消息发送能力。': 'Result file "{name}" was generated, but the DingTalk app or bot lacks file message permission. Enable the app\'s qyapi_base permission and make sure the bot can send file messages.',
  '结果文件「{name}」超过当前钉钉机器人可发送的文件大小，未发送。': 'Result file "{name}" exceeds the file size limit of the current DingTalk bot and was not sent.',
  '结果文件「{name}」暂时被钉钉限流，未能发送，请稍后重试。': 'Result file "{name}" was rate-limited by DingTalk and could not be sent. Please try again later.',
  '结果文件「{name}」已生成，但钉钉拒绝了该文件消息，请检查文件类型和机器人文件消息配置。': 'Result file "{name}" was generated, but DingTalk rejected the file message. Check the file type and the bot\'s file message configuration.',

  '结果文件「{name}」已生成，但暂时未能通过钉钉发送，请稍后重试。': 'Result file "{name}" was generated but could not be sent via DingTalk right now. Please try again later.',
  '结果文件已生成。': 'The result file has been generated.',
  '钉钉机器人与 DeepSeek Harness 连接正常。': 'The DingTalk bot is connected to DeepSeek Harness normally.',



  // Host-side status and error text (dingtalk-bridge.mjs, dingtalk-runtime.mjs,
  // dingtalk-controller.mjs, config-store.mjs, state-store.mjs)
  '钉钉命令处理失败。': 'Failed to process the DingTalk command.',
  '钉钉消息没有安全的回复地址。': 'The DingTalk message has no safe reply address.',
  '钉钉审批处理失败。': 'Failed to process the DingTalk approval.',
  '钉钉消息处理失败。': 'Failed to process the DingTalk message.',
  '钉钉消息格式无效。': 'Invalid DingTalk message format.',
  '钉钉交互问题发送失败。': 'Failed to send the DingTalk interaction question.',
  '钉钉用户': 'DingTalk user',
  '钉钉机器人': 'DingTalk bot',
  '身份已隐藏': 'Identity hidden',
  '钉钉机器人凭据缺失，请移除后重新扫码。': 'The DingTalk bot credentials are missing. Remove the bot and scan the QR code again.',
  '钉钉连接未就绪，请稍后重试。': 'The DingTalk connection is not ready. Please try again later.',
  '钉钉连接仍未就绪，请稍后重试。': 'The DingTalk connection is still not ready. Please try again later.',
  '钉钉 Stream 连接失败：检测到代理依赖 agent-base 6.0.0。': 'The DingTalk Stream connection failed because proxy dependency agent-base 6.0.0 was detected.',
  '请将 DSH profile 中的 agent-base@6 固定为 6.0.2 后重新安装依赖，或升级 pnpm 后重新解析 lockfile。': 'Pin agent-base@6 to 6.0.2 in the DSH profile and reinstall dependencies, or upgrade pnpm and re-resolve the lockfile.',
  '插件无法连接本机 Harness。': 'The plugin could not connect to the local Harness.',
  '请确认 dsh web 正常运行，并查看 dsh web 日志中相同参考号对应的诊断信息。': 'Make sure dsh web is running, then find the matching reference in the dsh web log.',
  '钉钉 Stream SDK 加载失败。': 'The DingTalk Stream SDK could not be loaded.',
  '请重新安装当前 DSH profile 的插件依赖，并查看 dsh web 日志中相同参考号对应的诊断信息。': 'Reinstall plugin dependencies in the current DSH profile, then find the matching reference in the dsh web log.',
  '钉钉拒绝了当前应用凭据。': 'DingTalk rejected the current app credentials.',
  '请核对 Client ID、Client Secret 和机器人权限后重试。': 'Verify the app credentials and bot permissions, then try again.',
  '连接钉钉 Stream 超时。': 'The DingTalk Stream connection timed out.',
  '请检查网络、代理和防火墙后重试；详细原因可在 dsh web 日志中按参考号查找。': 'Check the network, proxy, and firewall, then try again. Find details in the dsh web log using the reference.',
  '无法解析钉钉服务地址。': 'The DingTalk service address could not be resolved.',
  '请检查 DNS、网络和代理设置；详细原因可在 dsh web 日志中按参考号查找。': 'Check DNS, network, and proxy settings. Find details in the dsh web log using the reference.',
  '钉钉 Stream 的 TLS 连接校验失败。': 'TLS validation failed for the DingTalk Stream connection.',
  '请检查系统证书、代理证书或 HTTPS 中间代理；详细原因可在 dsh web 日志中按参考号查找。': 'Check system certificates, proxy certificates, or the HTTPS interception proxy. Find details in the dsh web log using the reference.',
  '钉钉 Stream 无法通过当前代理建立连接。': 'DingTalk Stream could not connect through the current proxy.',
  '请检查 HTTP_PROXY、HTTPS_PROXY、NO_PROXY 和代理连通性；详细原因可在 dsh web 日志中按参考号查找。': 'Check HTTP_PROXY, HTTPS_PROXY, NO_PROXY, and proxy connectivity. Find details in the dsh web log using the reference.',
  '钉钉 Stream 消息连接建立失败。': 'The DingTalk Stream message connection could not be established.',
  '请检查网络和机器人配置；详细原因可在 dsh web 日志中按参考号查找。': 'Check the network and bot configuration. Find details in the dsh web log using the reference.',
  '钉钉 Stream 消息监听初始化失败。': 'DingTalk Stream message-listener initialization failed.',
  '请确认 dsh-im 与 dingtalk-stream 版本兼容，并按参考号查看 dsh web 日志。': 'Make sure dsh-im and dingtalk-stream are compatible, then inspect the dsh web log using the reference.',
  '钉钉机器人运行环境初始化失败。': 'The DingTalk bot runtime could not be initialized.',
  '请检查 DSH 数据目录、工作区和插件依赖，并按参考号查看 dsh web 日志。': 'Check the DSH data directory, workspace, and plugin dependencies, then inspect the dsh web log using the reference.',
  '请在 dsh web 日志中查找相同参考号，以获取已脱敏的具体错误。': 'Find the matching reference in the dsh web log for the redacted error details.',
  '扫码接入已取消。': 'QR code setup has been cancelled.',
  '无法生成钉钉二维码，请稍后重试。': 'Could not generate the DingTalk QR code. Please try again later.',
  '二维码已过期，请重新生成。': 'The QR code has expired. Generate a new one.',
  '钉钉已接入，但消息连接暂未就绪，请稍后重试。': 'DingTalk is connected, but the message connection is not ready yet. Please try again later.',
  '钉钉未完成机器人授权，请重新扫码。': 'DingTalk did not complete the bot authorization. Please scan the QR code again.',
  '钉钉授权状态暂时不可用，正在重试。': 'The DingTalk authorization status is temporarily unavailable. Retrying.',
  '钉钉已授权，但无法安全保存接入配置。': 'DingTalk authorization succeeded, but the configuration could not be saved safely.',
  '钉钉授权查询暂时失败，正在重试。': 'The DingTalk authorization query failed temporarily. Retrying.',
  '钉钉机器人（{clientId}）': 'DingTalk bot ({clientId})',
  '钉钉 Stream 消息连接运行正常': 'The DingTalk Stream message connection is running normally',
  '钉钉消息连接当前离线': 'The DingTalk message connection is currently offline',
};
