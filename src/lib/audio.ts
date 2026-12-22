import { native, voice } from './native'
import { get } from './store'
let el: HTMLAudioElement | null = null
/** 每次播放換一個號碼;舊的播放結束時就不會誤觸下一句 */
let turn = 0
let busy = false
const stoppers = new Set<() => void>()
/** 影片播放中也算在學習,休息時一起停下來 */
export const setBusy = (b: boolean) => { busy = b }
export const onStopAll = (f: () => void) => { stoppers.add(f); return () => { stoppers.delete(f) } }
export const isPlaying = () => busy || voice.busy || (!!el && !el.paused) || !!globalThis.speechSynthesis?.speaking

export function stop() { turn++; el?.pause(); if (native) voice.stop(); globalThis.speechSynthesis?.cancel() }
export function stopAll() { stop(); stoppers.forEach(f => f()) }

export const audioUrl = (id: string) => new URL(`./audio/${id}.mp3`, document.baseURI).href
/** 播放是分段抓檔,不會自動留在手機;另外存一份完整的,之後沒網路也能聽 */
async function keep(id: string) {
  if (native) return
  try {
    const c = await caches.open('mama-audio'), u = audioUrl(id)
    if (await c.match(u)) return
    const r = await fetch(u)
    if (r.status === 200) await c.put(u, r)
  } catch { /* 存不了就算了,不影響播放 */ }
}
/** 播放預先錄好的語音;沒有檔案或離線時改用裝置內建的日文語音 */
export function play(id: string | undefined, fallback: string, slow = get().set.slow, done?: () => void) {
  stop()
  if (!id) return say(fallback, slow, done)
  const mine = turn, a = (el = new Audio(audioUrl(id)))
  a.preservesPitch = true
  a.playbackRate = slow ? 0.72 : 1
  a.onended = () => { if (mine === turn) done?.() }
  a.play().then(() => keep(id), e => { if (mine === turn && e.name !== 'AbortError' && e.name !== 'NotAllowedError') say(fallback, slow, done) })
}
/** 一句接一句播放,回傳停止的函式 */
export function playAll(xs: { a: string; text: string }[], at: (i: number) => void): () => void {
  let dead = false
  const step = (i: number) => {
    if (dead) return
    if (i >= xs.length) return at(-1)
    at(i); play(xs[i].a, xs[i].text, undefined, () => setTimeout(() => step(i + 1), 450))
  }
  step(0)
  return () => { dead = true; stop() }
}
const jaVoice = () => globalThis.speechSynthesis?.getVoices().find(v => v.lang.replace('_', '-').startsWith('ja'))
export const hasJaVoice = () => (native ? voice.ja : !!jaVoice())
export function say(text: string, slow = get().set.slow, done?: () => void) {
  if (native) {
    stop()
    const mine = turn
    // 唸不出來也要往下走,跟唱才不會停在同一句
    voice.speak(text, slow ? 0.6 : 0.85).catch(() => new Promise(r => setTimeout(r, 1500))).then(() => { if (mine === turn) done?.() })
    return
  }
  if (!globalThis.speechSynthesis) return
  stop()
  const mine = turn, u = new SpeechSynthesisUtterance(text), v = jaVoice()
  u.lang = 'ja-JP'
  if (v) u.voice = v
  u.rate = slow ? 0.6 : 0.85
  u.onend = () => { if (mine === turn) done?.() }
  speechSynthesis.speak(u)
}
/** 休息提醒:兩聲很輕的鈴聲 */
export function chime() {
  try {
    const ac = new AudioContext()
    ;[523, 659].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.45
      o.frequency.value = f; o.connect(g).connect(ac.destination)
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
      o.start(t); o.stop(t + 1.3)
    })
    setTimeout(() => ac.close(), 2500)
  } catch { /* 沒有聲音也沒關係,畫面會提醒 */ }
}
