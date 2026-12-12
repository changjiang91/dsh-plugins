# dsh-mind-graph

> 识海注入 —— 把 `mind_graph.json` 里记下的旧事，按话题挑几条放回上下文，但明确告诉模型“这只是提醒，不是刚发生的事”。

## 这是什么

一个只做**提示词注入**的 DSH 插件。不改会话历史、不落库、不注册工具。注入段固定带标题：

```
【识海 · 想起的旧事（仅供提醒，别当成刚发生的事实）】
```

## 两种模式

| 模式 | 条件 | 行为 |
| --- | --- | --- |
| 全量注入 | `injectAll: true`（默认） | 不看话题，`memory.py dump` 把整张图按等级与权重排好整段塞进去；默认上限 8000 字；结果缓存 60 秒 |
| 关键词召回 | `injectAll: false` | 取用户这句话前 400 字 → `memory.py render "<query>"`；上限 `maxChars`；同一 query 缓存 20 秒 |

## 它怎么工作

1. 监听 `agent/inbox/claimed`，只认用户消息，把文本记到该会话状态；
2. 拼提示词时按上面模式起子进程，stdout 即注入文本；
3. 内容不足 3 字符视为没命中，不注入；
4. 失败（脚本缺失 / 超时 / 报错）静默返回空串；
5. `session/disposed` 清状态。

## 配置

```yaml
config:
  enabled: true
  python: 'C:/Users/<你>/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/python.exe'
  script: 'C:/<你的数据盘>/dsh-data/tools/memory.py'
  injectAll: true
  maxChars: 8000
  timeoutMs: 4000
  order: 301
  cacheMs: 20000
  dumpCacheMs: 60000
```

| 键 | 默认 | 说明 |
| --- | --- | --- |
| `enabled` | `true` | 总开关 |
| `python` | 本机 runtime 里的 python | **换机器必须改** |
| `script` | `memory.py` 绝对路径 | **换机器必须改** |
| `injectAll` | `true` | 全量 dump 模式开关 |
| `maxChars` | `600`（源码默认）/ 本机 patch 里设 `8000` | 注入上限 |
| `timeoutMs` | `4000` | 子进程超时 |
| `order` | `301` | 提示词排序位 |
| `cacheMs` | `20000` | 召回缓存 |
| `dumpCacheMs` | `60000` | 全量 dump 缓存 |

> 注意：源码里 `maxChars` 默认 600，本机 `cordis.patch.yml` 覆盖成 8000。别人直接装会拿到 600 —— 想要全量就自己写 `maxChars`。

## 依赖

- 本地 Python；
- `memory.py`，需支持：
  - `dump` —— 全图，按等级/权重排序；
  - `render <query>` —— 按关键词召回排版；
  - （人工维护用 `remember` / `recall`，插件不调用）
- 图谱文件 `mind_graph.json`（默认在 `<DSH>\state\mind_graph.json`，由 `memory.py` 自己维护路径，插件不管）。

## 日志

`C:/dsd\dsh-data\tmp\mind-graph.log` —— 记录缓存命中、全量 dump 的原始长度/最终长度、无状态等排查信息。路径写死，换机器需同改。

## 数据与外发

- 外发：无，全程本地。
- 加密：不涉及。
- 读账号：否。
- 自下载执行：否（只执行你指定的本地脚本）。
- 冒名发送：否。
- 混淆：无。

## 卸载

1. profile 的 `dependencies` 与 `bundles` 去掉 `dsh-mind-graph`；
2. 删 `node_modules\dsh-mind-graph`；
3. `mind_graph.json` 是你的数据，留在原地。
