/**
 * dsh-mind-graph — L1 识海注入插件
 *
 * 按当前用户消息做关键词召回，把 <DSH>\state\mind_graph.json 里最相关的
 * 几条旧事作为 runtime context 注入提示（不改动稳定前缀，缓存影响小）。
 *
 * 依赖：<DSH>\tools\memory.py（纯标准库，CLI 提供 render/remember/recall）。
 * 失败时静默返回空串，绝不影响正常对话。
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const LOG = "C:/dsd\\dsh-data\\tmp\\mind-graph.log";
function log(msg) {
  try {
    appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`, "utf8");
  } catch {}
}

const name = "mind-graph";
const inject = ["systemPrompt"];
const SECTION = "mind:recall";
const HEADER = "【识海 · 想起的旧事（仅供提醒，别当成刚发生的事实）】";

const DEFAULTS = {
  enabled: true,
  python: "C:\\Users/<user>\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe",
  script: "C:/dsd\\dsh-data\\tools\\memory.py",
  injectAll: false,
  maxChars: 600,
  timeoutMs: 4000,
  order: 301,
  cacheMs: 20000,
  dumpCacheMs: 60000,
};

function apply(ctx, config) {
  const cfg = () => ({ ...DEFAULTS, ...(config || {}) });
  const states = new Map();

  const keyOf = (agent) => {
    const s = agent?.session;
    if (!s || typeof s !== "object") return null;
    return String(s.id ?? s.sessionId ?? s.key ?? "default");
  };

  const stateOf = (agent, create = false) => {
    const key = keyOf(agent);
    if (key === null) return null;
    let st = states.get(key);
    if (!st && create) {
      st = { query: "", cache: null, dump: null };
      states.set(key, st);
    }
    return st;
  };

  ctx.on("agent/inbox/claimed", ({ agent, message }) => {
    if (!cfg().enabled) return;
    if (message?.source?.kind !== "user") return;
    const text = (message.content || [])
      .filter((block) => block?.type === "text")
      .map((block) => block.text || "")
      .join("\n")
      .trim()
      .slice(0, 400);
    if (!text) return;
    const st = stateOf(agent, true);
    if (st) st.query = text;
  });

  ctx.on("session/disposed", (session) => {
    const key = session && typeof session === "object" ? String(session.id ?? session.sessionId ?? "default") : null;
    if (key !== null) states.delete(key);
  });

  const runRender = (query, subcmd = "render") => {
    const c = cfg();
    const argv = subcmd === "render" ? [c.script, "render", query] : [c.script, subcmd];
    try {
      return execFileSync(c.python, argv, {
        encoding: "utf8",
        timeout: c.timeoutMs,
        windowsHide: true,
        maxBuffer: 1 << 20,
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      }).trim();
    } catch {
      return "";
    }
  };

  const render = (assembly) => {
    const c = cfg();
    if (!c.enabled) return "";
    const st = stateOf(assembly?.agent, true);
    if (!st) {
      log("render: no state (agent/session missing)");
      return "";
    }
    const now = Date.now();

    // 全量注入：不看当前话题，把识海里所有节点按等级与权重排好整段塞进去
    if (c.injectAll) {
      if (st.dump && now - st.dump.at < c.dumpCacheMs) {
        log(`render: cache hit len=${st.dump.text.length}`);
        return st.dump.text;
      }
      const all = runRender("", "dump");
      let text = "";
      if (all && all.trim().length > 3) {
        text = all.trim();
        if (text.length > c.maxChars) text = text.slice(0, c.maxChars) + "…";
        text = `${HEADER}\n${text}`;
      }
      st.dump = { at: now, text };
      log(`render: injectAll rawLen=${(all || "").length} finalLen=${text.length}`);
      return text;
    }

    if (!st.query) return "";
    if (st.cache && st.cache.query === st.query && now - st.cache.at < c.cacheMs) {
      return st.cache.text;
    }
    const raw = runRender(st.query);
    let text = "";
    if (raw && raw.trim().length > 3) {
      text = raw.trim();
      if (text.length > c.maxChars) text = text.slice(0, c.maxChars) + "…";
      text = `${HEADER}\n${text}`;
    }
    st.cache = { query: st.query, at: now, text };
    return text;
  };

  const register = () => {
    const sp = ctx.systemPrompt;
    const use = typeof sp.context === "function" ? "context" : "section";
    const option = { name: SECTION, order: cfg().order, text: render, interpolate: false };
    const dispose = sp[use](option);
    return typeof dispose === "function" ? dispose : null;
  };

  ctx.effect(() => {
    const dispose = register();
    return () => {
      if (dispose) dispose();
    };
  });
}

export { apply, inject, name };
