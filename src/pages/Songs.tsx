import { useEffect, useMemo, useState } from 'react'
import { folk, songs, type Item, type Song } from '../lib/course'
import { analyzeLine, isKnown, loadAnalyzer, spoken, type Piece } from '../lib/analyze'
import { hasJaVoice, say } from '../lib/audio'
import { addCards, fav, get, practice, put, useStore, type MySong } from '../lib/store'
import { native, saveFile, voice } from '../lib/native'
import { addSongFiles, songFile } from '../lib/songfile'
import { songGuide } from '../lib/songguide'
import type { Guide } from '../lib/store'
import { reading } from '../lib/kana'
import { Sing } from '../ui/Sing'
import { allSongs, findSongs, type Hit } from '../lib/find'
import { packQs, songQs } from '../lib/songquiz'
import { Quiz, type Q } from '../ui/Quiz'
import { go, Head, Jp, KanaRoma, Lyric, playItem, Roma, RomaSwitch } from '../ui/bits'

const web = (u: string, q: string) => u + encodeURIComponent(q)
function Links({ t, a }: { t: string; a: string }) {
  return <div className="row"><a className="btn" target="_blank" rel="noreferrer" href={web('https://www.youtube.com/results?search_query=', `${t} ${a}`)}>▶ 去 YouTube 聽</a><a className="btn plain" target="_blank" rel="noreferrer" href={web('https://www.google.com/search?q=', `${t} ${a} 歌詞`)}>找歌詞</a></div>
}
function List({ items }: { items: Item[] }) {
  const s = useStore()
  return <div className="opts">{items.map((w, i) => <button key={i} className="item" onClick={() => playItem(w)}><span className="grow"><Jp s={w.j} cls="jp mid" />　{w.z}<br /><Roma s={w.j} /></span>{'w:' + w.j in s.cards ? <span className="tag">學過</span> : <span aria-hidden>🔊</span>}</button>)}</div>
}
function SongGuide({ guide }: { guide: Guide }) {
  return <div className="card"><h2>這首歌在唱什麼</h2><p>{guide.about}</p>
    {guide.parts.length > 0 && <details><summary>每一段的意思</summary><ol className="parts">{guide.parts.map((p, i) => <li key={i}>{p}</li>)}</ol></details>}
    <details><summary>先認識這幾個說法</summary>{guide.points.map(([j, z], i) => <button key={i} className="line hear" onClick={() => say(reading(j).replace(/〜/g, ''))}><Jp s={j} cls="jp mid" /><div>{z.split(/(\S*\[\S+?\]\S*)/).map((t, k) => (t.includes('[') ? <Jp key={k} s={t} /> : t))}</div></button>)}</details></div>
}
const GROUPS: [string, string][] = [['show', '現役歌王、日韓歌王戰唱過的歌'], ['chage', '恰克與飛鳥'], ['classic', '日本經典']]

function SongFiles() {
  const s = useStore(), [msg, setMsg] = useState('')
  return <details className="card"><summary>把歌傳給家人、從檔案加歌</summary>
    <p>只會傳歌，學習紀錄和小抄不會一起傳出去。對方打開後，歌會直接加進去，原本的進度不會動。</p>
    <div className="row"><button className="btn" disabled={!s.songs.length} onClick={async () => setMsg(await saveFile(`日文歌-${new Date().toLocaleDateString('sv')}.json`, songFile()))}>把歌傳給家人</button>
      <label className="btn plain">從檔案加歌<input type="file" multiple accept=".json,.txt,application/json,text/plain" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, padding: 0 }} onChange={async e => { const fs = [...(e.target.files ?? [])]; e.target.value = ''; if (fs.length) setMsg(await addSongFiles(fs)) }} /></label></div>
    {msg && <p className="note" role="status">{msg}</p>}
    <p className="muted small">也可以用文字檔加歌：檔名寫成「歌名-歌手.txt」，裡面放日文歌詞，可以一次選很多個。</p></details>
}
/** 打開歌之前記住位置,返回時回到同一首 */
const open = (to: string) => { was.id = to; go(to) }
function Hits({ xs }: { xs: Hit[] }) {
  return <div className="opts">{xs.map(x => <button key={x.to} className="item nav" onClick={() => open(x.to)}><span className="grow"><b lang="ja">{x.title}</b><br /><span className="muted small" lang="ja">{x.artist}</span>{x.tag && <><br /><span className="muted small">{x.tag}</span></>}</span></button>)}</div>
}
function Fav({ k }: { k: string }) {
  const on = useStore().favs.includes(k)
  return <button className="btn plain" aria-pressed={on} onClick={() => fav(k)}>{on ? '♥ 已經在我的最愛' : '♡ 加到我的最愛'}</button>
}
function SongQuiz({ make, back }: { make: () => Q[]; back: () => void }) {
  const [qs, setQs] = useState(make), [r, setR] = useState<number | null>(null)
  if (r !== null) return <main><div className="card center"><div style={{ fontSize: '3.5rem' }} aria-hidden>🎵</div><h1>{qs.length} 題裡第一次就答對 {r} 題</h1><p>再聽一次歌，看看能不能聽出這些字。</p><button className="btn main" onClick={back}>回到歌曲</button><button className="btn plain" onClick={() => { setQs(make()); setR(null); scrollTo(0, 0) }}>再考一次</button></div></main>
  return <main><Head title="聽歌認字" back={back} /><Quiz qs={qs} onAnswer={practice} onDone={setR} /></main>
}
function MyList({ xs }: { xs: MySong[] }) {
  const favs = useStore().favs
  return <div className="opts">{xs.map(m => <button key={m.id} id={'s-my/' + m.id} className="item nav" onClick={() => open('my/' + m.id)}><span className="grow"><b lang="ja">{m.title}</b>{favs.includes('my/' + m.id) && <span className="heart" role="img" aria-label="我的最愛">♥</span>}<br /><span className="muted small" lang="ja">{m.artist}</span></span></button>)}</div>
}
// 從歌裡返回時,回到剛才打開的清單和那首歌
const was = { open: '', id: '', q: '' }
function Fold({ k, t, open, children }: { k: string; t: string; open?: boolean; children: React.ReactNode }) {
  return <details className="card" open={open || was.open === k} onToggle={e => { if (e.currentTarget.open) was.open = k; else if (was.open === k) was.open = '' }}><summary>{t}</summary>{children}</details>
}
export function Songs() {
  useEffect(() => { if (was.id) document.getElementById('s-' + was.id)?.scrollIntoView({ block: 'center' }) }, [])
  const s = useStore(), mine = s.songs.filter(m => !m.show), shows = s.songs.filter(m => m.show)
  const [q, setQ] = useState(was.q), all = useMemo(() => allSongs(s), [s.songs, s.favs]), hit = useMemo(() => findSongs(all, q), [all, q]), typing = q.trim() !== ''
  const favs = s.favs.flatMap(k => all.find(x => x.to === k) ?? [])
  const paste = <div className="card"><h2>放進自己喜歡的歌</h2><p>把歌詞貼上來，app 會幫每個漢字標唸法，點一下就有中文意思。</p><button className="btn main" onClick={() => go('import')}>貼上歌詞</button></div>
  return <main><Head title="聽歌學日文" />
    <div className="find"><input type="search" lang="ja" enterKeyHint="search" aria-label="找歌" placeholder="找歌名、歌手或一句歌詞" value={q} onChange={e => { was.q = e.target.value; setQ(was.q) }} />{q && <button className="btn plain" onClick={() => { was.q = ''; setQ('') }}>清除</button>}</div>
    {typing ? <>
      {hit.name.length > 0 && <Hits xs={hit.name} />}
      {hit.words.length > 0 && <><h2>歌詞裡有「{q.trim()}」的歌</h2><Hits xs={hit.words} /></>}
      {!hit.name.length && !hit.words.length && <p className="note" role="status">沒有找到。可以只打歌名的前幾個字，平假名、漢字或羅馬拼音都可以。</p>}
    </> : <>
    {favs.length > 0 && <Fold k="fav" t={`♥ 我的最愛（${favs.length}）`} open={favs.length < 6}><Hits xs={favs} /></Fold>}
    {!s.songs.length && paste}
    {mine.length > 0 && <Fold k="mine" t={`我的歌（${mine.length}）`} open={mine.length < 9 && !shows.length}><MyList xs={mine} /></Fold>}
    {shows.length > 0 && <Fold k="show" t={`節目版（${shows.length}）`}><p className="muted">比賽和節目上唱的版本，歌詞照影片裡唱的段落排好了，可以跟著影片唱。</p>{[...new Set(shows.map(m => m.show!))].map(t => <div key={t}><h3 lang="ja">{t}</h3><MyList xs={shows.filter(m => m.show === t)} /></div>)}</Fold>}
    {s.songs.length > 0 && paste}
    <SongFiles />
    <details className="card" open={!s.songs.length}><summary>完整歌詞：日本童謠和老歌（{folk.length}）</summary><p className="muted">旋律慢、句子短，最適合第一次開口唱。</p><div className="opts">{folk.map(f => <button key={f.id} id={'s-folk/' + f.id} className="item nav" onClick={() => open('folk/' + f.id)}><span className="grow"><b lang="ja">{f.title}</b><br /><span className="muted small" lang="ja">{f.read}</span></span></button>)}</div></details>
    {GROUPS.map(([g, t]) => { const xs = songs.filter(x => x.group === g); return <details key={g} className="card"><summary>{t}（{xs.length}）</summary><div className="opts">{xs.map(x => { const n = x.words.filter(w => 'w:' + w.j in s.cards).length; return <button key={x.id} id={'s-song/' + x.id} className="item nav" onClick={() => open('song/' + x.id)}><span className="grow"><b lang="ja">{x.title}</b><br /><span className="muted small" lang="ja">{x.artist}</span></span><span className="muted small">{n}/{x.words.length} 字</span></button> })}</div></details> })}
    </>}
  </main>
}

export function SongPack({ id }: { id: string }) {
  const s = useStore(), x = songs.find(y => y.id === id) as Song | undefined
  const [test, setTest] = useState(false)
  if (!x) return <main><Head title="找不到這首歌" back={() => go('songs')} /></main>
  if (test) return <SongQuiz make={() => packQs(x.words)} back={() => setTest(false)} />
  const fresh = x.words.filter(w => !('w:' + w.j in s.cards)), mine = s.songs.find(m => !m.show && m.title === x.title && m.artist === x.artist), guide = songGuide(x.title, x.artist)
  return <main><Head title="歌曲預習" back={() => go('songs')} />
    <div className="card"><h1 lang="ja">{x.title}</h1><p className="muted" lang="ja">{x.read}／{x.artist}</p><p>{x.note}</p><Links t={x.title} a={x.artist} /><Fav k={'song/' + x.id} /></div>
    {guide && <SongGuide guide={guide} />}
    <div className="card"><h2>先認識歌裡的字</h2><p className="muted">先學這幾個，聽的時候抓到熟悉的字會很開心。</p><List items={x.words} />
      {fresh.length > 0 ? <button className="btn main" onClick={() => addCards(fresh.map(w => ({ k: 'w:' + w.j })))}>把 {fresh.length} 個新字加進複習</button> : <p className="note good">這些字都在複習裡了。</p>}<button className="btn" onClick={() => { scrollTo(0, 0); setTest(true) }}>聽歌認字：考考這些字</button></div>
    <div className="card"><h2>看整首歌詞</h2><p className="muted">歌詞有著作權，app 不能直接附上。找到歌詞後複製，貼進來就會自動標唸法和意思，只存在這台裝置裡。</p><button className="btn" onClick={() => (mine ? go('my/' + mine.id) : go('import/' + x.id))}>{mine ? '打開我貼好的歌詞' : '貼上這首歌的歌詞'}</button></div>
  </main>
}

export function FolkPage({ id }: { id: string }) {
  const f = folk.find(y => y.id === id), s = useStore()
  const [zh, setZh] = useState(true)
  const [sing, setSing] = useState(false)
  if (!f) return <main><Head title="找不到這首歌" back={() => go('songs')} /></main>
  if (sing) return <Sing title={f.title} lines={f.lines} back={() => setSing(false)} />
  return <main><Head title={f.title} back={() => go('songs')} />
    <div className="card"><p lang="ja" className="muted">{f.read}</p><p>{f.note}</p><p className="muted small" lang="ja">{f.by}</p><div className="row"><a className="btn" target="_blank" rel="noreferrer" href={web('https://www.youtube.com/results?search_query=', `${f.title} 童謡 唱歌`)}>▶ 去 YouTube 聽</a><button className="btn plain" aria-pressed={zh} onClick={() => setZh(!zh)}>{zh ? '先遮住中文' : '顯示中文'}</button><Fav k={'folk/' + f.id} /></div></div>
    <button className="btn main" onClick={() => setSing(true)}>跟著一句一句唱</button>
    <div className="card"><RomaSwitch /><p className="muted">點一行，聽慢慢的朗讀。</p>{f.lines.map((w, i) => <button key={i} className="line hear" onClick={() => playItem(w)}><Lyric s={w.j} />{!s.set.lyRoma && <><br /><Roma s={w.j} sent /></>}{zh && <div>{w.z}</div>}</button>)}</div>
  </main>
}

export function Import({ id }: { id?: string }) {
  const x = songs.find(y => y.id === id)
  const [title, setT] = useState(x?.title ?? ''), [artist, setA] = useState(x?.artist ?? ''), [text, setX] = useState('')
  const ok = /[ぁ-ゖァ-ヶ一-龯]/.test(text)
  const save = () => { const m: MySong = { id: Date.now().toString(36), title: title.trim() || '沒有名字的歌', artist: artist.trim(), text: text.trim(), fix: {} }; put({ songs: [m, ...get().songs] }); go('my/' + m.id) }
  return <main><Head title="貼上歌詞" back={() => history.back()} />
    {(title || artist) && <Links t={title} a={artist} />}
    <div className="card"><label>歌名<input lang="ja" value={title} onChange={e => setT(e.target.value)} /></label><label>歌手（可以不填）<input lang="ja" value={artist} onChange={e => setA(e.target.value)} /></label><label>日文歌詞<textarea lang="ja" value={text} onChange={e => setX(e.target.value)} placeholder="在這裡按住，選「貼上」" /></label>
      {text && !ok && <p className="note warn">這裡面好像沒有日文，再看看有沒有貼對。</p>}<button className="btn main" disabled={!ok} onClick={save}>開始整理歌詞</button><p className="muted small">{native ? '' : '第一次會下載字典，約 20 MB，建議連 Wi-Fi。'}歌詞只存在這台裝置。</p></div>
  </main>
}

export function MySongPage({ id }: { id: string }) {
  const s = useStore(), m = s.songs.find(y => y.id === id)
  const [st, setSt] = useState<'load' | 'ok' | 'bad'>('load')
  const [sel, setSel] = useState<Piece | null>(null)
  const [fixing, setFix] = useState('')
  const [ask, setAsk] = useState(false)
  const [sing, setSing] = useState(false)
  const [test, setTest] = useState(false)
  const load = () => { setSt('load'); loadAnalyzer().then(() => setSt('ok'), () => setSt('bad')) }
  useEffect(load, [])
  // 系統語音剛開 App 時還沒準備好,進來再問一次才準
  const [, again] = useState(0)
  useEffect(() => { if (native) voice.check().then(() => again(1)) }, [])
  const lines = useMemo(() => (st === 'ok' && m ? m.text.split(/\r?\n/).map(l => analyzeLine(l.trim(), m.fix)) : []), [st, m?.text, m?.fix])
  if (!m) return <main><Head title="找不到這首歌" back={() => go('songs')} /></main>
  const guide = m.guide ?? songGuide(m.title, m.artist)
  const others = s.songs.filter(o => o.id !== id && o.title === m.title && (o.show || m.show))
  const uniq = [...new Map(lines.flat().filter(p => p.word).map(p => [p.card!, p])).values()]
  const known = uniq.filter(p => isKnown(p, s.cards)), fresh = uniq.filter(p => !isKnown(p, s.cards) && p.zh)
  const add = (ps: Piece[]) => addCards(ps.map(p => ({ k: 'w:' + p.card, z: p.zh })))
  const patch = (p: Partial<MySong>) => put({ songs: s.songs.map(y => (y.id === id ? { ...y, ...p } : y)) })
  if (sing && st === 'ok') return <Sing title={m.title} back={() => setSing(false)} lines={lines.filter(l => l.length).map(l => ({ j: l.map(p => p.ruby).join(''), say: spoken(l), parts: l.map(p => ({ s: p.ruby, tail: p.tail })) }))} video={{ yt: m.yt, t: m.t, save: p => patch({ ...p, own: true }) }} />
  if (test && st === 'ok') return <SongQuiz make={() => songQs(lines, get().cards)} back={() => setTest(false)} />
  const word = (ps: Piece[], k: number) => (s.set.lyRoma ? <KanaRoma s={ps[k].ruby} tail={ps[k].tail} next={ps[k + 1]?.ruby} /> : <Jp s={ps[k].ruby} />)
  const pickW = (p: Piece) => { setSel(p); setFix(''); say(spoken([p])) }
  return <main style={sel ? { paddingBottom: '22rem' } : undefined}><Head title={m.title} back={() => go('songs')} />
    {st !== 'bad' && <button className="btn main" disabled={st !== 'ok'} onClick={() => { scrollTo(0, 0); setSing(true) }}>{st === 'ok' ? '跟唱' : '歌詞準備中…'}</button>}
    <div className="row"><Fav k={'my/' + id} />{st === 'ok' && uniq.filter(p => p.zh).length >= 6 && <button className="btn plain" onClick={() => { scrollTo(0, 0); setTest(true) }}>聽歌認字小測驗</button>}</div>
    {m.show ? <p className="note">這是{m.artist}在<span lang="ja">「{m.show}」</span>唱的版本，歌詞和順序照影片整理，和原本的歌不太一樣。</p> : <Links t={m.title} a={m.artist} />}
    {others.length > 0 && <details className="card"><summary>{m.show ? '這首歌的其他版本' : '節目版'}（{others.length}）</summary><div className="opts">{others.map(o => <button key={o.id} className="item nav" onClick={() => go('my/' + o.id)}><span className="grow"><b lang="ja">{o.artist}</b><br /><span className="muted small" lang="ja">{o.show ?? '原本的歌'}</span></span></button>)}</div></details>}
    {guide && <SongGuide guide={guide} />}
    {st === 'load' && <p className="note" role="status">正在準備字典，第一次會久一點，請稍等…</p>}
    {st === 'bad' && <div className="note warn" role="alert"><p>字典沒有下載成功，請確認網路後再試一次。</p><button className="btn" onClick={load}>再試一次</button></div>}
    {st === 'ok' && <>
      <div className="card"><h2>這首歌有 {uniq.length} 個不同的字，你學過 {known.length} 個</h2><div className="bar"><i style={{ width: `${uniq.length ? (known.length / uniq.length) * 100 : 0}%` }} /></div>{fresh.length > 0 && <button className="btn" onClick={() => add(fresh.slice(0, 8))}>先把 {Math.min(8, fresh.length)} 個新字加進複習</button>}{!hasJaVoice() && <p className="muted small">這台裝置可能沒有日文語音。手機可以到「設定」裡的文字轉語音，下載日文語音。</p>}{native && !hasJaVoice() && <button className="btn plain" onClick={() => voice.install()}>安裝日文語音</button>}</div>
      <div className="card"><RomaSwitch /><p className="muted">👆 有畫線的字都可以點，會出現意思。黃線是還沒學過的字。</p>{lines.map((ps, i) => (ps.length ? <div key={i} className="line"><div className="jp mid" lang="ja">{ps.map((p, k) => (p.zh || p.word ? <button key={k} className={'tok ' + (p.word && !isKnown(p, s.cards) ? 'new' : '')} onClick={() => pickW(p)}>{word(ps, k)}</button> : <span key={k}>{word(ps, k)}</span>))}</div><div className="row"><button className="btn plain small" onClick={() => say(spoken(ps))}>🔊 唸這句</button><a className="btn plain small" target="_blank" rel="noreferrer" href={web('https://translate.google.com/?sl=ja&tl=zh-TW&op=translate&text=', ps.map(p => p.sf).join(''))}>整句翻譯</a></div></div> : <div key={i} style={{ height: '.6rem' }} />))}</div>
      <p className="muted small">唸法和意思由字典自動整理，偶爾會猜錯，歌手唱的才是標準。發現唸法不同時，點那個字就能改。整句翻譯會打開 Google 翻譯。</p>
    </>}
    {ask ? <div className="note warn"><p>確定要刪掉這首歌嗎？加進複習的字會留著。</p><div className="row"><button className="btn" onClick={() => { put({ songs: s.songs.filter(y => y.id !== id), favs: s.favs.filter(k => k !== 'my/' + id) }); go('songs') }}>刪掉</button><button className="btn plain" onClick={() => setAsk(false)}>先不要</button></div></div> : <button className="btn plain" onClick={() => setAsk(true)}>刪掉這首歌</button>}
    {sel && <div className="sheet" role="dialog" aria-label="單字說明"><div>
      <div className="top"><Jp s={sel.ruby} cls="jp" /><button className="btn plain" onClick={() => setSel(null)}>關閉</button></div>
      <h2>{sel.zh ?? '字典裡沒有，可能是人名、地名或新字'}</h2>
      {sel.base !== sel.sf && sel.word && <p className="muted">原本的樣子：<span lang="ja">{sel.base}</span></p>}
      {sel.notes.length > 0 && <p>加上的語氣：{sel.notes.join('、')}</p>}
      <div className="row"><button className="btn" onClick={() => say(spoken([sel]))}>🔊 聽聽看</button>{sel.word && sel.zh && (isKnown(sel, s.cards) ? <span className="tag">已經在複習裡</span> : <button className="btn" onClick={() => add([sel])}>加進複習</button>)}</div>
      {sel.word && /[一-龯]/.test(sel.sf) && <details><summary>唸法不對？改一下</summary><div className="row"><input className="grow" style={{ width: 'auto' }} lang="ja" placeholder="用平假名輸入" aria-label="正確唸法" value={fixing} onChange={e => setFix(e.target.value)} /><button className="btn" disabled={!/^[ぁ-ゖー]+$/.test(fixing)} onClick={() => { patch({ fix: { ...m.fix, [sel.sf]: fixing } }); setSel(null) }}>儲存</button></div></details>}
    </div></div>}
  </main>
}
