# dsh-archeon-mem

> 冷热分区记忆注入 —— 让 DSH 里的 agent「记得住人」，又不把 token 全烧在回忆上。

## 这是什么

一个只做**提示词注入**的 DSH 插件：不改会话历史，不写数据库，不暴露任何工具。每轮对话往系统提示里加两块文本：

| 段落 | 名字 | 排序 | 默认字数 | 什么时候出现 |
| --- | --- | --- | --- | --- |
| 热 | `archeon:hot` | 300 | 3000 | 每轮常驻：底色、连续性、近期细节 |
| 冷 | `archeon:recall` | 301 | 1500 | 只有用户这句话里出现线索时才检索 |

「线索」指“还记得 / 上次 / 那个地点 / 那个人名 / 那个话题”这类触发词——由 `archeon.py recall` 自己判断，插件只负责把用户这句话（截前 600 字）递过去。

## 它怎么工作

1. 监听 `agent/inbox/claimed`，只认 `source.kind === "user"` 的消息，把用户文本记到当前会话的临时状态里；
2. 需要拼提示词时，用子进程跑：
   - `python archeon.py hot` → 热段
   - `python archeon.py recall "<查询>"` → 冷段（同一 query 20 秒内走缓存）
3. 超时（默认 5s）、脚本不存在、Python 报错，一律**静默返回空串**，绝不影响正常对话；
4. 会话销毁（`session/disposed`）时清掉该会话状态。

## 配置

在 profile 的 `cordis.patch.yml` 或宿主配置里覆盖：

```yaml
config:
  enabled: true
  python: 'C:/Users/<你>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe'
  script: 'C:/<你的数据盘>/dsh-data/tools/archeon.py'
  hotChars: 3000
  recallChars: 1500
  timeoutMs: 5000
  orderHot: 300
  orderRecall: 301
  cacheMs: 20000
```

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 总开关；关掉后两段都不注入，也不起子进程 |
| `python` | 本机 runtime 里 python 的绝对路径 | **换机器必须改** |
| `script` | `archeon.py` 绝对路径 | **换机器必须改** |
| `hotChars` | `3000` | 热段截断字数 |
| `recallChars` | `1500` | 冷段截断字数 |
| `timeoutMs` | `5000` | 单次子进程超时 |
| `orderHot` / `orderRecall` | `300` / `301` | 在提示词里的排序位 |
| `cacheMs` | `20000` | 同一 query 的召回结果缓存 |

## 依赖

- 本地 Python（3.x 即可）；
- `archeon.py`，需支持两个子命令：
  - `hot` —— 输出“手边这些”（底色 / 连续性 / 近期细节），纯文本；
  - `recall <query>` —— 按线索检索旧事，纯文本；
- 记忆库由 `archeon.py` 自己维护，本插件不碰。

## 日志

`C:/dsd\dsh-data\tmp\archeon.log`

只记两类：子进程失败原因、召回长度与查询前 40 字（用于排查“为什么没注入”）。**不记完整对话正文**。路径写死在源码里，换机器要一起改或改目录。

## 数据与外发

- 外发：无。全程本地子进程 + 本地文件。
- 加密：不涉及。
- 读账号：否。
- 自下载执行：否（只执行你指定的本地 Python 与脚本）。
- 冒名发送：否。
- 混淆：无，源码即全部实现。

## 卸载

1. 从 profile 的 `dependencies` 与 `dsh.profile.bundles` 移除 `dsh-archeon-mem`；
2. 删 `node_modules\dsh-archeon-mem`；
3. 记忆数据在 `archeon.py` 那边，**别动**；本插件自身不留状态。
