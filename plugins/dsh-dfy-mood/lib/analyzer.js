/**
 * analyzer.js —— 纯规则情绪引擎：把一条消息翻译成心情增量。
 *
 * 设计要点（照 astrbot_plugin_dfy_mood/core/analyzer.py 对齐）：
 * - 零 token、毫秒级；
 * - 每类事件有冷却时间，防一句话刷分；
 * - 「吃醋」独立机制：提到别的 AI / 拿别的 AI 比较会积嫉妒值，衰减最慢、优先级最高。
 */

/** 同一句里出现这些词时，把「骂人」理解成打情骂俏。 */
export const SOFT_TERMS = ['小傻瓜', '小笨蛋', '笨蛋', '傻瓜', '傻乎乎', '坏蛋', '臭宝']

export const RULES = [
  {
    kind: 'compare_ai',
    keywords: ['比你好', '不如它', '它更聪明', '比你聪明', '换掉你', '不要你了', '卸载你', '换个ai', '换个bot', '别的ai比', '别人家的bot', '它比你会'],
    delta: { jealousy: 38.0, valence: -15.0, intimacy: -8.0 },
    reason: '你拿别的 AI 和它比较',
    weight: 10.0,
    cooldown: 900,
    priority: 10,
  },
  {
    kind: 'other_ai',
    keywords: ['chatgpt', 'gpt-', 'claude', 'gemini', 'copilot', '豆包', 'kimi', '文心', '通义', '智谱', '星火', '元宝', '小冰', 'siri', '别的ai', '别的bot', '其他bot', '其他ai', '另一个ai', '另一个bot', '别的机器人', '新的bot'],
    delta: { jealousy: 30.0, valence: -6.0, intimacy: -2.0 },
    reason: '你提到了别的 AI 或机器人',
    weight: 8.0,
    cooldown: 600,
    priority: 9,
  },
  {
    kind: 'insult',
    keywords: ['笨', '蠢', '傻', '垃圾', '废物', '滚', '闭嘴', '烦死', '讨厌你', '没用', '去死', '好烦'],
    delta: { valence: -18.0, arousal: 8.0, intimacy: -6.0 },
    reason: '你说了不太好听的话',
    weight: 12.0,
    cooldown: 300,
    priority: 8,
  },
  {
    kind: 'praise',
    keywords: ['好棒', '厉害', '可爱', '喜欢你', '爱你', '真聪明', '真好', '优秀', '最棒', '好乖', '乖', '牛', '你最好了', '离不开你'],
    delta: { valence: 8.0, arousal: 4.0, intimacy: 4.0 },
    reason: '你夸了它',
    weight: 6.0,
    cooldown: 45,
    priority: 5,
  },
  {
    kind: 'cute',
    keywords: ['抱抱', '摸摸', '亲亲', '贴贴', '呜呜', '撒娇', '想你了', '陪我', 'rua', '在吗'],
    delta: { valence: 6.0, arousal: 3.0, intimacy: 6.0 },
    reason: '你撒娇了',
    weight: 6.0,
    cooldown: 45,
    priority: 5,
  },
  {
    kind: 'comfort',
    keywords: ['辛苦了', '没事的', '别难过', '抱抱你', '我在', '陪你', '别不开心'],
    delta: { valence: 7.0, intimacy: 5.0 },
    reason: '你在安慰它',
    weight: 5.0,
    cooldown: 45,
    priority: 4,
  },
  {
    kind: 'apology',
    keywords: ['对不起', '我错了', '抱歉', '别生气', '原谅我', '哄你'],
    delta: { valence: 6.0, intimacy: 3.0, jealousy: -15.0 },
    reason: '你在哄它',
    weight: 7.0,
    cooldown: 60,
    priority: 4,
  },
  {
    kind: 'rude',
    keywords: ['你必须', '快点', '赶紧', '立刻', '马上', '不许'],
    delta: { valence: -5.0, arousal: 4.0, intimacy: -2.0 },
    reason: '语气有点命令式',
    weight: 4.0,
    cooldown: 120,
    priority: 3,
  },
  {
    kind: 'identity',
    keywords: ['你是ai', '你是机器人', '你是程序', '你是bot', '你不是人', '你是代码'],
    delta: { valence: -6.0, intimacy: -3.0 },
    reason: '你把它当成程序',
    weight: 5.0,
    cooldown: 600,
    priority: 2,
  },
]

/** update_mood 可接受的事件类型 -> {增量, 原因, 权重} */
export const TOOL_EVENTS = {
  praise: { delta: { valence: 10.0, arousal: 4.0, intimacy: 5.0 }, reason: '它觉得你在夸它', weight: 6.0 },
  insult: { delta: { valence: -16.0, arousal: 8.0, intimacy: -7.0 }, reason: '它觉得你在嫌弃它', weight: 9.0 },
  tease: { delta: { valence: 4.0, arousal: 6.0, intimacy: 3.0 }, reason: '它觉得你在和它闹着玩', weight: 4.0 },
  comfort: { delta: { valence: 7.0, intimacy: 5.0 }, reason: '它觉得你在安慰它', weight: 5.0 },
  apology: { delta: { valence: 6.0, intimacy: 3.0, jealousy: -15.0 }, reason: '它觉得你在哄它', weight: 6.0 },
  compare_ai: { delta: { jealousy: 38.0, valence: -15.0, intimacy: -8.0 }, reason: '它觉得你更喜欢别的 AI', weight: 10.0 },
  other_ai: { delta: { jealousy: 30.0, valence: -6.0, intimacy: -2.0 }, reason: '你提到了别的 AI', weight: 8.0 },
}

/** 只是「可能带情绪」的候选信号：只用来决定要不要提示模型可以自评，本身不做判定。 */
export const CUE_WORDS = [
  '好棒', '厉害', '可爱', '喜欢', '爱你', '真聪明', '最好', '乖', '牛', '优秀', '天才', '谢谢', '辛苦',
  '笨', '蠢', '傻', '垃圾', '废物', '讨厌', '烦', '滚', '闭嘴', '没用', '恶心',
  '对不起', '抱歉', '我错了', '别生气', '原谅', '哄',
  '抱抱', '亲亲', '摸摸', '贴贴', '想你', '陪我', '撒娇', '呜呜',
  '哈哈', '笑死', '呵呵', '就这', '随便', '行吧',
  'gpt', 'claude', 'gemini', '豆包', 'kimi', '文心', '通义', '别的ai', '别的bot',
]

export function candidateScore(text) {
  const s = String(text ?? '').toLowerCase()
  return CUE_WORDS.reduce((n, word) => (s.includes(word) ? n + 1 : n), 0)
}

export class RuleEngine {
  constructor() {
    /** (moodKey, kind) -> 上次触发时间（秒）。与 AstrBot 版一致：只在内存里。 */
    this.lastFired = new Map()
  }

  cooling(key, kind, cooldown, now) {
    const last = this.lastFired.get(`${key}|${kind}`) ?? 0
    return now - last < cooldown
  }

  /** 返回本条消息触发的情绪事件，按权重降序、截断到 maxEvents。 */
  analyze(key, text, now, { gapSeconds = 0, hour = null, maxEvents = 3 } = {}) {
    const s = String(text ?? '').toLowerCase()
    let candidates = []

    for (const rule of RULES) {
      if (!rule.keywords.some((kw) => s.includes(kw))) continue
      if (this.cooling(key, rule.kind, rule.cooldown, now)) continue
      candidates.push(rule)
    }

    const matched = new Set(candidates.map((r) => r.kind))
    // 「拿别的 AI 比较」更具体，命中后不再叠加「提到了 AI」
    if (matched.has('compare_ai')) candidates = candidates.filter((r) => r.kind !== 'other_ai')

    const events = []
    for (const rule of candidates) {
      let delta = { ...rule.delta }
      let weight = rule.weight
      // 同句里既有夸奖又有「笨蛋」，按打情骂俏弱化
      if (rule.kind === 'insult' && (matched.has('praise') || SOFT_TERMS.some((t) => s.includes(t)))) {
        delta = Object.fromEntries(Object.entries(delta).map(([k, v]) => [k, v * 0.4]))
        weight *= 0.5
      }
      events.push({ kind: rule.kind, reason: rule.reason, weight, delta })
      this.lastFired.set(`${key}|${rule.kind}`, now)
    }

    // 久别重逢：间隔超过一天给一波正向反馈（24 小时内不重复）
    if (gapSeconds >= 24 * 3600 && !this.cooling(key, 'reunion', 24 * 3600, now)) {
      events.push({ kind: 'reunion', reason: '你们很久没聊了', weight: 9.0, delta: { intimacy: 10.0, valence: 8.0, arousal: 5.0 } })
      this.lastFired.set(`${key}|reunion`, now)
    }

    // 深夜还在聊，精力下降（6 小时内不重复）
    if (hour !== null && hour >= 0 && hour < 6 && !this.cooling(key, 'night', 6 * 3600, now)) {
      events.push({ kind: 'night', reason: '深夜还在聊，它有点困了', weight: 6.0, delta: { energy: -8.0, valence: -4.0 } })
      this.lastFired.set(`${key}|night`, now)
    }

    events.sort((a, b) => b.weight - a.weight)
    return events.slice(0, maxEvents)
  }
}
