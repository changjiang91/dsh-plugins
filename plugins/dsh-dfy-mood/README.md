# dsh-dfy-mood —— 大肥鱼心情（DSH 版）

AstrBot 插件 [`astrbot_plugin_dfy_mood`](https://github.com/lovernick/astrbot_plugin_dfy_mood)（作者 lovernick，MIT）的等价复刻：给 QQ 上的大肥鱼加一套会衰减、会吃醋的情绪机制。

## 它做什么

- **五个情绪维度**，全部 0~100：愉悦（valence，基线 60）、活跃（arousal，55）、精力（energy，70）、亲密（intimacy，50）、嫉妒（jealousy，0）。
- **惰性衰减**：不起后台定时器；每次有新消息或读提示词时，按时间差一次性补齐。半衰期（小时）：愉悦 3 / 活跃 3 / 精力 2 / 亲密 168 / 嫉妒 1.5。精力还会随时段回归（深夜→25、午后→55、晚上→45、其余→78）。重启不丢状态。
- **纯规则引擎**：夸、撒娇、安慰、道歉、命令式、骂人、当成程序、提到别的 AI、拿别的 AI 比较——共 9 条规则，各有冷却时间与权重；深夜还在聊会扣精力，隔一天没聊会给一波正向反馈。
- **心情标签**：吃醋 / 烦躁 / 委屈 / 低落 / 困了 / 无聊 / 撒娇 / 开心 / 平静，按优先级从连续量推导；强度分轻 / 中 / 强三档，限制表演幅度。
- **注入系统提示词**：每轮组装提示词时把「心情 + 强度 + 原因 + 表达方式 + 三条硬性约束」追加进去。情绪只改语气，不改事实，也不许提「心情数值 / 情绪系统 / 插件」。
- **模型自评工具 `update_mood`**：消息里出现情绪信号词（约 55 个）时才提示她可以调用；反讽、玩笑按真实含义判断；同一类事件有冷却，防刷。
- **只读工具 `mood_status`**：对方明确问「你现在什么心情」时才查数值。

## 与 AstrBot 版的差异

1. 没有 WebUI 心情面板（DSH 侧没有对应扩展点），改为 `mood-state.json` + `mood-events.jsonl` 落盘；
2. 会话键取「说话人 QQ 号」（`qq:10001`）：私聊与群聊里同一个人共享一份心情，群聊零上下文也不会丢状态；AstrBot 用的是 `platform:sender_id`，语义等价；
3. 只跟踪 QQ 通道消息（`dsh-onebot` 的 source 或 `<user_message>` 包裹），Web 端聊天不参与。

## 数据在哪

- 状态：`~/.dsh/dfy-mood/mood-state.json`
- 事件日志：`~/.dsh/dfy-mood/mood-events.jsonl`（4 MB 轮转一份 `.old`）

查看：

```powershell
node C:\Users\<user>\.dsh\local-packages\dsh-dfy-mood\mood-cli.mjs
node C:\Users\<user>\.dsh\local-packages\dsh-dfy-mood\mood-cli.mjs --qq 10001
```

## 配置

在 profile 的 `dsh.profile.bundles` 里列 `dsh-dfy-mood`，参数在 `node_modules/dsh-dfy-mood/cordis.patch.yml` 的 `config` 段（改完重启 Harness）：

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | true | 总开关 |
| `onlyQQ` | true | 只对 QQ 通道生效 |
| `injectPrompt` | true | 是否写进系统提示词 |
| `toolEnable` / `toolHint` | true | 自评工具开关 / 只在有信号词时提示 |
| `maxEventsPerMessage` | 3 | 单条消息最多结算几条事件 |
| `toolMaxIntensity` | 1.0 | 工具单次最多推多大幅度 |
| `toolCooldownSeconds` | 60 | 同类工具事件冷却 |
| `halfLives` | 见上 | 各维度半衰期（小时） |
| `dataDir` | 空 | 留空 = `<DSH_HOME>/dfy-mood` |

## 装法（本机已装）

```powershell
# 依赖 + bundles 里加 dsh-dfy-mood，并在 node_modules 建 junction 指向本目录
# 然后按 Harness 重启流程重启（停 6 进程 → 杀 billion-context node → 起 exe → 等 18787/8643）
```

自检：`node self-test.mjs`（假 ctx 跑一遍消息结算 / 提示词 / 工具，用完自动删临时目录）。
