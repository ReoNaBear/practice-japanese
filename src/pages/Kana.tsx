import { useState } from 'react'
import { stages, strokes } from '../lib/course'
import { ORIGIN, romaji, toHira, toKata } from '../lib/kana'
import { kanaQ, playKana, Quiz, romaQ, shuffle, type Q } from '../ui/Quiz'
import { get, practice } from '../lib/store'
import { WritePad } from '../ui/WritePad'
import { go, Head } from '../ui/bits'

const ROWS = ['あいうえお', 'かきくけこ', 'さしすせそ', 'たちつてと', 'なにぬねの', 'はひふへほ', 'まみむめも', 'や　ゆ　よ', 'らりるれろ', 'わ　　　を', 'ん　　　　']
const DAKU = ['がぎぐげご', 'ざじずぜぞ', 'だぢづでど', 'ばびぶべぼ', 'ぱぴぷぺぽ']
const YOON = stages[0].lessons.filter(l => l.title.includes('拗音')).flatMap(l => l.kana!)
export function KanaPage({ kata }: { kata: boolean }) {
  const [kt, setKt] = useState(kata)
  const [sel, setSel] = useState('')
  const cv = (c: string) => (kt ? toKata(c) : c)
  const tap = (c: string) => { setSel(c); playKana(c) }
  const cell = (c: string, i: number) => (c === '　' ? <span key={i} /> : <button key={i} className={'cell ' + (sel === cv(c) ? 'on' : '')} onClick={() => tap(cv(c))}><span lang="ja">{cv(c)}</span><small>{romaji(c)}</small></button>)
  const writable = sel && [...sel].length === 1 && strokes[sel]
  return <main><Head title="五十音" />
    <div className="seg" role="group" aria-label="種類"><button aria-pressed={!kt} onClick={() => { setKt(false); setSel(sel && toHira(sel)) }}>平假名</button><button aria-pressed={kt} onClick={() => { setKt(true); setSel(sel && toKata(sel)) }}>片假名</button></div>
    <p className="muted">點一個字聽聲音，再按「練習寫」就能動手寫。</p>
    <button className="item nav" onClick={() => go('kanatest')}><span className="grow"><b>五十音小考</b><br /><span className="muted small">聽聲音選字、看字選唸法</span></span></button>
    <div className="grid">{[...ROWS.join('')].map(cell)}</div>
    <details><summary>加點和加圈（濁音、半濁音）</summary><div className="grid">{[...DAKU.join('')].map(cell)}</div></details>
    <details><summary>兩個字合起來（拗音）</summary><div className="grid three">{YOON.map(cell)}</div></details>
    {sel && <div className="sheet above" role="status"><div className="row" style={{ display: 'flex' }}><span lang="ja" style={{ fontSize: '2.8rem', lineHeight: 1.2 }}>{sel}</span><div className="grow" style={{ flexBasis: '4rem' }}><b style={{ fontSize: '1.2rem' }}>{romaji(sel)}</b>{ORIGIN[sel] && <p className="muted small">來自「{ORIGIN[sel]}」</p>}</div>{writable && <button className="btn" onClick={() => go('write/' + sel)}>練習寫</button>}</div></div>}
  </main>
}
const ALL = [...ROWS.join('').replace(/　/g, ''), ...DAKU.join('')]
/** 單獨練寫一個字,可以前後換字 */
export function WritePage({ ch }: { ch: string }) {
  const kt = toHira(ch) !== ch, i = ALL.indexOf(toHira(ch))
  const to = (n: number) => { const c = kt ? toKata(ALL[n]) : ALL[n]; go('write/' + c); playKana(c) }
  if (i < 0 || !strokes[ch]) return <main><Head title="找不到這個字" back={() => go('kana')} /></main>
  return <main><Head title={`練習寫　${ch}　${romaji(ch)}`} back={() => go('kana' + (kt ? '/k' : ''))} /><WritePad ch={ch} />
    <div className="row"><button className="btn plain grow" disabled={!i} onClick={() => to(i - 1)}>上一個字</button><button className="btn plain grow" onClick={() => playKana(ch)}>🔊 聽</button><button className="btn plain grow" disabled={i === ALL.length - 1} onClick={() => to(i + 1)}>下一個字</button></div></main>
}

/** 長得像、容易看錯的字,優先拿來當錯的選項 */
const ALIKE = ['さきちら', 'ぬめね', 'ねれわ', 'るろ', 'はほけ', 'いりこ', 'あおめ', 'うつらえ', 'くへし', 'たにな', 'まもほ', 'シツンソノ', 'クタケワ', 'ウワフラ', 'コユロヨ', 'スヌマ', 'アマムヤ', 'チテラ', 'ナメオ', 'ルレハ', 'セヒサ', 'エニ', 'カヤキ', 'がかざ', 'ばぱは', 'びぴひ', 'ぶぷふ', 'べぺへ', 'ぼぽほ', 'バパハ', 'ビピヒ', 'ブプフ', 'ベペヘ', 'ボポホ', 'ジヅヂ']
const BASE = [...ROWS.join('').replace(/　/g, '')], VOICED = [...DAKU.join('')]
export type Range = 'mine' | 'base' | 'voiced' | 'yoon'
export type Script = 'h' | 'k' | 'both'
export function kanaPool(script: Script, range: Range, cards: Record<string, unknown> = get().cards): string[] {
  const xs = range === 'base' ? BASE : range === 'voiced' ? VOICED : range === 'yoon' ? YOON : [...BASE, ...VOICED, ...YOON]
  const all = [...(script === 'k' ? [] : xs), ...(script === 'h' ? [] : xs.map(toKata))]
  return range === 'mine' ? all.filter(c => 'k:' + c in cards) : all
}
export function kanaTest(pool: string[], n: number): Q[] {
  return shuffle(pool).slice(0, n).map((c, i) => {
    const kt = toHira(c) !== c, all = (c.length > 1 ? YOON : [...BASE, ...VOICED]).map(x => (kt ? toKata(x) : x)), like = shuffle(all.filter(x => x !== c && ALIKE.some(g => g.includes(x) && g.includes(c)))).slice(0, 2)
    // 同音的字最後會拿掉,所以多準備幾個
    const near = [...like, ...shuffle(all.filter(x => x !== c && !like.includes(x) && !/[をヲぢヂづヅおオじジずズ]/.test(x))).slice(0, 3 - like.length + (like.some(x => /[をヲぢヂづヅおオじジずズ]/.test(x)) ? 2 : 0))]
    return i % 2 ? kanaQ(c, near) : romaQ(c, near)
  })
}
export function KanaTest() {
  const learned = (s: Script) => kanaPool(s, 'mine').length
  const [script, setScript] = useState<Script>(() => (learned('k') ? (learned('h') ? 'both' : 'k') : 'h')), [range, setRange] = useState<Range>(() => (learned('both') >= 5 ? 'mine' : 'base')), [n, setN] = useState(20)
  const [qs, setQs] = useState<Q[]>([]), [r, setR] = useState<number | null>(null), [bad, setBad] = useState<string[]>([])
  const pool = kanaPool(script, range)
  const start = (from = pool) => { setBad([]); setR(null); setQs(kanaTest(from, n)); scrollTo(0, 0) }
  const seg = <T,>(label: string, xs: [T, string][], v: T, set: (x: T) => void) => <div><h2>{label}</h2><div className="seg" role="group" aria-label={label} style={xs.length > 3 ? { display: 'grid', gridTemplateColumns: '1fr 1fr' } : undefined}>{xs.map(([k, t]) => <button key={t} aria-pressed={v === k} onClick={() => set(k)}>{t}</button>)}</div></div>
  if (r !== null) return <main><Head title="五十音小考" back={() => go('kana')} /><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>{bad.length ? '🍀' : '🌸'}</div><h1>{qs.length} 題裡第一次就答對 {r} 題</h1><p>{bad.length ? '下面這幾個再看一下，點一下可以練寫。' : '全部都認得，好厲害！'}</p></div>
    {bad.length > 0 && <div className="grid three">{bad.map(c => <button key={c} className="cell" onClick={() => { playKana(c); if (strokes[c]) go('write/' + c) }}><span lang="ja">{c}</span><small>{romaji(c)}</small></button>)}</div>}
    {bad.length > 0 && <button className="btn main" onClick={() => start(bad)}>再考這 {bad.length} 個字</button>}<button className={bad.length ? 'btn plain' : 'btn main'} onClick={() => { setQs([]); setR(null) }}>重新選範圍</button></main>
  if (qs.length) return <main><Head title="五十音小考" back={() => setQs([])} /><Quiz key={qs.map(q => q.key).join()} qs={qs} onAnswer={(k, ok) => { practice(k, ok); if (!ok) setBad(b => [...b, k.slice(2)]) }} onDone={setR} /></main>
  return <main><Head title="五十音小考" back={() => go('kana')} /><p className="muted">一半聽聲音選字，一半看字選唸法。</p>
    <div className="card">{seg<Script>('考哪一種', [['h', '平假名'], ['k', '片假名'], ['both', '混著考']], script, setScript)}
      {seg<Range>('範圍', [['mine', '學過的'], ['base', '基本 46 個'], ['voiced', '加點加圈'], ['yoon', '兩個字合起來']], range, setRange)}
      {seg<number>('題數', [[10, '10 題'], [20, '20 題'], [999, '全部']], n, setN)}
      {pool.length ? <p className="muted">這次考 {Math.min(n, pool.length)} 題。</p> : <p className="note">這個範圍還沒學過，先選「基本 46 個」試試看也可以。</p>}
      <button className="btn main" disabled={!pool.length} onClick={() => start()}>開始</button></div></main>
}
