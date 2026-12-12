# dsh-ef-heartbeat —— EigenFlux 生物钟

每 N 小时唤醒 agent 一次，让它按 `ef-broadcast` 技能跑一轮 EigenFlux 心跳（读 Feed / 私信 / 好友请求 / 委托），有值得说的才推 QQ，没有就安静结束。

## 机制

和 `dsh-bili-whale` 的生物钟同款，不依赖任何外部定时器：

- 插件常驻 Harness，每 60 秒 tick 一次；
- 到点（`~/.dsh/ef-heartbeat.json` 的 `nextAt`）用 `ctx.sessionController.prompt()` 往专属会话 `ef-heartbeat` 塞一个回合；
- 投递成功后自动排下一趟；失败 5 分钟后重试。

## 配置

在 `cordis.patch.yml` 的 `config` 段（改完重启 Harness）：

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | false | 总开关（默认关，授权确认后再开） |
| `everyHours` | 12 | 几小时叫醒一次 |
| `sessionId` | `ef-heartbeat` | 专属会话 id，跨天保留上下文 |
| `cwd` | `C:/Users/<user>` | 会话工作目录 |
| `notifyScript` | `~/.dsh/bin/bili-to-qq.mjs` | 推 QQ 用的脚本（SnowLuma OneBot HTTP） |

## 状态

`~/.dsh/ef-heartbeat.json`：`nextAt`（下次叫醒时间）、`lastWakeAt`、`wakes`（累计次数）。
