import { get } from './store'
let el: HTMLAudioElement | null = null
export const isPlaying = () => (!!el && !el.paused) || !!globalThis.speechSynthesis?.speaking

export function stop() { el?.pause(); globalThis.speechSynthesis?.cancel() }
/** 播放預先錄好的語音;沒有檔案或離線時改用裝置內建的日文語音 */
export function play(id: string | undefined, fallback: string, slow = get().set.slow) {
  stop()
  if (!id) return say(fallback, slow)
  el = new Audio(`./audio/${id}.mp3`)
  el.preservesPitch = true
  el.playbackRate = slow ? 0.72 : 1
  const mine = el
  el.play().catch(e => { if (mine === el && e.name !== 'AbortError' && e.name !== 'NotAllowedError') say(fallback, slow) })
}
/** 一句接一句播放,回傳停止的函式 */
export function playAll(xs: { a: string; text: string }[], at: (i: number) => void): () => void {
  let dead = false
  const step = (i: number) => {
    if (dead) return
    if (i >= xs.length) return at(-1)
    at(i); play(xs[i].a, xs[i].text)
    const mine = el
    if (mine) mine.onended = () => setTimeout(() => step(i + 1), 450)
  }
  step(0)
  return () => { dead = true; stop() }
}
export function hasJaVoice() { return !!globalThis.speechSynthesis?.getVoices().some(v => v.lang.replace('_', '-').startsWith('ja')) }
export function say(text: string, slow = get().set.slow) {
  if (!globalThis.speechSynthesis) return
  stop()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'ja-JP'
  const v = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').startsWith('ja'))
  if (v) u.voice = v
  u.rate = slow ? 0.6 : 0.85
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
