import { hasKanji, parseRuby, reading, surface } from './kana'
import type { Item } from './course'

const V = 'か が き ぎ く ぐ け げ こ ご さ ざ し じ す ず せ ぜ そ ぞ た だ て で と ど は ば ひ び ふ ぶ へ べ ほ ぼ'.split(' ')
const flip = (c: string) => { const i = V.indexOf(c); return i < 0 ? '' : V[i ^ 1] }
/** 會有長音的假名;拿掉長音時多看幾個,加長音只加在最容易搞混的 */
const LONG = /[おこごそぞとどのほぼぽもよろょくぐすずつぬふぶぷむゆるゅ]/, ADD = /[こごそとどほぼもよろょゅ]/
export const kanaOf = (w: string) => reading(w).replace(/ /g, '')
/** 做出很像、但是錯的唸法:清濁音、長短音、促音,都是最容易記錯的地方 */
export function fakes(w: string, alt: string[] = []): string[] {
  const gs = parseRuby(w.replace(/ /g, '')), out = new Set<string>(), real = kanaOf(w)
  gs.forEach((g, n) => {
    if (!g.r) return
    const r = g.r, many = g.t.length > 1, put = (i: number, len: number, x: string) => { const y = r.slice(0, i) + x + r.slice(i + len); if (y) out.add(gs.map((k, m) => (m === n ? y : k.r ?? k.t)).join('')) }
    ;[...r].forEach((c, i) => {
      const p = r[i - 1] ?? '', q = r[i + 1] ?? ''
      if (flip(c)) put(i, 1, flip(c))
      if (c === 'っ' || (c === 'う' && LONG.test(p))) put(i, 1, '')
      if (many && ADD.test(c) && r.length > 1 && !/[うゃゅょ]/.test(q)) put(i, 1, c + 'う')
      if (c === 'ゅ' || c === 'ゃ') put(i, 1, 'ょ')
      if (c === 'ょ') put(i, 1, 'ゅ')
      if (many && q && p && /[かきくけこさしすせそたちつてと]/.test(c) && !/[っんう]/.test(p)) put(i, 1, 'っ' + c)
    })
  })
  return [...out].filter(x => x !== real && !alt.includes(x))
}
/** 把漢字的唸法換成別的字的唸法,送假名不變:慣[な]れる → はれる、くれる */
export function swaps(w: string, words: Item[], alt: string[] = []): string[] {
  const gs = parseRuby(w.replace(/ /g, '')), k = gs.findIndex(g => g.r), end = gs.slice(k + 1).map(g => g.r ?? g.t).join(''), real = kanaOf(w)
  const rank = new Map<string, number>()
  for (const x of words) {
    const hs = face(x).g, h = hs[0]
    if (!h?.r || h.t.length !== gs[k].t.length || Math.abs(h.r.length - gs[k].r!.length) > 1) continue
    const y = gs.map((g, i) => (i === k ? h.r! : g.r ?? g.t)).join('')
    if (y !== real && !alt.includes(y)) rank.set(y, Math.max(rank.get(y) ?? 0, (end && hs.slice(1).map(g => g.r ?? g.t).join('') === end ? 2 : 0) + (h.r.length === gs[k].r!.length ? 1 : 0) + Math.random()))
  }
  return [...rank].sort((a, b) => b[1] - a[1]).map(x => x[0])
}
/** 適合練漢字的字:有漢字、不是整句片語 */
export const kanjiWords = (ws: Item[]) => ws.filter(w => { const s = surface(w.j); return hasKanji(s) && s.length <= 6 && !/[〜を（]/.test(s) && !w.j.includes(' ') })
type Face = { s: string; r: string; k: boolean; g: ReturnType<typeof parseRuby> }
const faces = new WeakMap<Item, Face>()
/** 拆好的寫法和唸法記起來,一次要比一千多個字 */
function face(w: Item): Face {
  let f = faces.get(w)
  if (!f) { const s = surface(w.j); faces.set(w, (f = { s, r: reading(w.j), k: hasKanji(s), g: parseRuby(w.j) })) }
  return f
}
/** 選寫法時的錯誤選項:有相同漢字、長得像的優先;同音的不能放 */
export function nearKanji(w: Item, pool: Item[]): string[] {
  const { s, r } = face(w), ks = [...s].filter(hasKanji), end = s.at(-1)!
  const pt = (x: string) => (ks.some(k => x.includes(k)) ? 4 : 0) + (x.length === s.length ? 2 : 0) + (!hasKanji(end) && x.at(-1) === end ? 2 : 0) + Math.random()
  return [...new Set(pool.map(face).filter(x => x.r !== r && x.s !== s && x.k).map(x => x.s))].map(x => [pt(x), x] as const).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1])
}
