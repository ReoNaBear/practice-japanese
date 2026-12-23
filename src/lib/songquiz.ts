import { wordIndex, type Item } from './course'
import { hasJaVoice } from './audio'
import { hasKanji, reading } from './kana'
import { isKnown, type Piece } from './analyze'
import { overlap, shuffle, type Q } from '../ui/Quiz'

/** 字典的解釋常常很長,選項只留前面兩三個意思 */
export const shortZh = (z: string) => z.replace(/^[名動形副自他]·?\S*\s/, '').replace(/〈.*?〉|（.*?）|\(.*?\)/g, '').split(/[；;。]/)[0].split(/[，、,]/).map(x => x.trim()).filter(Boolean).slice(0, 2).join('、').slice(0, 16)
const like = (x: Item, w: Item) => reading(x.j) === reading(w.j) || overlap(x.z, w.z)
const TYPES = ['hear', 'mean', 'say'] as const
/** 一首歌的字出成小測驗:聽聲音、看字、看中文,有歌詞時再加填歌詞 */
export function songQs(lines: Piece[][], cards: Record<string, unknown>, voice = hasJaVoice()): Q[] {
  const seen = new Map<string, { w: Item; p: Piece; l: Piece[]; known: boolean }>()
  for (const l of lines) for (const p of l) {
    const z = p.word && p.zh ? shortZh(p.zh) : '', j = p.card?.replace(/ /g, '')
    // 太短的假名多半是「この、もう」這類字,沒辦法單獨考
    // 解釋是文法說明、或只切到半個字的,拿來考會搞混
    if (/[ぁ-ヶ]|量詞|總稱|形$/.test(z) || j?.startsWith('彷徨')) continue
    if (!z || !j || seen.has(j) || (!hasKanji(j) && reading(j).length < 3)) continue
    seen.set(j, { w: { j, z, a: wordIndex.get(p.card!)?.a ?? '' }, p, l, known: isKnown(p, cards) })
  }
  const all = [...seen.values()], xs = shuffle(all).sort((a, b) => +b.known - +a.known).slice(0, 8)
  return shuffle(xs).flatMap(({ w, p, l }, i): Q[] => {
    const others = all.filter(o => !like(o.w, w)), key = 'w:' + p.card
    if (others.length < 3) return []
    if (i % 4 === 3) {
      const at = l.indexOf(p), pool = [...new Set(others.map(o => o.p.ruby))].filter(r => reading(r) !== reading(p.ruby) && !l.some(q => q.ruby === r))
      if (pool.length >= 3) return [{ key, type: 'fill', item: { ...w, j: p.ruby }, ans: p.ruby, blank: l.map((q, k) => (k === at ? '___' : q.ruby)).join(''), pool, hint: w.z }]
    }
    const t = TYPES[i % 4 % 3], type = t === 'hear' && !w.a && !voice ? 'mean' : t
    return [{ key, type, item: w, pool: others.map(o => (type === 'say' ? o.w.j : o.w.z)) }]
  })
}
/** 沒貼歌詞也可以考介紹裡的字 */
export const packQs = (ws: Item[]): Q[] => shuffle(ws).slice(0, 8).map((w, i) => { const type = TYPES[i % 3]; return { key: 'w:' + w.j, type, item: w, pool: [...ws, ...shuffle([...wordIndex.values()]).slice(0, 12)].filter(x => !like(x, w)).map(x => (type === 'say' ? x.j : x.z)) } })
