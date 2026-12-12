/**
 * store.js —— 心情状态的持久化（每个会话一个 key，落一个 JSON）。
 *
 * DSH 侧没有 AstrBot 的 WebUI 扩展点，所以这里不做面板，
 * 只保留状态 + 事件日志（append 到 mood-events.jsonl），需要排查时直接看文件。
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, appendFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { newState } from './state.js'

const MAX_EVENTS_JSONL_BYTES = 4 * 1024 * 1024 // 超过就轮转一份 .old

export class MoodStore {
  constructor(dir, logger) {
    this.dir = dir
    this.logger = logger
    this.file = join(dir, 'mood-state.json')
    this.eventsFile = join(dir, 'mood-events.jsonl')
    this.states = new Map()
    this._load()
  }

  _load() {
    try {
      if (!existsSync(this.dir)) mkdirSync(this.dir, { recursive: true })
      if (!existsSync(this.file)) return
      const raw = JSON.parse(readFileSync(this.file, 'utf8'))
      const states = raw?.states ?? {}
      for (const [key, value] of Object.entries(states)) {
        this.states.set(key, { ...newState(key), ...value, key })
      }
    } catch (error) {
      this._log('warn', `心情状态读取失败，按空状态启动：${error?.message ?? error}`)
    }
  }

  get(key, now = Date.now() / 1000) {
    let state = this.states.get(key)
    if (!state) {
      state = newState(key, now)
      this.states.set(key, state)
    }
    return state
  }

  delete(key) {
    this.states.delete(key)
    this.save()
  }

  save() {
    try {
      if (!existsSync(this.dir)) mkdirSync(this.dir, { recursive: true })
      const payload = {
        version: 1,
        saved_at: Date.now() / 1000,
        states: Object.fromEntries(this.states),
      }
      const tmp = `${this.file}.tmp`
      writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8')
      renameSync(tmp, this.file)
    } catch (error) {
      this._log('warn', `心情状态写盘失败：${error?.message ?? error}`)
    }
  }

  logEvents(key, events, now) {
    if (!events?.length) return
    try {
      if (!existsSync(this.dir)) mkdirSync(this.dir, { recursive: true })
      this._rotateIfBig()
      const lines = events
        .map((event) =>
          JSON.stringify({
            ts: now,
            iso: new Date(now * 1000).toISOString(),
            key,
            kind: event.kind,
            reason: event.reason,
            weight: event.weight,
            delta: event.delta,
          }),
        )
        .join('\n')
      appendFileSync(this.eventsFile, lines + '\n', 'utf8')
    } catch (error) {
      this._log('warn', `心情事件日志写入失败：${error?.message ?? error}`)
    }
  }

  _rotateIfBig() {
    try {
      if (!existsSync(this.eventsFile)) return
      if (statSync(this.eventsFile).size < MAX_EVENTS_JSONL_BYTES) return
      renameSync(this.eventsFile, `${this.eventsFile}.old`)
    } catch {
      /* 轮转失败不影响主流程 */
    }
  }

  _log(level, message) {
    try {
      if (level === 'warn') this.logger?.warn?.(`[dfy-mood] ${message}`)
      else this.logger?.info?.(`[dfy-mood] ${message}`)
    } catch {
      /* 日志失败忽略 */
    }
  }
}
