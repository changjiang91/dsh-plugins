#!/usr/bin/env node
/**
 * mood-cli.mjs —— 命令行查看 / 手动改写心情状态。
 *
 * 用法：
 *   node mood-cli.mjs            列出所有会话的当前心情（自带衰减）
 *   node mood-cli.mjs --qq <QQ号>      只看某个人
 *   node mood-cli.mjs --json     输出原始 JSON
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { applyDecay, deriveLabel, intensityLevel, intimacyDesc, DEFAULT_HALF_LIVES } from './lib/state.js'

const home = process.env.DSH_HOME || join(homedir(), '.dsh')
const dir = join(home, 'dfy-mood')
const file = join(dir, 'mood-state.json')
const args = process.argv.slice(2)
const wantJson = args.includes('--json')
const qqArg = args.indexOf('--qq') >= 0 ? args[args.indexOf('--qq') + 1] : ''

if (!existsSync(file)) {
  console.log(`还没有心情记录（${file} 不存在）。让她在 QQ 上收到一条消息就会生成。`)
  process.exit(0)
}

const raw = JSON.parse(readFileSync(file, 'utf8'))
const states = raw.states ?? {}
const now = Date.now() / 1000

if (wantJson) {
  console.log(JSON.stringify(raw, null, 2))
  process.exit(0)
}

const keys = Object.keys(states).filter((k) => (qqArg ? k === `qq:${qqArg}` : true))
if (!keys.length) {
  console.log('没有匹配的会话。现有 key：', Object.keys(states).join(', ') || '（空）')
  process.exit(0)
}

for (const key of keys) {
  const view = { ...states[key] }
  applyDecay(view, now, DEFAULT_HALF_LIVES)
  view.label = deriveLabel(view)
  const bar = (v) => {
    const n = Math.round(v / 10)
    return '█'.repeat(n) + '░'.repeat(10 - n)
  }
  console.log(`\n${key}   心情：${view.label}（${intensityLevel(view)}）   关系：${intimacyDesc(view.intimacy)}`)
  console.log(`  愉悦 ${String(Math.round(view.valence)).padStart(3)} ${bar(view.valence)}`)
  console.log(`  活跃 ${String(Math.round(view.arousal)).padStart(3)} ${bar(view.arousal)}`)
  console.log(`  精力 ${String(Math.round(view.energy)).padStart(3)} ${bar(view.energy)}`)
  console.log(`  亲密 ${String(Math.round(view.intimacy)).padStart(3)} ${bar(view.intimacy)}`)
  console.log(`  嫉妒 ${String(Math.round(view.jealousy)).padStart(3)} ${bar(view.jealousy)}${view.last_reason ? `\n  上次原因：${view.last_reason}` : ''}`)
}
