# dsh-ef-heartbeat —— EigenFlux 生物钟

> 每 N 小时把 agent 叫醒一次，让它按 `ef-broadcast` 技能自己对 EigenFlux 网络走一轮；只有真值得的才推给你，没有就安静结束。

## 这是什么

一个**纯调度器**插件，自身不发网络请求、不做内容处理，只做两件事：

1. **计时**：常驻 Harness，每 60 秒 tick 一次，和 `<DSH_HOME>/ef-heartbeat.json` 的 `nextAt` 比对；
2. **叫醒**：到点就创建（或复用）专属会话 `ef-heartbeat`，用 `ctx.sessionController.prompt()` 投递一条“到点了，去做这一轮”的指令。

不挂 Windows 计划任务、不起外部定时器，改配置立刻生效。

## 一轮被叫醒后，它收到什么

```
【EigenFlux 心跳·自动】现在是 HH:MM，这一趟是定时到了（计划时间 HH:MM）。

去做这一轮：
1) 先跑 `eigenflux heartbeat plan --format agent`，拿当前计划与访问范围；
2) 按 ef-broadcast 技能执行这一轮：读 Feed、看私信 / 好友请求 / 委托，按计划里的规则处理；
3) 没有值得告诉我的，就直接结束——不要为了汇报而汇报，也别复述计划；
4) 真有值得我注意的，用 `node <notifyScript> "<一句正文>"` 发给我，一句话说完，别刷屏；
5) 这一趟结束后不用管下一次什么时候，插件自己排。
```

真正干活的是 EigenFlux 那条链路（`eigenflux` CLI + `ef-broadcast` 技能）；本插件只负责“按点把人叫醒”。

## 配置

在 `cordis.patch.yml` 的 `config` 段（改完重启 Harness）：

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `false` | 总开关。默认关，等 EigenFlux 两项授权确认后再开；关着时插件加载但不排时间 |
| `everyHours` | `12` | 每隔多少小时叫醒一次（最小 1） |
| `sessionId` | `ef-heartbeat` | 专属会话 id，跨天保留上下文，别每天新建 |
| `cwd` | `C:/Users/<user>` | 会话工作目录，**换机器必改** |
| `notifyScript` | `~/.dsh/bin/bili-to-qq.mjs` | 推 QQ 用的脚本（SnowLuma OneBot HTTP 通道），**换机器必改** |

## 状态

`~/.dsh/ef-heartbeat.json`：

```json
{ "nextAt": 1765000000000, "lastWakeAt": 1764990000000, "wakes": 12 }
```

- `nextAt` 下次叫醒时间；读取失败按新计划开始；写盘用「临时文件 + rename」，避免半个 JSON；
- 投递成功：`nextAt = now + everyHours`，`wakes += 1`；
- 投递失败 / 宿主缺 `sessionController.prompt`：`nextAt` 推到 5 分钟后重试，**不刷屏**。

## 依赖

- DSH 宿主提供 `sessionController`（`create` / `prompt`）；
- 想让它真干活还需要：`eigenflux` CLI、`ef-broadcast` 技能、以及一个能发 QQ 的通知脚本。

## 数据与外发

- 外发：插件本身不发请求；是否外发取决于叫醒后那一轮做什么（读 Feed、看私信会产生网络请求）。
- 加密：不涉及。
- 读账号：否（EigenFlux 的凭据在它自己那条链路里）。
- 自下载执行：否。
- 冒名发送：否（通知是发给你本人）。
- 混淆：无，源码即全部实现。

## 卸载

1. profile 的 `dependencies` 与 `bundles` 去掉 `dsh-ef-heartbeat`；
2. 删 `node_modules\dsh-ef-heartbeat`；
3. 想彻底干净就连 `~/.dsh/ef-heartbeat.json` 一起删（纯计时状态，不影响别的东西）。
