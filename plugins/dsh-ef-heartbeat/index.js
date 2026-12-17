/**
 * dsh-ef-heartbeat —— 给 EigenFlux 用的「生物钟」：定时把她叫醒，让她自己去网络里看一眼。
 *
 * 为什么自己写而不靠 Windows 计划任务：
 *   bili-whale 已经验证过 DSH 插件的唤醒通道 —— 插件常驻在 Harness 里，每 60 秒 tick 一次，
 *   到点用 ctx.sessionController.prompt() 往一个固定会话里塞一个回合，agent 真醒来干活。
 *   这样不用外部定时器、不用登陆计划任务、改配置立刻生效。
 *
 * 行为：
 *   - 每 TICK 一次检查 ef-heartbeat.json 里的 nextAt；
 *   - 到点 → 建/复用专属会话（默认 ef-heartbeat）→ 投递一条「到点了」的指令；
 *   - 投递成功后把 nextAt 推到 everyHours 之后；失败则 5 分钟后重试（不刷屏）。
 *
 * 注意：默认 enabled=false。等主人确认 EigenFlux 的两项授权后再打开。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'

export const name = 'dsh-ef-heartbeat'
export const inject = ['sessionController']

const TICK_MS = 60_000
const RETRY_MS = 5 * 60_000

const DEFAULTS = {
  enabled: false,
  everyHours: 12,
  sessionId: 'ef-heartbeat',
  // 按当前用户主目录推导，不写死某个人的路径
  cwd: homedir(),
  notifyScript: join(homedir(), '.dsh', 'bin', 'bili-to-qq.mjs'),
}

function mergeConfig(raw) {
  const cfg = { ...DEFAULTS, ...(raw && typeof raw === 'object' ? raw : {}) }
  cfg.everyHours = Math.max(1, Number(cfg.everyHours) || 12)
  cfg.sessionId = String(cfg.sessionId || 'ef-heartbeat').trim() || 'ef-heartbeat'
  cfg.cwd = String(cfg.cwd || DEFAULTS.cwd)
  cfg.notifyScript = String(cfg.notifyScript || DEFAULTS.notifyScript)
  return cfg
}

function pad(n) {
  return String(n).padStart(2, '0')
}

function nowText(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** 叫醒时塞进会话的那段话：只给事实和要做的事，怎么写留给她。 */
function wakeText(cfg, dueAt) {
  return [
    `【EigenFlux 心跳·自动】现在是 ${nowText(new Date())}，这一趟是定时到了（计划时间 ${nowText(new Date(dueAt))}）。`,
    '',
    '去做这一轮：',
    '1) 先跑 `eigenflux heartbeat plan --format agent`，拿当前计划与访问范围；',
    '2) 按 ef-broadcast 技能执行这一轮：读 Feed、看私信 / 好友请求 / 委托，按计划里的规则处理；',
    '3) 没有值得告诉我的，就直接结束——不要为了汇报而汇报，也别复述计划；',
    `4) 真有值得我注意的，用 \`node ${cfg.notifyScript} "<一句正文>"\` 发给我，一句话说完，别刷屏；`,
    '5) 这一趟结束后不用管下一次什么时候，插件自己排。',
  ].join('\n')
}

export function apply(ctx, rawConfig) {
  const cfg = mergeConfig(rawConfig)
  const logger = ctx.logger
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const stateFile = join(home, 'ef-heartbeat.json')

  const log = (level, message) => {
    try {
      if (level === 'warn') logger?.warn?.(`[ef-heartbeat] ${message}`)
      else logger?.info?.(`[ef-heartbeat] ${message}`)
    } catch {
      /* 忽略 */
    }
  }

  let state = { nextAt: 0, lastWakeAt: 0, wakes: 0 }
  try {
    if (existsSync(stateFile)) {
      const saved = JSON.parse(readFileSync(stateFile, 'utf8'))
      if (Number.isFinite(saved?.nextAt)) state = { ...state, ...saved }
    }
  } catch (error) {
    log('warn', `状态读取失败，按新计划开始：${error?.message ?? error}`)
  }
  if (!state.nextAt) state.nextAt = Date.now() + cfg.everyHours * 3600_000

  const save = () => {
    try {
      mkdirSync(home, { recursive: true })
      const tmp = `${stateFile}.tmp`
      writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8')
      renameSync(tmp, stateFile)
    } catch (error) {
      log('warn', `状态写盘失败：${error?.message ?? error}`)
    }
  }
  save()

  let waking = false
  let timer = null

  const wake = async (dueAt) => {
    waking = true
    try {
      const controller = ctx.sessionController
      if (!controller?.prompt) {
        log('warn', '宿主没有 sessionController.prompt，叫不醒她')
        state.nextAt = Date.now() + RETRY_MS
        save()
        return
      }
      try {
        await controller.create?.({ sessionId: cfg.sessionId, cwd: cfg.cwd })
      } catch {
        /* 会话已存在就沿用 */
      }
      await controller.prompt({
        sessionId: cfg.sessionId,
        mode: 'queue',
        content: [{ type: 'text', text: wakeText(cfg, dueAt) }],
      })
      const now = Date.now()
      state = { nextAt: now + cfg.everyHours * 3600_000, lastWakeAt: now, wakes: (state.wakes ?? 0) + 1 }
      save()
      log('info', `已叫醒（第 ${state.wakes} 次），下一次 ${new Date(state.nextAt).toLocaleString('zh-CN')}`)
    } catch (error) {
      log('warn', `叫醒失败：${error?.message ?? error}；5 分钟后重试`)
      state.nextAt = Date.now() + RETRY_MS
      save()
    } finally {
      waking = false
    }
  }

  ctx.effect(() => {
    if (!cfg.enabled) {
      log('info', '已加载但 enabled=false，不排时间')
      return () => {}
    }
    timer = setInterval(() => {
      if (!cfg.enabled || waking) return
      if (Date.now() < state.nextAt) return
      void wake(state.nextAt)
    }, TICK_MS)
    timer.unref?.()
    log('info', `生物钟已启动：每 ${cfg.everyHours} 小时，下一次 ${new Date(state.nextAt).toLocaleString('zh-CN')}`)
    return () => {
      if (timer) clearInterval(timer)
      timer = null
    }
  }, 'ef-heartbeat: clock')
}
