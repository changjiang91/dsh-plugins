# CJ 的 DSH 插件源（自建）

本仓库集中发布自研的 DeepSeek Harness（DSH）插件，供 DSH 插件市场/包管理器按 Git 源安装与更新。

| 项 | 值 |
| --- | --- |
| 仓库 | https://github.com/changjiang91/dsh-plugins |
| 索引文件 | `index.json`（format 1，9 条） |
| 索引地址 | `https://cdn.jsdelivr.net/gh/changjiang91/dsh-plugins@main/index.json` |
| 布局 | 每个插件一个目录：`plugins/<包名>/` |
| 大文件 | **不含**模型权重（`*.safetensors`）、本地数据库（`*.db`）与个人数据 |

## 怎么装

三种方式，效果一样，装出来的都是 `plugins/<包名>/` 这一份代码：

1. **Git 源（推荐，等价于“从市场装”）**
   ```json
   "dependencies": {
     "dsh-archeon-mem": "github:changjiang91/dsh-plugins#path:/plugins/dsh-archeon-mem"
   }
   ```
   想锁版本就在 `#` 后加 commit：`github:changjiang91/dsh-plugins#<40位commit>&path:/plugins/dsh-archeon-mem`。
   装完后 DSH 插件市场会把来源识别为 `git`，并给出仓库链接（它读的是依赖说明里的 `github:owner/repo`）。

2. **本地 link / file**（自己改代码时用）
   ```
   "dsh-mind-graph": "file:C:/Users/<你>/.dsh/profiles/desktop/node_modules/dsh-mind-graph"
   ```

3. **索引源**：仅当你的 DSH 使用官方「插件市场 → 发现 → 索引源」那一套界面时可用，填入上面的索引地址即可。

> 装上之后，插件的**数据**仍写在 `~/.dsh`（或各插件 README 里写的目录），不在本仓库。所以重装/换源不会丢记忆。这一点对 `dsh-archeon-mem`、`dsh-mind-graph`、`dsh-persona-memory`、`dsh-dfy-mood` 四个记忆/情绪类插件尤其重要。

## 一览表

| 包名 | 干什么 | 需要外部程序 | 联网 | 数据写在哪 |
| --- | --- | --- | --- | --- |
| `dsh-archeon-mem` | 冷热分区记忆注入（手边细节 + 线索召回） | Python + `archeon.py` | 否 | 外部 `archeon.py` 自己的库；日志 `…/tmp/archeon.log` |
| `dsh-mind-graph` | 识海（旧事图谱）注入 | Python + `memory.py` | 否 | `mind_graph.json`（由 `memory.py` 维护） |
| `dsh-persona-memory` | 人格蒸馏 + 日记（两个子插件） | DSH 本体（headless 调模型） | 否（只读本地日志） | `<家>/persona-distill`、`<家>/persona-journal`、`<家>/persona/journal` |
| `dsh-dfy-mood` | 五维情绪 + 惰性衰减 + 提示词注入 | 否 | 否 | `<DSH_HOME>/dfy-mood` |
| `dsh-bili-saver` | 省 token 的“替你刷 B 站”（搜 + 读视频骨架） | 否（零 Python） | 是（B 站公开接口） | 仅配置内存态 |
| `dsh-bili-whale` | 自己刷 B 站、写两本日记、值得的 @ 你 | 否 | 是（B 站 + QQ 通道） | 共享 `bili-whale.config.json` + 日记目录 |
| `dsh-memewiki` | 梗百科：6792 条词库查梗、注入上下文 | 否 | 可选（下载社区词库/提交反馈时） | 包内 `data/` 词库 |
| `dsh-draw-meme` | 画表情包（SDXL 本地推理 + 加字入库） | Python + 模型权重 | 否 | 插件内 `models/`、出图目录 |
| `dsh-ef-heartbeat` | 生物钟：每 N 小时把她叫醒做一轮心跳 | EigenFlux CLI + 通知脚本 | 是（按叫醒任务决定） | `<DSH_HOME>/ef-heartbeat.json` |

---

## 1. `dsh-archeon-mem` —— 冷热分区记忆

**用途**：让机器人“记得住人”又不烧 token。每轮往系统提示里塞两块：

- `archeon:hot`：底色 / 连续性 / 近期细节，常驻，默认 3000 字，排序 300；
- `archeon:recall`：只有当你的话里出现线索（“还记得”“上次”“那个地点”“那个人名”等）才去检索，默认 1500 字，排序 301，同一句话 20 秒内走缓存。

**触发方式**：纯自动，没有工具、没有命令，也不写会话历史。任何一步失败（脚本不存在、Python 报错、超时）都静默返回空串，不会污染对话。

**工作方式**：以子进程调用 `python archeon.py hot` / `python archeon.py recall "<用户这句话前 600 字>"`，把 stdout 当作注入文本。

**配置项**（全部可在 profile 的 `cordis.patch.yml` 或宿主配置里覆盖）：

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 总开关 |
| `python` | 本机运行时 python 绝对路径 | 换机器必改 |
| `script` | `archeon.py` 绝对路径 | 换机器必改 |
| `hotChars` | `3000` | hot 段截断字数 |
| `recallChars` | `1500` | recall 段截断字数 |
| `timeoutMs` | `5000` | 单次子进程超时 |
| `orderHot` / `orderRecall` | `300` / `301` | 提示词段落排序 |
| `cacheMs` | `20000` | 同一 query 的召回缓存时长 |

**依赖**：本地 Python 与 `archeon.py`（提供 `hot`、`recall` 两个子命令），以及它自己的记忆库。
**日志**：`C:/dsd\dsh-data\tmp\archeon.log`（只记失败与召回长度，不含正文）。
**隐私**：全程本地读写，不联网、不外发。

## 2. `dsh-mind-graph` —— 识海（旧事召回）

**用途**：把 `mind_graph.json` 里记过的旧事，按当前话题挑几条注进上下文，标题固定为
`【识海 · 想起的旧事（仅供提醒，别当成刚发生的事实）】`，避免模型把回忆当成刚发生的事。

**两种模式**：

- `injectAll: true`（默认）：不看话题，把整张图按等级/权重排好整段注入（默认 8000 字，1 分钟缓存）——适合图谱还小的时候；
- `injectAll: false`：按用户消息做关键词召回（`memory.py render "<前 400 字>"`），多一层 20 秒缓存。

**触发方式**：自动注入，无工具。失败静默。

**配置项**：`enabled`、`python`、`script`（`memory.py`）、`injectAll`、`maxChars`、`timeoutMs`、`order`、`cacheMs`、`dumpCacheMs`。
**依赖**：Python + `memory.py`（提供 `render` / `dump`，另含 `remember`、`recall` 供人工维护）。
**日志**：`C:/dsd\dsh-data\tmp\mind-graph.log`。
**隐私**：本地读写，不联网。

## 3. `dsh-persona-memory` —— 人格蒸馏 + 日记

一个包挂两个子插件：

- `persona-distill`（默认 **关**，`runAt 04:10`）：每天攒原料，按周期把原料蒸馏成“人格”文本；
- `persona-journal`（默认 **开**，`runAt 23:50`）：每天挑她主观在意的那几件事写进日记，最多 5 行。

**素材渠道**（`sources`，留空则只读 `snowlumaLogDir`）：

1. `snowluma-log` —— QQ 聊天日志目录（可配 `bridgeConfigPath` 只取白名单会话，`limit` 默认 40 条）；
2. `external` —— 复用 distill 的适配器，如 `bili-journal`（B 站手账）；
3. `inbox` —— 干活时手写的手记目录，`markerOnly` 时只取 `<!-- diary -->…<!-- /diary -->` 之间的内容（默认关）。

**它会调模型**：日记/蒸馏通过 headless 方式调用 DSH（`dshExe` / `dshBin`，留空走环境变量 `DSH_EXE` / `DSH_BIN`），**会产生 token 消耗**，不是纯本地统计。

**数据位置**：用户配置 `<家>/persona-distill/config.json`、`<家>/persona-journal/config.json`（设置页可改）；日记默认 `<家>/persona/journal`，可 `journalDir` 指定，目录不可写时退到 `fallbackJournalDir`。
**隐私**：只读本地日志，不联网；但会把日志片段作为提示词发给模型，介意的话用 `bridgeConfigPath` 白名单收窄。
**其他**：自带 `journal-cli.mjs`（`npm run journal`）手工补写/查看日记；设置页在 DSH「插件」里。

## 4. `dsh-dfy-mood` —— 大肥鱼心情

**用途**：五个情绪维度 `valence`（愉快度）、`arousal`（激动度）、`energy`（精力）、`intimacy`（亲密）、`jealousy`（嫉妒），带惰性衰减和规则引擎，结果按需注入系统提示。

**两个工具**：

- `update_mood`：模型自评一条情绪事件（类型：夸你/嫌弃你/打情骂俏/安慰你/道歉哄你/拿别的 AI 比较/提到别的 AI/无明显情绪；强度 0–1；指向 `bot`/`user`/`other_ai`）；
- `mood_status`：查某个 QQ 号当前完整数值（只在该用户明确问“你现在什么心情”时才该用）。

**配置项**：`enabled`、`onlyQQ`（默认 `true`，只对 QQ 通道生效，Web 聊天不动心情）、`injectPrompt`、`toolEnable`、`toolHint`、`maxEventsPerMessage`（3）、`toolMaxIntensity`（1.0）、`toolCooldownSeconds`（60）、`halfLives`（默认 valence 3h / arousal 3h / energy 2h / intimacy 168h / jealousy 1.5h）、`dataDir`（留空 = `<DSH_HOME>/dfy-mood`）。
**依赖**：需要 QQ 通道插件（`dsh-onebot-qq`）才真正“有人可撩”；纯 Web 场景等于闲置。
**隐私**：纯本地状态文件，不联网。

## 5. `dsh-bili-saver` —— 省钱版“替你刷 B 站”

**用途**：两步式读视频，先搜、再按需读，字幕只给骨架（开头 / 中段抽样 / 结尾），把 token 花在刀刃上。零 Python 依赖。

**四个工具**：`bili_saver_search`（关键词/BV、条数、排序 `pubdate|click|totalrank|dm`、最近 N 天）、`bili_saver_read`（`brief` 骨架 / `full` 全文，`maxChars` 上限）、`bili_saver_config`（读改 `days` / `num` / `briefChars` 等）、`bili_saver_status`（看运行状态）。
**联网**：访问 B 站公开 Web 接口（匿名，不需要你登录态）。
**数据**：只有内存里的配置，不落大文件。
**隐私**：请求里只有搜索词与 BV 号，不外发你的账号信息。

## 6. `dsh-bili-whale` —— 养一条有日子的鱼

**用途**：让 agent 自己按计划刷 B 站、看懂视频、写两本日记（一本给她的、一本给你的），只在真值得时才 @ 你。设置页有完整「养鱼」配置（27 项）+ 依赖体检 + cookie 写入，配置与工具链共用同一份 `bili-whale.config.json`。

**组成**：`lib/scheduler.js`（排期与轮次）、`lib/auth.js` + `lib/credentials.js`（扫码登录与凭据）、`lib/session-delivery.js`（投递回合）、`lib/client.js`（设置页 UI）、`lib/mention-summary.js`（@ 你时的摘要）。
**联网**：B 站（需要扫码登录拿 cookie，cookie 存本地）；推送/通知走本机 QQ 通道脚本。
**数据**：`bili-whale.config.json`、cookie、日记目录（均在本地）。
**注意**：需要 Node ≥ 22 与 DSH ≥ 0.1.7-rc.1；`name:` 必须与安装后的包名一致，否则表现为“装上了但设置页 404”。

## 7. `dsh-memewiki` —— 梗百科

**用途**：内置 6792 条梗/黑话词库，模型遇到网络梗先查再答，不许硬猜；查到的释义按需注入上下文（`memewiki:prefetch` 事件）。

**两个工具**：

- `search_meme_wiki(query)`：本地毫秒级查词；
- `feedback_meme_wiki(title, addition, reason, section?)`：把纠正/补充提交到梗维基（cnmeme.wiki，站内 AI + 真人审核）。

**联网**：只有“下载社区最新词库”和“提交反馈”两个动作会联网（cnmeme.wiki）；日常查词纯本地。
**数据**：包内 `data/` 词库（默认不带 `*.db` 时由脚本拉取/初始化）。
**隐私**：提交反馈会带上你写的那段文本与梗名，不会带聊天记录。

## 8. `dsh-draw-meme` —— 表情包绘制

**用途**：一句话出图：按情绪选底图 → 本地 SDXL 推理 → 自动压暗加中文字 → 进表情库。

**工具**：`draw_meme(情绪, 台词, 数量, 角色, 尺寸)`——情绪用中文（内置列表）或英文动作描述；台词不填就只出底图；数量默认 1、最大 5；尺寸 512/768/832/1024，默认 832。
**依赖（重）**：

- Python 环境（自动探测 `C:/Python310|311|312/python.exe`，也可在设置页指定）；
- 模型权重 `models/dafeiyu_v24.safetensors`（约 **435 MB**，**不在本仓库**，需要自备放回 `models/`）；
- 字体 `C:/Windows/Fonts/msyhbd.ttc`、`simhei.ttf`、`STKAITI.TTF`、`STXINGKA.TTF`；角色库默认读 `D:/dsh插件/插件/draw-meme/角色库`（可在设置页改）。

**数据**：模型与角色库在插件目录，出图落在本地表情库目录。
**隐私**：纯本地推理，不联网。

## 9. `dsh-ef-heartbeat` —— 生物钟

**用途**：每 `everyHours` 小时把 agent 叫醒一次，让它在 EigenFlux 网络里走一轮（读 Feed、看私信/好友请求/委托），只有值得注意的才用 `notifyScript` 发一条消息给你。

**机制**：插件常驻，每分钟 tick 一次比对 `ef-heartbeat.json` 的 `nextAt`；到点就建/复用专属会话（默认 `ef-heartbeat`，`cwd` 默认 `C:/Users/<你>`），投递一条“到点了”的指令；投递成功把 `nextAt` 推后，失败 5 分钟后重试（不刷屏）。

**配置项**：`enabled`（默认 **false**，要手动开）、`everyHours`（12）、`sessionId`、`cwd`、`notifyScript`（默认指向本机 QQ 推送脚本，换机器必改）。
**数据**：`<DSH_HOME>/ef-heartbeat.json`（`nextAt` / `lastWakeAt` / `wakes`）。
**联网**：取决于叫醒后它执行的 EigenFlux 命令；插件本身不直接发请求。
**隐私**：只往自己的会话里投指令，不读别人的消息。

---

## 换机器 / 复用前必须改的默认值

这几个插件的默认值写死了本机的路径，别人（或你换盘后）直接用会静默失效：

| 插件 | 写死的默认值 |
| --- | --- |
| `dsh-archeon-mem` | `python` 运行时路径、`script` → `archeon.py`、日志 `C:/dsd\dsh-data\tmp\archeon.log` |
| `dsh-mind-graph` | `python` 运行时路径、`script` → `memory.py`、日志 `C:/dsd\dsh-data\tmp\mind-graph.log` |
| `dsh-ef-heartbeat` | `cwd` = `C:/Users/<user>`、`notifyScript` = `C:/Users/<user>/.dsh/bin/bili-to-qq.mjs` |
| `dsh-draw-meme` | Python 探测路径、字体路径、角色库 `D:/dsh插件/…/角色库` |
| `dsh-persona-memory` | 示例里的 `E:/SnowLuma/logs`、`E:/ai/qq-bridge/config.json`（仅示例，留空即不读） |

记忆/情绪类插件的状态目录都在 `~/.dsh` 下，换目录前先备份，别让它们重新初始化。

## 数据与外发口径（六个问题一次说清）

| 插件 | 外发数据 | 是否加密 | 读账号 | 自下载执行 | 冒名发送 | 混淆 |
| --- | --- | --- | --- | --- | --- | --- |
| archeon-mem | 无 | — | 否 | 否（只调本地 Python 脚本） | 否 | 无 |
| mind-graph | 无 | — | 否 | 否 | 否 | 无 |
| persona-memory | 素材片段进提示词（给模型，不出公网） | 由 DSH 通道决定 | 否 | 否 | 否 | 无 |
| dfy-mood | 无 | — | 否 | 否 | 否 | 无 |
| bili-saver | 搜索词、BV 号 → B 站 | HTTPS | 否（匿名） | 否 | 否 | 无 |
| bili-whale | 浏览/互动 → B 站；通知 → 本机 QQ | HTTPS | 是（B 站 cookie，扫码得到，存本地） | 否 | 否 | 无 |
| memewiki | 仅反馈时：梗名+你写的补充 → cnmeme.wiki | HTTPS | 否 | 否 | 否 | 无 |
| draw-meme | 无 | — | 否 | 否 | 否 | 无 |
| ef-heartbeat | 无（指令只进本机会话） | — | 否 | 否 | 否 | 无 |

## 本仓库不含什么

- 模型权重、`*.db` 词库、各种 token/cookie —— 都在 `.gitignore` 里；
- `dsh-video-vision` 因为还在改源码，没有进这份索引。

## 许可

各插件自带 `LICENSE`（MIT）。
