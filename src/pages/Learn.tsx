import { useMemo, useState } from 'react'
import { lessonById, lessons, stageOf, stages, wordIndex, type Item, type Lesson } from '../lib/course'
import { addCards, answer, dueKeys, finishLesson, get, put, today, useStore } from '../lib/store'
import { ORIGIN, romaji, toHira } from '../lib/kana'
import { Bar, go, Head, Jp, Listen, playItem, Roma } from '../ui/bits'
import { WritePad } from '../ui/WritePad'
import { kanaQ, orderQ, playKana, Quiz, shuffle, wordQ, type Q } from '../ui/Quiz'

export const nextLesson = (done: Record<string, number>) => lessons.find(l => !(l.id in done))

export function Home() {
  const s = useStore(), d = today()
  const due = dueKeys(s, d).length, next = nextLesson(s.done), count = lessons.filter(l => l.id in s.done).length
  const doneToday = Object.values(s.done).includes(d)
  const h = new Date().getHours()
  const weeks = Math.ceil((lessons.length - count) / 3)
  return <main>
    <Head title={`${h < 11 ? '早安' : h < 18 ? '午安' : '晚安'}，今天也慢慢來`} right={<button className="btn plain" onClick={() => go('set')}>設定</button>} />
    <div className="card">
      {due > 0 ? <><h2>先複習 {Math.min(due, 20)} 個學過的字</h2><p className="muted">大約 5 分鐘，忘記也沒關係，會再出現。</p><button className="btn main" onClick={() => go('review')}>開始複習</button></>
        : next ? <><h2>{doneToday ? '今天的課上完了，很棒！' : '今天的課'}</h2><p>{doneToday ? '可以休息，也可以去聽一首歌。還想學的話，下一課是：' : ''}<b>{next.title}</b></p><p className="muted small">第 {lessons.indexOf(next) + 1} 課，大約 10 到 15 分鐘，中途離開也會記得位置。</p><button className={doneToday ? 'btn' : 'btn main'} onClick={() => go('lesson/' + next.id)}>{s.at?.id === next.id ? '接著上次繼續' : '開始上課'}</button></>
        : <><h2>全部的課都上完了，恭喜！</h2><p>接下來每天複習一下，挑喜歡的歌慢慢看。</p></>}
    </div>
    {due > 0 && next && <button className="item" onClick={() => go('lesson/' + next.id)}><span className="grow"><b>下一課：{next.title}</b><br /><span className="muted small">複習完再來上</span></span><span aria-hidden>›</span></button>}
    <button className="item" onClick={() => go('songs')}><span className="grow"><b>聽歌學日文</b><br /><span className="muted small">歌王的歌、恰克與飛鳥、日本經典</span></span><span aria-hidden>›</span></button>
    <div className="card">
      <h2>目前的進度</h2><Bar v={count / lessons.length} />
      <p>上完 {count} 課，共 {lessons.length} 課。學過 {Object.keys(s.cards).length} 個字，今天學了 {s.mins[d] ?? 0} 分鐘。</p>
      {next && <p className="muted small">一週上 3 課的話，再 {weeks} 週左右可以上完，其他天複習就好。</p>}
    </div>
  </main>
}

export function Course() {
  const s = useStore(), next = nextLesson(s.done)
  return <main><Head title="全部課程" /><p className="muted">照順序最輕鬆，想先看後面的也可以。</p>
    {stages.map((st, i) => { const n = st.lessons.filter(l => l.id in s.done).length; return <details key={st.id} className="card" open={!!next && stageOf(next.id) === st}>
      <summary>第 {i + 1} 階段：{st.title}（{n}/{st.lessons.length}）</summary><p className="muted">{st.goal}</p>
      <div className="opts">{st.lessons.map((l, k) => <button key={l.id} className={'item ' + (l === next ? 'next' : '')} onClick={() => go('lesson/' + l.id)}><span className="grow">{k + 1}．{l.title}</span>{l.id in s.done ? <span className="tag">學過了</span> : l === next && <span className="tag">下一課</span>}</button>)}</div></details> })}
  </main>
}

type Step = { k: 'tip' } | { k: 'kana' | 'write'; ch: string } | { k: 'group'; chs: string[] } | { k: 'word' | 'sent'; w: Item } | { k: 'quiz' }
function stepsOf(l: Lesson): Step[] {
  const ks = l.kana ?? [], out: Step[] = [{ k: 'tip' }]
  if (ks.length <= 5) ks.forEach(ch => out.push({ k: 'kana', ch }, { k: 'write', ch }))
  else for (let i = 0; i < ks.length; i += 6) out.push({ k: 'group', chs: ks.slice(i, i + 6) })
  return [...out, ...l.words.map(w => ({ k: 'word' as const, w })), ...l.sents.map(w => ({ k: 'sent' as const, w })), { k: 'quiz' }]
}
function lessonQs(l: Lesson): Q[] {
  const seen = lessons.slice(0, lessons.indexOf(l) + 1).filter(x => x.id[0] === l.id[0]).flatMap(x => x.kana ?? [])
  const near = [...new Set([...seen, ...(l.id[0] === 'k' ? 'アカサタナハマ' : 'あかさたなはま')])]
  return [...shuffle(l.kana ?? []).slice(0, 8).map(k => kanaQ(k, near)), ...shuffle(l.words).slice(0, l.kana?.length ? 4 : 8).map((w, i) => wordQ(w, l.words, i)), ...l.sents.filter(s => s.j.split(' ').length >= 3).slice(0, 2).map(orderQ)]
}

export function LessonPage({ id }: { id: string }) {
  const l = lessonById(id)
  const steps = useMemo(() => (l ? stepsOf(l) : []), [l])
  const [i, setI] = useState(() => { const a = get().at; return a?.id === id ? Math.min(a.step, steps.length - 1) : 0 })
  const [score, setScore] = useState<[number, number] | null>(null)
  const qs = useMemo(() => (l ? lessonQs(l) : []), [l])
  if (!l) return <main><Head title="找不到這一課" back={() => go('')} /></main>
  const st = steps[i]
  const move = (n: number) => { setI(n); put({ at: { id, step: n } }); scrollTo(0, 0); const x = steps[n]; if (x.k === 'word' || x.k === 'sent') playItem(x.w); if (x.k === 'kana') playKana(x.ch) }
  if (score) { const nx = nextLesson(get().done); return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🌸</div><h1>「{l.title}」學完了</h1><p>{score[1]} 題裡第一次就答對 {score[0]} 題。這些字明天開始會排進複習，不用急著背。</p><button className="btn main" onClick={() => go('')}>回首頁</button>{nx && <button className="btn plain" onClick={() => go('lesson/' + nx.id)}>再學一課：{nx.title}</button>}</div></main> }
  return <main>
    <Head title={l.title} back={() => go('')} /><Bar v={i / steps.length} />
    {st.k === 'tip' && <div className="card"><h2>先看一下</h2><p style={{ fontSize: '1.12rem' }}>{l.tip}</p></div>}
    {st.k === 'kana' && <div className="card center"><span lang="ja" className="huge">{st.ch}</span><h2 style={{ fontSize: '1.6rem' }}>{romaji(st.ch)}</h2><KanaListen ch={st.ch} />{ORIGIN[st.ch] && <p className="note">從漢字「{ORIGIN[st.ch]}」變來的</p>}</div>}
    {st.k === 'write' && <><h2>寫寫看「<span lang="ja">{st.ch}</span>」</h2><WritePad ch={st.ch} onDone={() => move(i + 1)} /></>}
    {st.k === 'group' && <div className="card"><h2>點點看，聽聲音</h2><div className="grid three">{st.chs.map(c => <button key={c} className="cell" style={{ minHeight: '6rem', fontSize: '2.2rem' }} onClick={() => playKana(c)}><span lang="ja">{c}</span><small>{romaji(c)}</small></button>)}</div></div>}
    {(st.k === 'word' || st.k === 'sent') && <div className="card center"><p className="muted">{st.k === 'word' ? '單字' : '一句話'}，跟著唸唸看</p><Jp s={st.w.j} cls={st.k === 'word' ? 'jp big' : 'jp'} /><Roma s={st.w.j} sent={st.k === 'sent'} /><h2 style={{ fontSize: '1.35rem' }}>{st.w.z}</h2><Listen w={st.w} /></div>}
    {st.k === 'quiz' ? <Quiz qs={qs} onAnswer={() => {}} onDone={r => { finishLesson(l); setScore([r, qs.length]) }} />
      : <>{st.k !== 'write' && <button className="btn main" onClick={() => move(i + 1)}>{steps[i + 1].k === 'quiz' ? '來小試身手' : '下一步'}</button>}{i > 0 && <button className="btn plain" onClick={() => move(i - 1)}>上一步</button>}</>}
  </main>
}
function KanaListen({ ch }: { ch: string }) { return <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => playKana(ch)}>🔊 聽聽看</button><button className="btn plain" onClick={() => playKana(ch, true)}>慢慢唸</button></div> }

/** 複習卡轉成題目;自己從歌詞加進來的字用裝置語音 */
export const cardItem = (key: string): Item | null => { const j = key.slice(2), w = wordIndex.get(j), z = get().cards[key]?.z; return w ?? (z ? { j, z, a: '' } : null) }
export function Review() {
  const [qs] = useState<Q[]>(() => {
    const s = get(), kana = Object.keys(s.cards).filter(k => k[0] === 'k').map(k => k.slice(2))
    return dueKeys(s).slice(0, 20).flatMap((k, i): Q[] => {
      if (k[0] === 'k') { const c = k.slice(2), kata = toHira(c) !== c; return [kanaQ(c, [...kana.filter(x => (toHira(x) !== x) === kata), ...(kata ? 'アイウエオ' : 'あいうえお')])] }
      const w = cardItem(k); return w ? [wordQ(w, [], i)] : []
    })
  })
  const [r, setR] = useState<number | null>(null)
  const more = dueKeys(useStore()).length
  if (!qs.length || r !== null) return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🍀</div><h1>{r === null ? '現在沒有要複習的字' : '複習完成'}</h1>{r !== null && <p>{qs.length} 題裡第一次就答對 {r} 題。忘記的字明天會再見面。</p>}{more > 0 && r !== null && <p className="muted">還有 {more} 個字，想休息的話明天再看也可以。</p>}<button className="btn main" onClick={() => go('')}>回首頁</button></div></main>
  return <main><Head title="複習" back={() => go('')} /><Quiz qs={qs} onAnswer={answer} onDone={setR} /></main>
}
export { addCards }
