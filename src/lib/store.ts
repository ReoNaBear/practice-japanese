import { useSyncExternalStore } from 'react'
import type { Lesson } from './course'

export type Card = { b: number; d: number; z?: string; a?: string; m?: number }
/** MySong 的 own:影片或時間是自己調過的,更新歌曲檔時不要蓋掉 */
/** MySong 的 show:節目名稱。有填就是節目上唱的版本,放在另一個清單 */
/** 家人幫忙寫的解說:整首大意、各段大意、重點 */
export type Guide = { about: string; parts: string[]; points: [string, string][] }
export type MySong = { id: string; title: string; artist: string; text: string; fix: Record<string, string>; yt?: string; t?: (number | null)[]; own?: boolean; guide?: Guide; show?: string }
export type Person = { allergy: string[]; sick: string[]; med: string; name: string; birth: string; blood: string; drug: string; food: string[]; need: string[] }
const nobody = (): Person => ({ allergy: [], sick: [], med: '', name: '', birth: '', blood: '', drug: '', food: [], need: [] })
export type State = {
  v: 1
  done: Record<string, number>
  cards: Record<string, Card>
  mins: Record<number, number>
  exams: Record<number, number>
  at: { id: string; step: number } | null
  songs: MySong[]
  /** 最愛的歌,記的是網址,例如 my/xxx */
  favs: string[]
  /** 模擬考紀錄:日期和各科答對、總題數 */
  /** 每日複習:第幾天做完、答對幾成 */
  daily: Record<number, number>
  mocks: { d: number; s: [number, number][] }[]
  /** sick 是身體狀況,pal 是一起去的人,rate 是一日圓等於多少台幣,pack 是準備好的東西 */
  trip: Person & { fav: string[]; hotel: string; sos: string; tour: string; meet: string; insure: string; flight: string; pal: Person; rate: number; pack: string[] }
  set: { size: number; romaji: boolean; lyRoma?: boolean; slow: boolean; rest: number; noBackup?: boolean }
}
const KEY = 'mama-nihongo'
const fresh = (): State => ({ v: 1, done: {}, cards: {}, mins: {}, exams: {}, at: null, songs: [], favs: [], daily: {}, mocks: [], trip: { ...nobody(), fav: [], hotel: '', sos: '', tour: '', meet: '', insure: '', flight: '', pal: nobody(), rate: 0.2, pack: [] }, set: { size: 1, romaji: true, slow: false, rest: 30 } })

export function readState(text: string | null): State {
  if (!text) return fresh()
  const o = JSON.parse(text)
  if (!o || o.v !== 1 || typeof o.done !== 'object' || typeof o.cards !== 'object') throw new Error('不是學習紀錄')
  const f = fresh()
  return { ...f, ...o, songs: Array.isArray(o.songs) ? o.songs : [], favs: Array.isArray(o.favs) ? o.favs : [], mocks: Array.isArray(o.mocks) ? o.mocks : [], trip: { ...f.trip, ...o.trip, pal: { ...f.trip.pal, ...o.trip?.pal } }, set: { ...f.set, ...o.set } }
}
let state: State
try { state = readState(globalThis.localStorage?.getItem(KEY) ?? null) } catch { state = fresh() }
const subs = new Set<() => void>()
export const get = () => state
export function put(p: Partial<State>) {
  state = { ...state, ...p }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* 空間不足時至少這次還能繼續用 */ }
  subs.forEach(f => f())
}
export const fav = (k: string) => put({ favs: state.favs.includes(k) ? state.favs.filter(x => x !== k) : [k, ...state.favs] })
export const useStore = () => useSyncExternalStore(f => (subs.add(f), () => subs.delete(f)), get)

/** 以當地時間計算的「第幾天」 */
export const today = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000)
export const GAP = [0, 1, 2, 4, 7, 15, 30, 60, 120]
/** 答對往後延,答錯明天再看 */
export function grade(c: Card, ok: boolean, day: number): Card {
  const b = ok ? Math.min(c.b + 1, GAP.length - 1) : 1
  return { ...miss(c, ok), b, d: day + GAP[b] }
}
/** m 是最近答錯的次數:答錯加一,答對減一,到 2 就算常錯 */
export function miss(c: Card, ok: boolean): Card {
  const { m = 0, ...rest } = c, n = ok ? Math.max(0, m - 1) : Math.min(m + 1, 5)
  return n ? { ...rest, m: n } : rest
}
export const weakKeys = (s: State) => Object.keys(s.cards).filter(k => (s.cards[k].m ?? 0) >= 2).sort((a, b) => s.cards[b].m! - s.cards[a].m!)
/** 額外練習只改「常錯」的次數,不動複習排程 */
export const practice = (k: string, ok: boolean) => { if (state.cards[k]) put({ cards: { ...state.cards, [k]: miss(state.cards[k], ok) } }) }
export const dueKeys = (s: State, day = today()) => Object.keys(s.cards).filter(k => s.cards[k].d <= day).sort((a, b) => s.cards[a].d - s.cards[b].d || s.cards[a].b - s.cards[b].b)

export function addCards(keys: { k: string; z?: string; a?: string }[]) {
  const cards = { ...state.cards }
  for (const { k, z, a } of keys) cards[k] ??= { b: 1, d: today() + 1, ...(z ? { z } : {}), ...(a ? { a } : {}) }
  put({ cards })
}
export function finishLesson(l: Lesson, wrong: string[] = []) {
  addCards([...(l.kana ?? []).map(k => ({ k: 'k:' + k })), ...l.words.map(w => ({ k: 'w:' + w.j, ...(l.id[0] === 'v' ? { z: w.z, a: w.a } : {}) }))])
  wrong.forEach(k => practice(k, false))
  put({ done: { ...state.done, [l.id]: state.done[l.id] ?? today() }, at: null })
}
export const answer = (k: string, ok: boolean) => state.cards[k] && put({ cards: { ...state.cards, [k]: grade(state.cards[k], ok, today()) } })
