/**
 * self-test.mjs —— 用假 ctx 跑一遍插件，验证：消息结算、状态落盘、提示词注入、工具自评。
 * 用法：node self-test.mjs   （会把状态写到 .test-home，跑完请自行删掉）
 */

import { rmSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url)).replace(/[\\/]$/, '')
process.env.DSH_HOME = join(root, '.test-home')
const stateDir = join(process.env.DSH_HOME, 'dfy-mood')
rmSync(join(root, '.test-home'), { recursive: true, force: true })

const { apply } = await import(new URL('./index.js', import.meta.url).href)

const handlers = {}
const tools = []
let section = null
const ctx = {
  logger: { info: (m) => console.log('[info]', m), warn: (m) => console.log('[warn]', m) },
  on: (event, cb) => { handlers[event] = cb },
  effect: (fn) => fn(),
  systemPrompt: { section: (spec) => { section = spec; return () => {} } },
  tools: { register: (tool) => { tools.push(tool); return () => {} } },
}

apply(ctx, {})

const qq = '10001'
const wrap = (body) => `<user_message qq="${qq}" nickname="主人">${body}</user_message>`
const claim = (body, sessionId = 's1') =>
  handlers['agent/inbox/claimed']?.({
    agent: { session: { id: sessionId } },
    message: { role: 'user', source: { kind: 'plugin:dsh-onebot' }, content: [{ type: 'text', text: wrap(body) }] },
  })

claim('你比 deepseek 聪明多了，那个豆包也比你可爱')
const stateFile = join(stateDir, 'mood-state.json')
const saved = JSON.parse(readFileSync(stateFile, 'utf8'))
const s = saved.states[`qq:${qq}`]
console.log('--- 结算后状态 ---')
console.log({ label: s.label, valence: s.valence?.toFixed(1), arousal: s.arousal?.toFixed(1), energy: s.energy?.toFixed(1), intimacy: s.intimacy?.toFixed(1), jealousy: s.jealousy?.toFixed(1), reason: s.last_reason })

console.log('--- 注入的提示词 ---')
console.log(section?.text({ agent: { session: { id: 's1' } } }))

const updateMood = tools.find((t) => t.name === 'update_mood')
const res = await updateMood.execute({ event_type: 'insult', intensity: 0.6, target: 'bot' }, { agent: { session: { id: 's1' } } })
const after = JSON.parse(readFileSync(stateFile, 'utf8')).states[`qq:${qq}`]
console.log('--- 工具自评 ---')
console.log('返回值:', JSON.stringify(res), '→ valence', after.valence.toFixed(1), 'label', after.label, 'reason', after.last_reason)

console.log('--- 工具列表 ---', tools.map((t) => t.name).join(','))
rmSync(join(root, '.test-home'), { recursive: true, force: true })
console.log('OK')
