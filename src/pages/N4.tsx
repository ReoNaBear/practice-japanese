import { useEffect, useRef, useState } from 'react'
import { playAll, stop } from '../lib/audio'
import { practice, put, get, today, useStore } from '../lib/store'
import { reading, surface } from '../lib/kana'
import { fillQ, loadPack, lookQ, mock, pickWords, readQ, score, SECS, type Pack, type PQ, type Text } from '../lib/practice'
import { Bar, go, Head, Jp, playItem } from '../ui/bits'
import { Blank, Quiz, shuffle, type Q } from '../ui/Quiz'

/** 題目準備好才顯示;沒有網路時可以再試 */
function Ready({ title, children }: { title: string; children: (p: Pack) => React.ReactNode }) {
  const [p, setP] = useState<Pack | null>(null), [bad, setBad] = useState(false)
  const load = () => { setBad(false); loadPack().then(setP, () => setBad(true)) }
  useEffect(load, [])
  if (p) return <>{children(p)}</>
  return <main><Head title={title} back={() => history.back()} />{bad ? <div className="note warn" role="alert"><p>題目沒有下載成功，請確認網路後再試一次。</p><button className="btn" onClick={load}>再試一次</button></div> : <p className="note" role="status">正在準備題目…</p>}</main>
}
const Row = ({ to, t, d, tag }: { to: string; t: string; d?: string; tag?: string }) => <button className="item nav" onClick={() => go(to)}><span className="grow"><b>{t}</b>{d && <><br /><span className="muted small">{d}</span></>}</span>{tag && <span className="tag">{tag}</span>}</button>

export function N4Home() {
  const s = useStore(), best = Math.max(0, ...s.mocks.map(m => pct(m.s)))
  return <Ready title="N4 練習">{p => <main><Head title="N4 練習" back={() => history.back()} /><p className="muted">每種大約 5 分鐘，挑一種就好。題目都是自己出的，考的方向和 N4 一樣。</p>
    <Row to="n4d/read" t="看漢字，選唸法" d="漢字上面不標唸法，和考試一樣" />
    <Row to="n4d/look" t="看假名，選漢字" d="分清楚長得很像的字" />
    <Row to="n4d/g" t="文法填空" d="答完會說明為什麼" />
    <Row to="n4d/w" t="單字填空" d="看前後文，選最合適的字" />
    {(['r', 'l'] as const).map(k => { const ts = p.texts.filter(t => t.kind === k); return <details key={k} className="card"><summary>{k === 'r' ? '看短文' : '聽對話'}（{ts.filter(t => 't:' + t.id in s.done).length}/{ts.length}）</summary><p className="muted">{k === 'r' ? '看完短短幾句，回答一個問題。' : '先聽，不看字。答完再看對話內容。'}</p><div className="opts">{ts.map((t, i) => <Row key={t.id} to={'text/' + t.id} t={`${i + 1}．${t.title}`} tag={'t:' + t.id in s.done ? '答對過' : undefined} />)}</div></details> })}
    <Row to="mock" t="N4 模擬考" d={s.mocks.length ? `考過 ${s.mocks.length} 次，最好答對 ${best}%` : '計時，大約 45 分鐘，中間可以休息'} />
  </main>}</Ready>
}
const NAMES: Record<string, string> = { read: '看漢字，選唸法', look: '看假名，選漢字', g: '文法填空', w: '單字填空' }
const make = (id: string, p: Pack): Q[] => {
  if (id === 'g' || id === 'w') return shuffle(p.cloze.filter(c => c.kind === id)).slice(0, 10).map(fillQ)
  const ws = pickWords(p.words, w => 'w:' + w.j in get().cards)
  return ws.map(w => (id === 'read' ? readQ(w, p.words, p.alt) : lookQ(w, p.words)))
}
export function N4Drill({ id }: { id: string }) {
  if (!NAMES[id]) return <main><Head title="找不到這個練習" back={() => go('n4')} /></main>
  return <Ready title={NAMES[id]}>{p => <DrillRun id={id} p={p} />}</Ready>
}
function DrillRun({ id, p }: { id: string; p: Pack }) {
  const [qs, setQs] = useState(() => make(id, p)), [r, setR] = useState<number | null>(null)
  if (r !== null) return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🍀</div><h1>練習完成</h1><p>{qs.length} 題裡第一次就答對 {r} 題。</p><button className="btn main" onClick={() => { setQs(make(id, p)); setR(null) }}>再練一次</button><button className="btn plain" onClick={() => history.back()}>回上一頁</button></div></main>
  return <main><Head title={NAMES[id]} back={() => history.back()} /><Quiz qs={qs} onAnswer={practice} onDone={setR} /></main>
}

const WHO: Record<string, string> = { 男: '男生', 女: '女生' }
/** 題目 → 對話 → 再唸一次題目 */
function useTalk(t: Text) {
  const [on, setOn] = useState(false), off = useRef<(() => void) | null>(null)
  const halt = () => { off.current?.(); off.current = null; setOn(false) }
  useEffect(() => halt, [])
  const start = () => { halt(); setOn(true); off.current = playAll([t.q, ...t.lines, t.q].map(x => ({ a: x.a, text: surface(x.j) })), i => { if (i < 0) setOn(false) }) }
  return { on, start, halt }
}
function Script({ t, zh }: { t: Text; zh: boolean }) {
  return <>{t.lines.map((x, i) => <button key={i} className={t.kind === 'l' ? `say ${x.who === '女' ? 'me' : 'other'}` : 'line hear'} onClick={() => playItem(x)}>{x.who && <><span className="muted small">{WHO[x.who]}</span><br /></>}<Jp s={x.j} cls="jp mid" />{zh && <div>{x.z}</div>}</button>)}</>
}
/** 短文只看不點,和考卷一樣 */
const Paper = ({ t }: { t: Text }) => <div>{t.lines.map((x, i) => <p key={i}><Jp s={x.j} cls="jp mid" /></p>)}</div>

export function TextPage({ id }: { id: string }) {
  return <Ready title={id[0] === 'l' ? '聽對話' : '看短文'}>{p => { const t = p.texts.find(x => x.id === id); return t ? <TextRun t={t} next={p.texts.filter(x => x.kind === t.kind)[p.texts.filter(x => x.kind === t.kind).indexOf(t) + 1]} /> : <main><Head title="找不到這一篇" back={() => go('n4')} /></main> }}</Ready>
}
function TextRun({ t, next }: { t: Text; next?: Text }) {
  const [opts] = useState(() => shuffle([t.ans, ...t.no])), [got, setGot] = useState(''), talk = useTalk(t), ok = got === t.ans.j
  const settle = (j: string) => { talk.halt(); stop(); setGot(j); if (j === t.ans.j) put({ done: { ...get().done, ['t:' + t.id]: get().done['t:' + t.id] ?? today() } }) }
  return <main data-text={t.id} data-answer={surface(t.ans.j)}><Head title={t.title} back={() => go('n4')} />
    <div className="card">{t.kind === 'l' ? <><p className="muted">先聽題目，再聽對話，最後會再唸一次題目。可以多聽幾次。</p><button className="btn main" onClick={talk.on ? talk.halt : talk.start}>{talk.on ? '停止' : '🔊 開始聽'}</button></> : <><p className="muted">{got ? '點一行可以聽。' : '慢慢看，不懂的字先跳過，抓到大意就好。'}</p>{!got && <Paper t={t} />}</>}
      {got && <Script t={t} zh />}</div>
    <div className="card"><Jp s={t.q.j} cls="jp mid" />{got && <p>{t.q.z}</p>}
      <div className="opts">{opts.map(o => <button key={o.j} disabled={!!got} className={`opt ${got && o === t.ans ? 'good' : got === o.j ? 'miss' : ''}`} onClick={() => settle(o.j)}><Jp s={o.j} cls="jp mid" />{got && <div>{o.z}</div>}</button>)}</div>
      {got && <div className={'note ' + (ok ? 'good' : 'warn')} role="status">{ok ? '答對了！' : '沒關係，對照上面的中文，再看一次就懂了。'}</div>}</div>
    {got && <><button className="btn main" onClick={() => go(next ? 'text/' + next.id : 'n4')}>{next ? '下一篇' : '回 N4 練習'}</button>{next && <button className="btn plain" onClick={() => go('n4')}>回 N4 練習</button>}</>}
  </main>
}

const pct = (s: [number, number][]) => Math.round((s.reduce((a, x) => a + x[0], 0) / Math.max(1, s.reduce((a, x) => a + x[1], 0))) * 100)
const clock = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`
export function MockExam() { return <Ready title="N4 模擬考">{p => <MockRun p={p} />}</Ready> }
function MockRun({ p }: { p: Pack }) {
  const [qs, setQs] = useState(() => mock(p))
  const [got, setGot] = useState<(string | undefined)[]>([])
  const [sec, setSec] = useState(0), [on, setOn] = useState(false), [i, setI] = useState(0), [left, setLeft] = useState(0), [ask, setAsk] = useState(false), [end, setEnd] = useState(false)
  const heard = useRef<Record<string, number>>({}), of = (s: number) => qs.map((q, k) => [q, k] as const).filter(([q]) => q.sec === s).map(x => x[1]), mine = of(sec), empty = mine.filter(k => got[k] === undefined).length
  const finish = () => {
    stop(); setOn(false); setAsk(false); scrollTo(0, 0)
    if (sec < SECS.length - 1) return setSec(sec + 1)
    setEnd(true); put({ mocks: [...get().mocks, { d: today(), s: score(qs, got) }].slice(-20) })
  }
  const fin = useRef(finish); fin.current = finish
  // 休息畫面出現或離開 App 時,時間先停住
  useEffect(() => { if (!on) return; const id = setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('.over')) setLeft(n => Math.max(0, n - 1)) }, 1000); return () => clearInterval(id) }, [on])
  useEffect(() => { if (on && left === 0) fin.current() }, [on, left])
  const move = (k: number) => { stop(); setI(k); scrollTo(0, 0) }
  if (end) return <Result qs={qs} got={got} again={() => { setQs(mock(p)); setGot([]); setSec(0); setEnd(false); heard.current = {} }} />
  if (!on) return <main><Head title="N4 模擬考" back={() => (sec ? setAsk(true) : go('n4'))} />
    {ask && <div className="note warn"><p>現在離開，這次的答案不會留下來。</p><div className="row"><button className="btn" onClick={() => go('n4')}>離開</button><button className="btn plain" onClick={() => setAsk(false)}>繼續考</button></div></div>}
    {sec > 0 ? <p className="note good">「{SECS[sec - 1].name}」考完了。喝口水、看看遠方，休息好再開始下一科。</p> : <div className="card"><p>一共三科，一科一科來，中間想休息多久都可以。</p><p className="muted">考試中不會說對錯，全部考完再一起看。題數比正式的考試少，時間也短一點。</p></div>}
    <div className="card"><h2>第 {sec + 1} 科：{SECS[sec].name}</h2><p>{SECS[sec].tip}</p><p className="muted">時間 {SECS[sec].min} 分鐘。</p><button className="btn main" onClick={() => { setLeft(SECS[sec].min * 60); setI(mine[0]); setOn(true); scrollTo(0, 0) }}>開始</button></div></main>
  const at = mine.indexOf(i), last = at === mine.length - 1
  return <main data-mock={sec} data-answer={surface(qs[i].ans)}><Head title={SECS[sec].name} right={<b role="timer" aria-label="剩下的時間" style={{ fontVariantNumeric: 'tabular-nums' }}>{clock(left)}</b>} />
    <Bar v={(at + 1) / mine.length} /><p className="muted">第 {at + 1} 題，共 {mine.length} 題{left <= 120 && '。剩下不到兩分鐘，不會的先猜一個'}</p>
    <Ask key={i} x={qs[i]} got={got[i]} pick={o => { const g = [...got]; g[i] = o; setGot(g) }} heard={heard.current} />
    <div className="row nowrap">{at > 0 && <button className="btn plain" onClick={() => move(mine[at - 1])}>上一題</button>}<button className="btn main" onClick={() => (last ? empty ? setAsk(true) : finish() : move(mine[at + 1]))}>{last ? '交卷' : '下一題'}</button></div>
    {ask && <div className="note warn" role="alert"><p>還有 {empty} 題沒有選。猜一個也可能會對喔。</p><div className="row"><button className="btn" onClick={() => { setAsk(false); move(mine.find(k => got[k] === undefined) ?? i) }}>回去選</button><button className="btn plain" onClick={finish}>直接交卷</button></div></div>}
  </main>
}
function Prompt({ x, fill }: { x: PQ; fill?: string }) {
  const { q } = x
  if (x.text) return <Jp s={x.text.q.j} cls="jp mid" />
  if (q.type === 'read') return <span lang="ja" className="jp big">{surface(q.item!.j)}</span>
  if (q.type === 'look') return <div><span lang="ja" className="jp big">{reading(q.item!.j)}</span><p>{q.item!.z}</p></div>
  return <Blank s={q.blank!} fill={fill} />
}
function Ask({ x, got, pick, heard }: { x: PQ; got?: string; pick: (o: string) => void; heard: Record<string, number> }) {
  return <div className="card">{x.text?.kind === 'r' && <Paper t={x.text} />}{x.text?.kind === 'l' && <Twice t={x.text} heard={heard} />}
    {!x.text && <p className="muted">{x.q.type === 'read' ? '這個字怎麼唸？' : x.q.type === 'look' ? '漢字怎麼寫？' : '空格裡要放哪一個？'}</p>}
    <Prompt x={x} />
    <div className="opts">{x.opts.map(o => <button key={o} className={'opt ' + (got === o ? 'on' : '')} aria-pressed={got === o} onClick={() => pick(o)}><Jp s={o} cls="jp mid" /></button>)}</div></div>
}
function Twice({ t, heard }: { t: Text; heard: Record<string, number> }) {
  const talk = useTalk(t), n = heard[t.id] ?? 0
  return <button className="btn main" disabled={talk.on || n >= 2} onClick={() => { heard[t.id] = n + 1; talk.start() }}>{talk.on ? '播放中…' : n === 0 ? '🔊 開始聽' : n === 1 ? '🔊 再聽一次（最後一次）' : '已經聽兩次了'}</button>
}
function Result({ qs, got, again }: { qs: PQ[]; got: (string | undefined)[]; again: () => void }) {
  const s = score(qs, got), all = pct(s), low = SECS.map((x, k) => [x.name, s[k][0] / s[k][1]] as const).sort((a, b) => a[1] - b[1])[0]
  const bad = qs.map((q, k) => [q, got[k]] as const).filter(([q, g]) => q.ans !== g)
  return <main><Head title="N4 模擬考結果" back={() => go('n4')} />
    <div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>{all >= 75 ? '🌸' : '🍀'}</div><h1>答對 {all}%</h1><p>{all >= 75 ? '很穩！照這樣繼續，可以找正式的考古題來試試。' : all >= 60 ? '快到了，再把比較弱的地方補一補。' : '能把整份考完就很厲害了，慢慢來，下次一定更好。'}</p></div>
    <div className="card">{SECS.map((x, k) => <div key={k}><p><b>{x.name}</b>　{s[k][1]} 題對 {s[k][0]} 題</p><Bar v={s[k][0] / s[k][1]} /></div>)}<p>接下來可以多練「{low[0]}」。</p><p className="muted small">這是自己出的題目，只能當參考，不代表正式考試的分數。</p></div>
    {bad.length > 0 && <><h2>一起看看沒答對的 {bad.length} 題</h2>{bad.map(([x, g]) => <div key={x.q.key + x.sec + x.q.type} className="card">
      <Prompt x={x} fill={x.ans} />{x.text && <details><summary>{x.text.kind === 'l' ? '看對話內容' : '再看一次短文'}</summary><Script t={x.text} zh /></details>}
      <p className="note good">正確答案：<Jp s={x.ans} cls="jp mid" />{!x.text && x.q.type !== 'fill' && `　${x.q.item!.z}`}</p>
      <p className="muted">{g ? <>你選的是：<Jp s={g} /></> : '這題沒有選'}</p>{x.q.why && <p>{x.q.item!.z}<br />{x.q.why}</p>}
      {!x.text && <button className="btn plain" onClick={() => playItem(x.q.item!)}>🔊 聽聽看</button>}</div>)}</>}
    <button className="btn main" onClick={() => go('n4')}>回 N4 練習</button><button className="btn plain" onClick={again}>再考一次</button></main>
}
