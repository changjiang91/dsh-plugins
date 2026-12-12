/**
 * dsh-archeon-mem — 冷热分区记忆注入（Archeon 方案落地版）
 *
 * 每轮注入两块：
 *   1) archeon:hot   —— 底色 + 连续性 + 近期细节（常年占位，预算小）
 *   2) archeon:recall —— 只有用户话里出现线索（还记得/上次/地点/人物/话题…）才注入
 *
 * 依赖 C:/dsd\dsh-data\tools\archeon.py 的 hot / recall 子命令。
 * 任何失败都静默返回空串，绝不影响正常对话。
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const LOG = "C:/dsd\\dsh-data\\tmp\\archeon.log";
function log(msg) {
  try {
    appendFileSync(LOG, `${new Date().toISOString()} ${msg}\n`, "utf8");
  } catch {}
}

const name = "archeon-mem";
const inject = ["systemPrompt"];

const DEFAULTS = {
  enabled: true,
  python: "C:\\Users/<user>\\.dsh\\dsh-runtimes\\dsh-primary-runtime\\dependencies\\python\\python.exe",
  script: "C:/dsd\\dsh-data\\tools\\archeon.py",
  hotChars: 3000,
  recallChars: 1500,
  timeoutMs: 5000,
  orderHot: 300,
  orderRecall: 301,
  cacheMs: 20000,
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
      st = { query: "", at: 0, recall: null };
      states.set(key, st);
    }
    return st;
  };

  ctx.on("agent/inbox/claimed", ({ agent, message }) => {
    if (!cfg().enabled) return;
    if (message?.source?.kind !== "user") return;
    const text = (message.content || [])
      .filter((b) => b?.type === "text")
      .map((b) => b.text || "")
      .join("\n")
      .trim()
      .slice(0, 600);
    if (!text) return;
    const st = stateOf(agent, true);
    if (st) {
      st.query = text;
      st.recall = null;
    }
  });

  ctx.on("session/disposed", (session) => {
    const key =
      session && typeof session === "object"
        ? String(session.id ?? session.sessionId ?? "default")
        : null;
    if (key !== null) states.delete(key);
  });

  const run = (args) => {
    const c = cfg();
    try {
      return execFileSync(c.python, [c.script, ...args], {
        encoding: "utf8",
        timeout: c.timeoutMs,
        windowsHide: true,
        maxBuffer: 1 << 20,
        env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      }).trim();
    } catch (err) {
      log(`run ${args[0]} failed: ${err?.message || err}`);
      return "";
    }
  };

  const clip = (text, max) => (text.length > max ? text.slice(0, max) + "…" : text);

  const renderHot = () => {
    const c = cfg();
    if (!c.enabled) return "";
    const text = clip(run(["hot"]), c.hotChars);
    return text ? `【记忆 · 手边这些（底色/连续性/近期细节）】\n${text}` : "";
  };

  const renderRecall = (assembly) => {
    const c = cfg();
    if (!c.enabled) return "";
    const st = stateOf(assembly?.agent, true);
    if (!st || !st.query) return "";
    const now = Date.now();
    if (st.recall && now - st.at < c.cacheMs) return st.recall;
    const text = clip(run(["recall", st.query]), c.recallChars);
    st.recall = text;
    st.at = now;
    log(`recall len=${text.length} q=${st.query.slice(0, 40)}`);
    return text;
  };

  const register = () => {
    const sp = ctx.systemPrompt;
    const use = typeof sp.context === "function" ? "context" : "section";
    const disposers = [];
    disposers.push(
      sp[use]({ name: "archeon:hot", order: cfg().orderHot, text: renderHot, interpolate: false })
    );
    disposers.push(
      sp[use]({ name: "archeon:recall", order: cfg().orderRecall, text: renderRecall, interpolate: false })
    );
    return () => {
      for (const d of disposers) {
        try {
          if (typeof d === "function") d();
        } catch {}
      }
    };
  };

  ctx.effect(() => register());
}

export { apply, inject, name };
