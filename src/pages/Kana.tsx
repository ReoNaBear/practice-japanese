import { useState } from 'react'
import { stages, strokes } from '../lib/course'
import { ORIGIN, romaji, toHira, toKata } from '../lib/kana'
import { playKana } from '../ui/Quiz'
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
