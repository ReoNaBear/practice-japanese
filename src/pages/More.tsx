import { useEffect, useState } from 'react'
import { lessons, prices, signs, stages, type Item } from '../lib/course'
import { get, practice, useStore, weakKeys } from '../lib/store'
import { reading, surface, toHira } from '../lib/kana'
import { go, Head, Jp, Listen, Roma } from '../ui/bits'
import { Speak } from '../ui/Speak'
import { canHear } from '../lib/speech'
import { stop } from '../lib/audio'
import { kanaQ, overlap, Quiz, shuffle, wordQ, type Q } from '../ui/Quiz'
import { cardItem } from './Learn'

/** 聽力:學過的句子優先,不夠時用最基本的旅行會話補 */
function hearing(): Q[] {
  const done = get().done, of = (ls: typeof lessons) => ls.flatMap(l => [...l.sents, ...(l.talk ?? [])])
  const mine = of(lessons.filter(l => l.id in done)), base = of(stages.filter(s => s.id === 'li').flatMap(s => s.lessons.slice(0, 12)))
  const uniq = (xs: Item[]) => [...new Map(xs.map(x => [x.j, x])).values()]
  const from = uniq([...shuffle(uniq(mine)), ...(mine.length < 20 ? shuffle(base) : [])]).slice(0, 10)
  const all = uniq([...mine, ...base])
  return from.map(w => ({ key: 'h:' + w.j, type: 'hear', item: w, pool: all.filter(x => reading(x.j) !== reading(w.j) && !overlap(x.z, w.z)).map(x => x.z) }))
}
/** 錯誤選項挑聽起來像的:同一個範圍、有數字相同的 */
export function priceQs(level: number): Q[] {
  const g = prices[level]
  return shuffle(g).slice(0, 8).map(w => {
    const like = (n: number) => [...String(n)].filter((c, i) => c === String(w.n)[i]).length + (String(n).length === String(w.n).length ? 2 : 0)
    return { key: 'p:' + w.n, type: 'hear', item: w, pool: shuffle(g.filter(x => x !== w)).sort((a, b) => like(b.n) - like(a.n)).slice(0, 5).map(x => x.z) }
  })
}
const signQs = (): Q[] => shuffle(signs.filter(x => surface(x.j) !== x.z)).slice(0, 10).map(w => ({ key: 'g:' + w.j, type: 'sign', item: w, pool: signs.filter(x => !overlap(x.z, w.z)).map(x => x.z) }))
function weakQs(): Q[] {
  return weakKeys(get()).slice(0, 15).flatMap((k, i): Q[] => {
    if (k[0] === 'k') { const c = k.slice(2), kata = toHira(c) !== c; return [kanaQ(c, lessons.flatMap(l => l.kana ?? []).filter(x => (toHira(x) !== x) === kata && x.length === c.length))] }
    const w = cardItem(k); return w ? [wordQ(w, [], i)] : []
  })
}

export function More() {
  const n = weakKeys(useStore()).length
  const Row = ({ to, t, d }: { to: string; t: string; d: string }) => <button className="item nav" onClick={() => go(to)}><span className="grow"><b>{t}</b><br /><span className="muted small">{d}</span></span></button>
  return <main><Head title="多練一點" back={() => go('')} /><p className="muted">每種大約 5 分鐘，挑想練的就好。</p>
    <Row to="drill/hear" t="聽力練習" d="先聽日文，再選意思" />
    <Row to="drill/weak" t="常錯的字" d={n ? `有 ${n} 個字比較容易忘，一起多看幾次` : '目前沒有，很棒'} />
    <Row to="price" t="聽價錢" d="聽店員說多少錢" />
    <Row to="drill/sign" t="認招牌" d="看牌子，選意思" />
    <Row to="speak" t="開口說" d="說給手機聽，看它聽不聽得懂" />
    <Row to="kanatest" t="五十音小考" d="聽聲音選字、看字選唸法" />
    <Row to="n4" t="N4 練習和模擬考" d="漢字、文法填空、短文、聽對話" />
  </main>
}
/** 說的句子也從學過的範圍挑,剛開始學時用最基本的旅行會話 */
export function SpeakPage() {
  const [xs, setXs] = useState(sayings), [i, setI] = useState(0), [can, setCan] = useState<boolean | null>(null), w = xs[i]
  useEffect(() => { canHear().then(setCan) }, [])
  if (can === false) return <main><Head title="開口說" back={() => history.back()} /><p className="note">這台裝置沒有語音辨識。上課時可以按「錄下我唸的」，和示範比比看。</p></main>
  if (!w) return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🌸</div><h1>{xs.length} 句都練完了</h1><p>敢開口就很棒，越說越順。</p><button className="btn main" onClick={() => { setXs(sayings()); setI(0) }}>再練 {xs.length} 句</button><button className="btn plain" onClick={() => history.back()}>回上一頁</button></div></main>
  return <main><Head title="開口說" back={() => history.back()} /><p className="muted">第 {i + 1} 句，共 {xs.length} 句。先聽一次，再說給手機聽。</p>
    <div className="card center"><Jp s={w.j} cls="jp" /><Roma s={w.j} sent /><h2>{w.z}</h2><Listen w={w} /><Speak key={i} w={w} /></div>
    <button className="btn main" onClick={() => { stop(); setI(i + 1); scrollTo(0, 0) }}>{i + 1 < xs.length ? '下一句' : '完成'}</button>
    <p className="muted small">這裡只看手機聽不聽得懂，不是發音分數。說得對但手機聽錯也很常見。手機可能會把聲音傳到語音辨識服務，App 不會存下來。</p></main>
}
function sayings(): Item[] {
  const done = get().done, of = (ls: typeof lessons) => ls.flatMap(l => [...l.sents, ...(l.talk ?? []).filter(x => x.who === '我')]).filter(x => reading(x.j).length <= 24)
  const mine = shuffle(of(lessons.filter(l => l.id in done))), base = of(stages.filter(s => s.id === 'li').flatMap(s => s.lessons.slice(0, 6)))
  return [...new Map([...mine, ...(mine.length < 8 ? shuffle(base) : [])].map(x => [x.j, x])).values()].slice(0, 8)
}
export function Price() {
  return <main><Head title="聽價錢" back={() => history.back()} /><p className="muted">選一個範圍，從小的開始。</p>
    {['幾百日圓：便利商店', '幾千日圓：餐廳、藥妝', '幾萬日圓：飯店、買衣服'].map((t, i) => <button key={i} className="item nav" onClick={() => go('drill/price' + i)}><span className="grow"><b>{t}</b></span></button>)}</main>
}
const KINDS: Record<string, [string, () => Q[]]> = { hear: ['聽力練習', hearing], weak: ['常錯的字', weakQs], sign: ['認招牌', signQs], price0: ['聽價錢', () => priceQs(0)], price1: ['聽價錢', () => priceQs(1)], price2: ['聽價錢', () => priceQs(2)] }
export function Drill({ id }: { id: string }) {
  const k = KINDS[id]
  const [qs, setQs] = useState<Q[]>(() => k?.[1]() ?? [])
  const [r, setR] = useState<number | null>(null)
  if (!k) return <main><Head title="找不到這個練習" back={() => go('more')} /></main>
  if (!qs.length) return <main><Head title={k[0]} back={() => history.back()} /><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🌸</div><h1>目前沒有常錯的字</h1><p>同一個字答錯兩次以上，才會出現在這裡。</p></div></main>
  if (r !== null) return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🍀</div><h1>練習完成</h1><p>{qs.length} 題裡第一次就答對 {r} 題。</p><button className="btn main" onClick={() => { setQs(k[1]()); setR(null) }}>再練一次</button><button className="btn plain" onClick={() => history.back()}>回上一頁</button></div></main>
  return <main><Head title={k[0]} back={() => history.back()} /><Quiz qs={qs} onAnswer={id === 'weak' ? practice : undefined} onDone={setR} /></main>
}
