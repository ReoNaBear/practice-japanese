import { useEffect, useMemo, useRef, useState } from 'react'
import { lessonById, lessons, loadVocab, PHASES, phaseLessons, phaseStages, strokes, vocab, wordIndex, type Item, type Lesson, type Line, type Phase } from '../lib/course'
import { answer, dueKeys, finishLesson, get, practice, put, today, useStore, weakKeys, type State } from '../lib/store'
import { ORIGIN, romaji, surface, toHira } from '../lib/kana'
import { playAll } from '../lib/audio'
import { Bar, go, Head, Jp, Listen, Pitch, playItem, Record, Roma } from '../ui/bits'
import { Speak } from '../ui/Speak'
import { native } from '../lib/native'
import { WritePad } from '../ui/WritePad'
import { kanaQ, orderQ, overlap, playKana, Quiz, romaQ, shuffle, wordQ, writeQ, type Q } from '../ui/Quiz'

export const nextLesson = (done: Record<string, number>) => lessons.find(l => !(l.id in done))

const phaseOf = (done: Record<string, number>): Phase => PHASES.find(p => phaseLessons(p).some(l => !(l.id in done))) ?? PHASES[PHASES.length - 1]
/** 這個階段還沒學的下一組主題單字 */
const nextSet = (p: Phase, done: Record<string, number>) => (p.level ? vocab[p.level] : []).find(v => !(v.id in done))

export function Home() {
  const s = useStore(), d = today()
  const due = dueKeys(s, d).length, next = nextLesson(s.done), ph = phaseOf(s.done), all = phaseLessons(ph), count = all.filter(l => l.id in s.done).length, set = nextSet(ph, s.done)
  const doneToday = Object.values(s.done).includes(d)
  const h = new Date().getHours()
  const daily = canReview(s, d) && !(d in s.daily)
  const weeks = Math.ceil((all.length - count) / 3)
  const steps: [string, string, string, boolean][] = [
    ...(canReview(s, d) ? [['review', '每日複習', daily ? '從學過的內容出題，大約 5 分鐘' : `今天做完了${due > 0 ? `，還有 ${due} 個字可以練` : ''}`, daily] as [string, string, string, boolean]] : []),
    next ? ['lesson/' + next.id, '上課', doneToday ? `今天上過了。下一課：${next.title}` : `${s.at?.id === next.id ? '接著上次繼續：' : ''}${next.title}`, !doneToday] : ['course', '看以前的課', '全部的課都上完了，恭喜！', false],
    ['songs', '聽歌', '挑一首喜歡的，跟著唱', true],
  ]
  const now = steps.find(x => x[3])
  return <main>
    <Head title={`${h < 11 ? '早安' : h < 18 ? '午安' : '晚安'}，今天也慢慢來`} right={<button className="btn plain" onClick={() => go('set')}>設定</button>} />
    {steps.map((x, i) => <button key={x[0]} className={'step ' + (x === now ? 'now' : '')} onClick={() => go(x[0])}><i aria-hidden>{x[3] ? i + 1 : '✓'}</i><span className="grow"><b>{x[1]}</b><span>{x[2]}</span></span></button>)}
    {doneToday && !daily && <p className="note good">今天的進度完成了，很棒！想休息或聽歌都好。</p>}
    {native && !Object.keys(s.done).length && !Object.keys(s.cards).length && <button className="btn plain" onClick={() => go('set')}>換了新手機？打開以前的備份</button>}
    <details className="card"><summary>其他練習</summary><div className="opts">
      {set && <button className="item nav" onClick={() => go('lesson/' + set.id)}><span className="grow"><b>新單字：{set.title}</b><br /><span className="muted small">N{ph.level} 主題單字，{set.n} 個字</span></span></button>}
      <button className="item nav" onClick={() => go('speak')}><span className="grow"><b>開口說</b><br /><span className="muted small">說給手機聽，看它聽不聽得懂</span></span></button>
      <button className="item nav" onClick={() => go('more')}><span className="grow"><b>多練一點</b><br /><span className="muted small">聽力、常錯的字、五十音小考、N4 模擬考</span></span></button></div></details>
    <details className="card"><summary>我的進度</summary>
      <h2>第 {ph.n} 階段：{ph.name}</h2><p className="muted">{ph.goal}</p><Bar v={count / all.length} />
      <p>這個階段上完 {count} 課，共 {all.length} 課。學過 {Object.keys(s.cards).length} 個字，今天學了 {s.mins[d] ?? 0} 分鐘。</p>
      {next && <p className="muted small">一週上 3 課的話，再 {weeks} 週左右可以上完這個階段，其他天複習就好。</p>}
    </details>
  </main>
}

export function Course() {
  const s = useStore(), next = nextLesson(s.done)
  return <main><Head title="全部課程" /><p className="muted">照順序最輕鬆，想先看後面的也可以。</p>
    {PHASES.map(p => <section key={p.n} className="opts"><h2 style={{ marginTop: '.6rem' }}>第 {p.n} 階段：{p.name}</h2><p className="muted">{p.goal}</p>{phaseStages(p).map(st => { const n = st.lessons.filter(l => l.id in s.done).length; return <details key={st.id} className="card" open={!!next && st.lessons.includes(next)}>
      <summary>{st.title}（{n}/{st.lessons.length}）</summary><p className="muted">{st.goal}</p>
      <div className="opts">{st.lessons.map((l, k) => <button key={l.id} className={'item nav ' + (l === next ? 'next' : '')} onClick={() => go('lesson/' + l.id)}><span className="grow">{k + 1}．{l.title}</span>{l.id in s.done ? <span className="tag">學過了</span> : l === next && <span className="tag">下一課</span>}</button>)}</div></details> })}
      {p.level && <details className="card"><summary>N{p.level} 主題單字（{vocab[p.level].filter(v => v.id in s.done).length}/{vocab[p.level].length}）</summary><p className="muted">一組大約十個字，一天一組剛剛好。</p><div className="opts">{vocab[p.level].map((v, k) => <button key={v.id} className="item nav" onClick={() => go('lesson/' + v.id)}><span className="grow">{k + 1}．{v.title}</span>{v.id in s.done && <span className="tag">學過了</span>}</button>)}</div></details>}
      {p.level === 4 && <button className="item nav" onClick={() => go('n4')}><span className="grow"><b>N4 練習和模擬考</b><br /><span className="muted small">漢字、文法填空、短文、聽對話</span></span></button>}
      <button className="item nav" onClick={() => go('exam/' + p.n)}><span className="grow"><b>第 {p.n} 階段小考</b><br /><span className="muted small">{s.exams[p.n] === undefined ? '20 題，看看學得怎麼樣' : `最好的一次：${s.exams[p.n]} 分`}</span></span></button>
    </section>)}
  </main>
}

type Step = { k: 'tip' } | { k: 'kana' | 'write'; ch: string } | { k: 'group'; chs: string[] } | { k: 'word' | 'sent'; w: Item } | { k: 'talk' | 'role' } | { k: 'quiz' }
function stepsOf(l: Lesson): Step[] {
  const ks = l.kana ?? [], out: Step[] = l.tip ? [{ k: 'tip' }] : []
  if (ks.length <= 5) ks.forEach(ch => out.push({ k: 'kana', ch }, { k: 'write', ch }))
  else for (let i = 0; i < ks.length; i += 6) out.push({ k: 'group', chs: ks.slice(i, i + 6) })
  if (l.talk) out.push({ k: 'talk' }, { k: 'role' })
  return [...out, ...l.words.map(w => ({ k: 'word' as const, w })), ...l.sents.map(w => ({ k: 'sent' as const, w })), { k: 'quiz' }]
}
function lessonQs(l: Lesson): Q[] {
  const seen = lessons.slice(0, lessons.indexOf(l) + 1).filter(x => x.id[0] === l.id[0]).flatMap(x => x.kana ?? [])
  const near = [...new Set([...seen, ...(l.id[0] === 'k' ? 'アカサタナハマ' : 'あかさたなはま')])]
  return [...shuffle(l.kana ?? []).slice(0, 8).map(k => kanaQ(k, near)), ...shuffle(l.words).slice(0, l.kana?.length ? 4 : 8).map((w, i) => wordQ(w, l.words, i)), ...l.sents.filter(s => s.j.split(' ').length >= 3).slice(0, l.words.length < 6 ? 3 : 2).map(orderQ), ...shuffle(l.talk ?? []).slice(0, 6).map((w, i) => ({ ...wordQ(w, l.talk!, i % 2), key: 's:' + w.j }))]
}

export function LessonPage({ id }: { id: string }) {
  const [l, setL] = useState<Lesson | undefined | null>(lessonById(id) ?? (id[0] === 'v' ? null : undefined))
  const [bad, setBad] = useState(false)
  const load = () => { setBad(false); loadVocab(id).then(setL, () => setBad(true)) }
  useEffect(() => { if (l === null) load() }, [])
  if (bad) return <main><Head title="主題單字" back={() => go('')} /><div className="note warn"><p>單字沒有下載成功，請確認網路後再試一次。</p><button className="btn" onClick={load}>再試一次</button></div></main>
  if (l === null) return <main><p className="note" role="status">正在準備單字…</p></main>
  if (!l) return <main><Head title="找不到這一課" back={() => go('')} /></main>
  return <LessonRun l={l} />
}
function LessonRun({ l }: { l: Lesson }) {
  const id = l.id
  const steps = useMemo(() => stepsOf(l), [l])
  const [i, setI] = useState(() => { const a = get().at; return a?.id === id ? Math.min(a.step, steps.length - 1) : 0 })
  const [score, setScore] = useState<[number, number] | null>(null)
  const qs = useMemo(() => lessonQs(l), [l])
  const wrong = useRef<string[]>([])
  const st = steps[i]
  const move = (n: number) => { setI(n); put({ at: { id, step: n } }); scrollTo(0, 0); const x = steps[n]; if (x.k === 'word' || x.k === 'sent') playItem(x.w); if (x.k === 'kana') playKana(x.ch) }
  if (score) { const nx = nextLesson(get().done); return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🌸</div><h1>「{l.title}」學完了</h1><p>{score[1]} 題裡第一次就答對 {score[0]} 題。這些字明天開始會排進複習，不用急著背。</p><button className="btn main" onClick={() => go('')}>回首頁</button>{nx && l.id[0] !== 'v' && <button className="btn plain" onClick={() => go('lesson/' + nx.id)}>再學一課：{nx.title}</button>}</div></main> }
  return <main>
    <Head title={l.title} back={() => go('')} /><Bar v={i / steps.length} />
    {st.k === 'tip' && <div className="card"><h2>先看一下</h2>{l.tip.split('\n').map((t, k) => <p key={k} style={{ fontSize: '1.12rem' }}>{t}</p>)}</div>}
    {st.k === 'talk' && <TalkAll lines={l.talk!} />}
    {st.k === 'role' && <Role lines={l.talk!} />}
    {st.k === 'kana' && <div className="card center"><span lang="ja" className="huge">{st.ch}</span><h2 style={{ fontSize: '1.6rem' }}>{romaji(st.ch)}</h2><KanaListen ch={st.ch} />{ORIGIN[st.ch] && <p className="note">從漢字「{ORIGIN[st.ch]}」變來的</p>}</div>}
    {st.k === 'write' && <><h2>寫寫看「<span lang="ja">{st.ch}</span>」</h2><WritePad ch={st.ch} onDone={() => move(i + 1)} /></>}
    {st.k === 'group' && <div className="card"><h2>點點看，聽聲音</h2><div className="grid three">{st.chs.map(c => <button key={c} className="cell" style={{ minHeight: '6rem', fontSize: '2.2rem' }} onClick={() => playKana(c)}><span lang="ja">{c}</span><small>{romaji(c)}</small></button>)}</div></div>}
    {(st.k === 'word' || st.k === 'sent') && <div className="card center"><p className="muted">{st.k === 'word' ? '單字' : '一句話'}，跟著唸唸看</p><Jp s={st.w.j} cls={st.k === 'word' ? 'jp big' : 'jp'} /><Roma s={st.w.j} sent={st.k === 'sent'} />{st.k === 'word' && <Pitch w={st.w} />}<h2 style={{ fontSize: '1.35rem' }}>{st.w.z}</h2><Listen w={st.w} /><Record key={i} w={st.w} /><Speak key={'s' + i} w={st.w} /></div>}
    {st.k === 'quiz' ? <Quiz qs={qs} onAnswer={(k, ok) => { if (!ok) wrong.current.push(k) }} onDone={r => { finishLesson(l, wrong.current); setScore([r, qs.length]) }} />
      : <>{st.k !== 'write' && <button className="btn main" onClick={() => move(i + 1)}>{steps[i + 1].k === 'quiz' ? '來小試身手' : '下一步'}</button>}{i > 0 && <button className="btn plain" onClick={() => move(i - 1)}>上一步</button>}</>}
  </main>
}
function KanaListen({ ch }: { ch: string }) { return <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => playKana(ch)}>🔊 聽聽看</button><button className="btn plain" onClick={() => playKana(ch, true)}>慢慢唸</button></div> }

const whoName = (w: string) => ({ 店: '店員', 人: '對方', 我: '你' })[w] ?? w
/** 先整段聽一次 */
function TalkAll({ lines }: { lines: Line[] }) {
  const [now, setNow] = useState(-1)
  const [off, setOff] = useState<(() => void) | null>(null)
  useEffect(() => () => off?.(), [off])
  const go1 = () => { off?.(); const f = playAll(lines.map(x => ({ a: x.a, text: surface(x.j) })), setNow); setOff(() => f) }
  return <div className="card"><h2>先聽一次對話</h2><button className="btn" onClick={go1}>🔊 從頭播放</button>
    {lines.map((x, i) => <button key={i} className={`say ${x.who === '我' ? 'me' : 'other'} ${now === i ? 'now' : ''}`} onClick={() => { off?.(); setNow(i); playItem(x) }}><span className="muted small">{whoName(x.who)}</span><br /><Jp s={x.j} cls="jp mid" /><div>{x.z}</div></button>)}</div>
}
/** 換你說:對方的話會播出來,輪到自己時先看中文想一想 */
function Role({ lines }: { lines: Line[] }) {
  const [i, setI] = useState(0)
  const [show, setShow] = useState(false)
  const x = lines[i], me = x.who === '我'
  const next = (n: number) => { setI(n); setShow(false); if (lines[n].who !== '我') playItem(lines[n]) }
  return <div className="card" data-role={i}><h2>換你說說看</h2><Bar v={(i + 1) / lines.length} />
    <p className="muted">{me ? '輪到你了，這句日文怎麼說？' : `${whoName(x.who)}說：`}</p>
    <div className={`say ${me ? 'me' : 'other'}`}>{(!me || show) && <><Jp s={x.j} cls="jp mid" /><br /><Roma s={x.j} sent /></>}<h2>{x.z}</h2></div>
    {me && <Record key={i} w={x} />}{me && show && <Speak key={'s' + i} w={x} />}
    <div className="row">{me && !show ? <button className="btn grow" onClick={() => { setShow(true); playItem(x) }}>想好了，看答案</button> : <button className="btn plain" onClick={() => playItem(x)}>🔊 再聽一次</button>}
      {i + 1 < lines.length ? (!me || show) && <button className="btn grow" onClick={() => next(i + 1)}>下一句</button> : (!me || show) && <button className="btn plain" onClick={() => next(0)}>從頭再來</button>}</div></div>
}

export function Exam({ n }: { n: number }) {
  const p = PHASES.find(x => x.n === n)
  const [qs] = useState<Q[]>(() => {
    if (!p) return []
    const ls = phaseLessons(p), ks = ls.flatMap(l => l.kana ?? []), words = shuffle(ls.filter(l => !l.kana).flatMap(l => l.words)), sents = shuffle(ls.flatMap(l => l.sents).filter(s => s.j.split(' ').length >= 3))
    const kq = shuffle(ks).slice(0, 5).map(k => kanaQ(k, ks.filter(x => (toHira(x) === x) === (toHira(k) === k))))
    return shuffle([...kq, ...sents.slice(0, 4).map(orderQ), ...words.slice(0, 16 - kq.length).map((w, i) => wordQ(w, [], i))])
  })
  const [r, setR] = useState<number | null>(null)
  if (!p) return <main><Head title="找不到這個小考" back={() => go('course')} /></main>
  if (r !== null) { const pt = Math.round((r / qs.length) * 100); return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>{pt >= 80 ? '🌸' : '🍀'}</div><h1>{pt} 分</h1><p>{pt >= 80 ? '這個階段學得很穩，可以放心往下走。' : '已經會不少了。多複習幾天，再回來試一次。'}</p><button className="btn main" onClick={() => go('course')}>回課程</button></div></main> }
  return <main><Head title={`第 ${n} 階段小考`} back={() => go('course')} /><Quiz qs={qs} onDone={x => { setR(x); const e = get().exams; put({ exams: { ...e, [n]: Math.max(e[n] ?? 0, Math.round((x / qs.length) * 100)) } }) }} /></main>
}

/** 複習卡轉成題目;自己從歌詞加進來的字用裝置語音 */
export const cardItem = (key: string): Item | null => { const j = key.slice(2), w = wordIndex.get(j), c = get().cards[key]; return w ?? (c?.z ? { j, z: c.z, a: c.a ?? '' } : null) }
const DAILY = 20
/** 今天剛學的明天才開始複習 */
const older = (s: State, day: number) => Object.keys(s.cards).filter(k => !(s.cards[k].b === 1 && s.cards[k].d > day))
export const canReview = (s: State, day = today()) => older(s, day).length > 0
/** 每日複習:該複習的 → 常錯的 → 學過的其他字,再加幾句學過的句子。都不會超出學過的範圍 */
export function dailyQs(s: State = get(), day = today()): Q[] {
  const due = dueKeys(s, day), old = older(s, day), sents = shuffle(lessons.filter(l => l.id in s.done && s.done[l.id] < day).flatMap(l => l.sents)), some = sents.slice(0, 4)
  const keys = [...new Set([...due.slice(0, DAILY - some.length), ...weakKeys(s).filter(k => old.includes(k)).slice(0, 4), ...shuffle(old)])].slice(0, DAILY - some.length)
  const kana = Object.keys(s.cards).filter(k => k[0] === 'k').map(k => k.slice(2))
  const words = keys.flatMap((k, i): Q[] => {
    if (k[0] === 'k') { const c = k.slice(2), kata = toHira(c) !== c, near = [...kana.filter(x => (toHira(x) !== x) === kata), ...(kata ? 'アイウエオ' : 'あいうえお')].filter(x => x !== c); return [s.cards[k].b >= 2 && i % 3 === 0 && strokes[c] ? writeQ(c, near) : i % 3 === 1 ? romaQ(c, near) : kanaQ(c, near)] }
    const w = cardItem(k); return w ? [wordQ(w, [], i)] : []
  })
  const lines = some.map((x, i): Q => (i % 2 === 0 && x.j.split(' ').length >= 3 ? orderQ(x) : { ...wordQ(x, sents, 1), key: 's:' + x.j, pool: [...sents, ...lessons.flatMap(l => l.sents).slice(0, 40)].filter(y => y.j !== x.j && !overlap(y.z, x.z)).map(y => y.z) }))
  return [...words, ...lines]
}
export function Review() {
  const s = useStore(), day = today()
  const [qs, setQs] = useState(() => dailyQs()), [due] = useState(() => new Set(dueKeys(get())))
  const [r, setR] = useState<number | null>(null)
  const more = dueKeys(s).length
  const again = () => { due.clear(); dueKeys(get()).forEach(k => due.add(k)); setQs(dailyQs()); setR(null); scrollTo(0, 0) }
  if (!qs.length) return <main><Head title="每日複習" back={() => go('')} /><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🍀</div><h1>還沒有可以複習的字</h1><p>今天學的課，明天開始會出現在這裡。</p><button className="btn main" onClick={() => go('')}>回首頁</button></div></main>
  if (r !== null) return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🍀</div><h1>今天的複習完成了</h1><p>{qs.length} 題裡第一次就答對 {r} 題。忘記的字之後會再見面。</p><p className="muted">最近 7 天，有 {week(s, day)} 天做了複習。</p>{more > 0 && <p className="muted">還有 {more} 個字，想休息的話明天再看也可以。</p>}<button className="btn main" onClick={() => go('')}>回首頁</button><button className="btn plain" onClick={again}>再練一輪</button></div></main>
  // 還沒到複習日的字只算練習,不會打亂原本的複習時間
  return <main><Head title="每日複習" back={() => go('')} /><Quiz key={qs[0].key + qs.length} qs={qs} onAnswer={(k, ok) => (due.has(k) ? answer : practice)(k, ok)} onDone={x => { setR(x); put({ daily: { ...get().daily, [day]: Math.max(get().daily[day] ?? 0, Math.round((x / qs.length) * 100)) } }) }} /></main>
}
export const week = (s: State, day: number) => Array.from({ length: 7 }, (_, i) => day - i).filter(d => d in s.daily).length
