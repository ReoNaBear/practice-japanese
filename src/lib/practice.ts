import { ver, type Item, type Lesson, type Line } from './course'
import { shuffle, type Q } from '../ui/Quiz'
import { fakes, kanaOf, kanjiWords, nearKanji, swaps } from './kanji'
import { surface } from './kana'

export type Cloze = { kind: 'g' | 'w'; q: string; ans: string; no: string[]; z: string; why: string; a: string }
export type Opt = { j: string; z: string }
export type Text = { id: string; kind: 'r' | 'l'; title: string; lines: Line[]; q: Item; ans: Opt; no: Opt[] }
export type Pack = { cloze: Cloze[]; texts: Text[]; words: Item[]; alt: Record<string, string[]> }

let pack: Promise<Pack> | null = null
/** 題目和 N5、N4 單字,用到才下載 */
export const loadPack = (): Promise<Pack> => (pack ??= (async () => {
  const [r, ...ls] = await Promise.all([fetch(`./data/practice.json?v=${ver}`), ...[5, 4].map(n => fetch(`./data/vocab/n${n}.json?v=${ver}`))])
  if (![r, ...ls].every(x => x.ok)) throw new Error('題目下載失敗')
  const p = (await r.json()) as Omit<Pack, 'words'>, sets = (await Promise.all(ls.map(x => x.json() as Promise<Lesson[]>))).flat()
  return { ...p, words: kanjiWords(sets.flatMap(l => l.words)) }
})().catch(e => { pack = null; throw e }))

/** 看漢字選唸法:像的不夠三個時,用別的字的唸法補 */
export function readQ(w: Item, words: Item[], alt: Pack['alt'] = {}): Q {
  const no = alt[surface(w.j)] ?? [], one = !/[一-龯々]{2}/.test(surface(w.j)), f = shuffle(fakes(w.j, no)).slice(0, one ? 1 : 3)
  return { key: 'w:' + w.j, type: 'read', item: w, ans: kanaOf(w.j), pool: f.length < 3 ? [...new Set([...f, ...swaps(w.j, words, no)])].slice(0, 3) : f }
}
export const lookQ = (w: Item, words: Item[]): Q => ({ key: 'w:' + w.j, type: 'look', item: w, ans: surface(w.j), pool: nearKanji(w, words) })
export const fillQ = (c: Cloze): Q => ({ key: 'f:' + c.q, type: 'fill', item: { j: c.q.replace('___', c.ans), z: c.z, a: c.a }, ans: c.ans, blank: c.q, why: c.why, pool: c.no })
/** 學過的字排前面,但留四題給新的字 */
export function pickWords(words: Item[], known: (w: Item) => boolean, n = 10): Item[] {
  const xs = shuffle(words), old = xs.filter(known).slice(0, n - 4)
  return shuffle([...old, ...xs.filter(w => !old.includes(w)).slice(0, n - old.length)])
}

/** 模擬考的一題 */
export type PQ = { sec: number; q: Q; text?: Text; opts: string[]; ans: string }
export const SECS: { name: string; min: number; tip: string }[] = [
  { name: '文字和單字', min: 12, tip: '漢字怎麼唸、怎麼寫，還有哪個單字最合適，一共 20 題。' },
  { name: '文法和閱讀', min: 20, tip: '12 題文法填空，再看 5 篇短文，一篇一題。' },
  { name: '聽力', min: 12, tip: '6 段對話。先聽題目，再聽對話，最後選答案。每段最多聽兩次。' },
]
export function mock(p: Pack): PQ[] {
  const ws = shuffle(p.words), of = (k: Cloze['kind'], n: number) => shuffle(p.cloze.filter(c => c.kind === k)).slice(0, n).map(fillQ), tx = (k: Text['kind'], n: number) => shuffle(p.texts.filter(t => t.kind === k)).slice(0, n)
  const put = (sec: number, qs: Q[]) => qs.map((q): PQ => ({ sec, q, ans: q.ans!, opts: shuffle([q.ans!, ...q.pool]) }))
  const txt = (sec: number, ts: Text[]) => ts.map((t): PQ => ({ sec, text: t, q: { key: 't:' + t.id, type: 'fill', item: t.q, pool: [] }, ans: t.ans.j, opts: shuffle([t.ans, ...t.no].map(o => o.j)) }))
  return [...put(0, [...ws.slice(0, 7).map(w => readQ(w, p.words, p.alt)), ...ws.slice(7, 12).map(w => lookQ(w, p.words)), ...of('w', 8)]), ...put(1, of('g', 12)), ...txt(1, tx('r', 5)), ...txt(2, tx('l', 6))]
}
/** 各科答對的比例 */
export const score = (qs: PQ[], got: (string | undefined)[]) => SECS.map((_, s) => { const xs = qs.map((q, i) => [q, got[i]] as const).filter(([q]) => q.sec === s); return [xs.filter(([q, g]) => g === q.ans).length, xs.length] as [number, number] })
