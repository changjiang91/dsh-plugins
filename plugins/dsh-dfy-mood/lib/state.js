/**
 * state.js —— 心情状态模型：连续量、惰性衰减、标签映射。
 *
 * 与 AstrBot 版 astrbot_plugin_dfy_mood 逐条对齐：
 * - 五个维度全部 0~100；
 * - 不起后台定时器，读取时按时间差一次性补齐（惰性衰减），重启不丢；
 * - 负面情绪只随时间向基线回归，不会瞬间消失。
 */

export const BASELINE = { valence: 60.0, arousal: 55.0, energy: 70.0, intimacy: 50.0 }

export const DEFAULT_HALF_LIVES = {
  valence: 3.0,
  arousal: 3.0,
  energy: 2.0,
  intimacy: 168.0,
  jealousy: 1.5,
}

export const clamp = (v, low = 0, high = 100) => Math.max(low, Math.min(high, v))

/** 东八区小时数（0~23），Intl 失败时退回系统本地时区。 */
export function localHour(ts) {
  const d = new Date(ts * 1000)
  try {
    const s = d.toLocaleString('en-US', { timeZone: 'Asia/Shanghai', hour: 'numeric', hour12: false })
    const h = Number.parseInt(s, 10)
    if (Number.isFinite(h)) return h === 24 ? 0 : h
  } catch {
    /* 退回本地时区 */
  }
  return d.getHours()
}

/** 精力在当前时段回归的目标：深夜很低，午后一个小低谷。 */
export function energyTarget(hour) {
  if (hour >= 0 && hour < 6) return 25.0
  if (hour >= 13 && hour < 15) return 55.0
  if (hour >= 22 && hour < 24) return 45.0
  return 78.0
}

/** 按半衰期把 value 拉向 target。 */
function toward(value, target, hours, halfLife) {
  if (!(halfLife > 0) || !(hours > 0)) return value
  return target + (value - target) * 0.5 ** (hours / halfLife)
}

export function newState(key, now = Date.now() / 1000) {
  return {
    key,
    valence: BASELINE.valence,
    arousal: BASELINE.arousal,
    energy: BASELINE.energy,
    intimacy: BASELINE.intimacy,
    jealousy: 0.0,
    label: '平静',
    enabled: true,
    updated_at: now,
    last_interact_at: now,
    last_reason: '',
    last_kind: '',
  }
}

/** 把 state 推进到 now（就地修改）。 */
export function applyDecay(state, now, halfLives = DEFAULT_HALF_LIVES) {
  const hours = (now - state.updated_at) / 3600.0
  if (!(hours > 0)) {
    state.updated_at = now
    return state
  }
  state.valence = clamp(toward(state.valence, BASELINE.valence, hours, halfLives.valence))
  state.arousal = clamp(toward(state.arousal, BASELINE.arousal, hours, halfLives.arousal))
  state.energy = clamp(toward(state.energy, energyTarget(localHour(now)), hours, halfLives.energy))
  state.intimacy = clamp(toward(state.intimacy, BASELINE.intimacy, hours, halfLives.intimacy))
  state.jealousy = clamp(toward(state.jealousy, 0.0, hours, halfLives.jealousy))
  state.updated_at = now
  return state
}

/** 把一条事件的增量写进状态。 */
export function applyEvent(state, event) {
  for (const [name, delta] of Object.entries(event.delta ?? {})) {
    if (typeof state[name] === 'number') state[name] = clamp(state[name] + delta)
  }
  for (const name of ['valence', 'arousal', 'energy', 'intimacy', 'jealousy']) {
    state[name] = clamp(state[name])
  }
  return state
}

/** 由连续量推导心情标签（优先级从上到下，先命中先返回）。 */
export function deriveLabel(state) {
  if (state.jealousy >= 28.0) return '吃醋'
  if (state.valence < 30.0 && state.arousal >= 60.0) return '烦躁'
  if (state.valence < 35.0) return '委屈'
  if (state.valence < 48.0) return '低落'
  if (state.energy < 35.0) return '困了'
  if (state.energy < 50.0 && state.valence < 65.0) return '无聊'
  if (state.intimacy >= 70.0 && state.valence >= 60.0 && state.arousal >= 55.0) return '撒娇'
  if (state.valence >= 75.0 && state.arousal >= 60.0) return '开心'
  return '平静'
}

/** 偏离基线的程度，分轻/中/强三档，用来限制表演幅度。 */
export function intensityLevel(state) {
  const score = Math.max(
    Math.abs(state.valence - BASELINE.valence) / 60.0,
    Math.abs(state.arousal - BASELINE.arousal) / 50.0,
    Math.abs(state.energy - BASELINE.energy) / 55.0,
    state.jealousy / 55.0,
  )
  if (score >= 0.66) return '强'
  if (score >= 0.33) return '中'
  return '轻'
}

/** 亲密度翻译成一句关系描述。 */
export function intimacyDesc(value) {
  if (value < 30.0) return '有点陌生'
  if (value < 50.0) return '还算熟悉'
  if (value < 70.0) return '挺亲近'
  if (value < 85.0) return '很黏你'
  return '离不开你'
}
