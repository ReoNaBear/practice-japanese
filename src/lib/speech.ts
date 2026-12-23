import { analyzeLine, loadAnalyzer } from './analyze'
import { stop } from './audio'
import { reading, surface, toHira } from './kana'
import { ear, native } from './native'

type WebEar = { lang: string; maxAlternatives: number; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: (e: { error: string }) => void; onend: () => void; start(): void; stop(): void; abort(): void }
const Web = () => { const w = globalThis as unknown as Record<string, new () => WebEar>; return w.SpeechRecognition ?? w.webkitSpeechRecognition }
let web: WebEar | null = null
export const canHear = async () => (native ? ear.available().then(r => r.ok, () => false) : !!Web())
/** 聽一句日文,回傳可能的幾種寫法 */
export async function hear(): Promise<string[]> {
  stop()
  if (native) return (await ear.start()).texts
  return new Promise((ok, no) => {
    const r = (web = new (Web())())
    r.lang = 'ja-JP'; r.maxAlternatives = 5
    r.onresult = e => ok(Array.from(e.results[0], x => x.transcript))
    r.onerror = e => no({ code: { 'no-speech': 'quiet', 'not-allowed': 'mic', network: 'net' }[e.error] ?? 'other' })
    r.onend = () => no({ code: 'quiet' })
    r.start()
  })
}
export const hearDone = () => { if (native) ear.stop().catch(() => {}); else web?.stop() }
export const hearCancel = () => { if (native) ear.cancel().catch(() => {}); else web?.abort() }

const D = '〇一二三四五六七八九'
/** 手機常把數字寫成 100,先換成漢字才查得到唸法 */
export function kanjiNum(n: number): string {
  if (n >= 10000) return kanjiNum(Math.floor(n / 10000)) + '万' + (n % 10000 ? kanjiNum(n % 10000) : '')
  return n ? [[1000, '千'], [100, '百'], [10, '十'], [1, '']].map(([u, c]) => { const d = Math.floor(n / (u as number)) % 10; return d ? (d > 1 || u === 1 ? D[d] : '') + c : '' }).join('') : D[0]
}
const clean = (s: string) => toHira(s.normalize('NFKC')).replace(/づ/g, 'ず').replace(/ぢ/g, 'じ').replace(/を/g, 'お').replace(/[^ぁ-ゖーa-z0-9]/gi, '')
export type Verdict = { heard: string; rate: number; bits: { j: string; ok: boolean }[] }
/** 對照想說的話,哪幾個假名有對上(最長共同順序) */
function match(a: string, b: string): boolean[] {
  const t = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1])
  const hit = new Array<boolean>(a.length).fill(false)
  for (let i = 0, j = 0; i < a.length && j < b.length;) if (a[i] === b[j]) { hit[i] = true; i++; j++ } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++
  return hit
}
/** 比的是唸法不是漢字;只看手機聽不聽得懂,不是發音分數 */
export function judge(j: string, texts: string[], read: (t: string) => string): Verdict {
  const parts = j.split(' '), want = parts.map(p => clean(reading(p)))
  let best: Verdict = { heard: '', rate: -1, bits: [] }
  for (const t of texts) {
    const same = t.replace(/[\s、。？！?!]/g, '') === surface(j).replace(/[、。？！?!]/g, ''), got = same ? want.join('') : clean(read(t)), hit = match(want.join(''), got)
    // 多說了很多別的字也要扣
    const rate = hit.filter(Boolean).length / Math.max(want.join('').length, got.length, 1)
    if (rate <= best.rate) continue
    let at = 0
    best = { heard: t, rate, bits: parts.map((p, i) => { const h = hit.slice(at, (at += want[i].length)); return { j: p, ok: h.filter(Boolean).length >= h.length * 0.7 } }) }
  }
  return best
}
export async function check(j: string, texts: string[]): Promise<Verdict> {
  await loadAnalyzer()
  return judge(j, texts, t => analyzeLine(t.replace(/(\d),(?=\d)/g, '$1').replace(/\d+/g, n => kanjiNum(+n))).map(p => reading(p.ruby)).join(''))
}
