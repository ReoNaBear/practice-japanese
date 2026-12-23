import { useEffect, useRef, useState } from 'react'
import { onStopAll, play, setBusy, stop } from '../lib/audio'
import { kanaRoma, surface, type Part } from '../lib/kana'
import { lineAt, loadYT, videoId, type Player } from '../lib/youtube'
import { get, put, useStore } from '../lib/store'
import { native, ytLogin } from '../lib/native'
import { Head, Lyric, Roma } from './bits'

export type SingLine = { j: string; z?: string; a?: string; say?: string; parts?: Part[] }
type Video = { yt?: string; t?: (number | null)[]; save: (p: { yt?: string; t?: (number | null)[] }) => void }

/** 跟唱:現在這句放大。沒有影片就一句一句朗讀,有影片就跟著影片的時間走 */
export function Sing({ title, lines, video, back }: { title: string; lines: SingLine[]; video?: Video; back: () => void }) {
  const [i, setI] = useState(0)
  const { set } = useStore()
  const [on, setOn] = useState(false)
  const [again, setAgain] = useState(false)
  const [slow, setSlow] = useState(false)
  const [zh, setZh] = useState(true)
  const [marking, setMarking] = useState(false)
  const [sync, setSync] = useState(false)
  const [link, setLink] = useState('')
  const [bad, setBad] = useState('')
  const [acc, setAcc] = useState<boolean | null>(null), [accMsg, setAccMsg] = useState(''), [reload, setReload] = useState(0)
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), deck = useRef<HTMLDivElement>(null), pl = useRef<Player | null>(null), timer = useRef(0)
  const live = useRef({ i, on, again, slow, marking }); live.current = { i, on, again, slow, marking: marking || sync }
  const yt = video?.yt, t = video?.t ?? [], times = useRef(t); times.current = t
  const timed = !!yt && t.some(x => x !== null)

  // 目前這句捲到影片和下方按鈕的中間;這句太長放不下時,至少從頭看得到。剛進來先不捲,上面的說明才看得到
  useEffect(() => {
    const e = list.current?.children[i]
    if (!e || (!i && !on)) return
    const r = e.getBoundingClientRect(), safe = parseFloat(getComputedStyle(document.body, '::before').height) || 0
    const head = document.querySelector('.head'), stuck = box.current ?? head
    const top = safe + (stuck ? stuck.getBoundingClientRect().height - (stuck === head ? safe : 0) : 0) + 6, bottom = (deck.current?.getBoundingClientRect().top ?? innerHeight) - 6
    const d = r.top - top - Math.max(0, (bottom - top - r.height) / 2)
    // 離很遠就直接跳過去,慢慢捲會來不及
    scrollBy({ top: d, behavior: Math.abs(d) > innerHeight ? 'instant' : 'smooth' })
  }, [i, on, yt])
  // 播放時不讓螢幕自動關掉
  useEffect(() => {
    if (!on) return
    let lock: { release(): Promise<void> } | null = null, dead = false
    ;(navigator as any).wakeLock?.request('screen').then((l: any) => { if (dead) l.release(); else lock = l }, () => {})
    return () => { dead = true; lock?.release().catch(() => {}) }
  }, [on])
  useEffect(() => () => { clearTimeout(timer.current); stop(); setBusy(false) }, [])
  useEffect(() => onStopAll(() => { clearTimeout(timer.current); pl.current?.pauseVideo?.(); setOn(false) }), [])

  // 朗讀模式
  const read = (n: number) => {
    clearTimeout(timer.current); setI(n); setOn(true)
    play(lines[n].a, lines[n].say ?? surface(lines[n].j), live.current.slow, () => {
      timer.current = window.setTimeout(() => {
        const s = live.current
        if (!s.on) return
        if (s.again) read(n); else if (n + 1 < lines.length) read(n + 1); else setOn(false)
      }, 700)
    })
  }
  const pause = () => { clearTimeout(timer.current); if (yt) pl.current?.pauseVideo?.(); else stop(); setOn(false) }

  // 影片模式
  useEffect(() => {
    if (!yt) return
    let dead = false
    const el = document.createElement('div'); box.current!.replaceChildren(el); setBad('')
    loadYT().then(YT => {
      if (dead) return
      const p: Player = new YT.Player(el, {
        videoId: yt, width: '100%', height: '100%', playerVars: { playsinline: 1, rel: 0 },
        events: {
          onReady: () => { if (!dead) pl.current = p },
          onStateChange: (e: { data: number }) => { if (!dead) { setOn(e.data === 1); setBusy(e.data === 1) } },
          onError: (e: { data: number }) => { if (!dead) setBad(e.data === 101 || e.data === 150 ? '這支影片不開放在別的地方播放，換一支試試。' : '影片打不開，看看網址對不對。') },
        },
      })
    }, () => { if (!dead) setBad('YouTube 沒有連上，請確認網路。') })
    const id = setInterval(() => {
      const p = pl.current, s = live.current, tt = times.current
      if (!p?.getCurrentTime || !s.on || s.marking) return
      const n = lineAt(tt, p.getCurrentTime())
      if (n < 0 || n === s.i) return
      if (s.again && n === s.i + 1 && tt[s.i] != null) p.seekTo(tt[s.i]!, true); else setI(n)
    }, 150)
    return () => { dead = true; clearInterval(id); setBusy(false); try { pl.current?.destroy() } catch { /* 已經關掉了 */ } pl.current = null }
  }, [yt, reload])

  // 登入付費的 YouTube:登入或登出後重新載入影片,新的狀態才會生效
  useEffect(() => { if (native && yt) ytLogin.status().then(r => setAcc(r.signedIn), () => {}) }, [yt])
  const account = async (what: 'open' | 'logout') => {
    pause(); setAccMsg('')
    try {
      const r = await ytLogin[what]()
      setAcc(r.signedIn); setReload(n => n + 1)
      setAccMsg(what === 'logout' ? '已經登出了。' : r.signedIn ? '登入好了，按播放試試看。' : r.rejected ? 'Google 不讓 App 裡面登入，這個方法不能用。影片還是可以照常播。' : '還沒有登入，影片還是可以照常播。')
    } catch { setAccMsg('登入畫面沒有打開，再按一次試試。') }
  }

  const jump = (n: number) => {
    if (n < 0 || n >= lines.length) return
    if (!yt) return read(n)
    setI(n)
    const at = t[n]
    if (sync) return
    if (at != null && !marking) { pl.current?.seekTo(at, true); pl.current?.playVideo() }
  }
  const mark = () => {
    const now = pl.current?.getCurrentTime?.()
    if (now === undefined) return
    // 只留下這句之前的時間,重新對時不會和舊的混在一起
    const nt = lines.map((_, k) => (k < i ? t[k] ?? null : k === i ? Math.max(0, now - 0.25) : null))
    video!.save({ t: nt })
    if (i + 1 < lines.length) setI(i + 1); else { setMarking(false); setI(0) }
  }
  // 整首一起往前或往後挪
  const shift = (d: number) => video!.save({ t: lines.map((_, k) => (t[k] == null ? null : Math.max(0, +(t[k]! + d).toFixed(2)))) })
  const first = t.findIndex(x => x !== null)
  const startSync = () => { setI(first); setSync(true); pl.current?.seekTo(Math.max(0, t[first]! - 10), true); pl.current?.playVideo() }
  const endSync = () => { const now = pl.current?.getCurrentTime?.(); if (now === undefined) return; shift(now - 0.25 - t[i]!); setSync(false) }
  const speed = () => { const s = !slow; setSlow(s); live.current.slow = s; if (yt) pl.current?.setPlaybackRate?.(s ? 0.75 : 1); else if (on) read(i) }

  return <main className={yt ? 'sing vid' : 'sing'}><Head title={title} back={back} />
    {yt && <div className="video" ref={box} />}
    {bad && <p className="note warn" role="alert">{bad}</p>}
    {native && yt && acc !== null && !marking && !sync && <details className="card"><summary>{acc ? 'YouTube 已登入' : '影片有廣告？'}</summary>{acc ? <><p>如果這個帳號是付費會員，影片應該不會有廣告。</p><button className="btn plain" onClick={() => account('logout')}>登出 YouTube</button></> : <><p>有付費的 YouTube 帳號，可以在這裡登入。</p><p className="muted">打開的是 Google 的登入頁，密碼不會存在這個 App。登入完按右上角的「完成」。</p><button className="btn" onClick={() => account('open')}>登入 YouTube</button></>}{accMsg && <p className="note" role="status">{accMsg}</p>}</details>}
    {video && !yt && <details className="card"><summary>加上 YouTube 影片，跟著原曲唱</summary><p className="muted">在 YouTube 按「分享」，複製連結，貼到這裡。</p><label>影片連結<input value={link} onChange={e => setLink(e.target.value)} inputMode="url" placeholder="https://youtu.be/…" /></label>{link && !videoId(link) && <p className="note warn">這看起來不像 YouTube 連結。</p>}<button className="btn" disabled={!videoId(link)} onClick={() => { pause(); video.save({ yt: videoId(link)!, t: [] }); setI(0) }}>用這支影片</button></details>}
    {timed && !marking && !sync && <details className="card"><summary>歌詞和歌聲對不上？</summary><p>按一次就會把整首一起對好，不用一句一句調。</p><button className="btn" onClick={startSync}>從頭對一次</button><p className="muted">只差一點點的話：</p><div className="row nowrap"><button className="btn plain" onClick={() => shift(0.5)}>歌詞慢一點</button><button className="btn plain" onClick={() => shift(-0.5)}>歌詞快一點</button></div></details>}
    {yt && !timed && !marking && <div className="note"><p>要先對一次時間，歌詞才會跟著跑。播放影片，每唱到新的一句就按一下，只要做一次。</p><button className="btn" onClick={() => { setI(0); setMarking(true); pl.current?.seekTo(0, true); pl.current?.playVideo() }}>開始對時間</button></div>}
    <p className="muted small">👆 點一句，就從那句開始。</p>
    <div ref={list} className="lyrics">{lines.map((x, n) => <button key={n} className={'ly ' + (n === i ? 'now' : '')} aria-current={n === i || undefined} onClick={() => jump(n)}><Lyric s={x.j} parts={x.parts} />{n === i && !set.lyRoma && <><br />{x.parts ? set.romaji && <span className="muted">{x.parts.map((p, k) => kanaRoma(p.s, p.tail, x.parts![k + 1]?.s).flatMap(g => g.c.map(c => c.r)).join('')).filter(Boolean).join(' ')}</span> : <Roma s={x.j} sent />}</>}{zh && x.z && <div className="muted">{x.z}</div>}</button>)}</div>
    {yt && !marking && !sync && <details className="card"><summary>影片設定</summary><div className="opts">
        {timed && <button className="btn plain small" onClick={() => { pause(); setI(0); setMarking(true); pl.current?.seekTo(0, true); pl.current?.playVideo() }}>重新對時間</button>}
        {yt && <button className="btn plain small" onClick={() => { pause(); video!.save({ yt: undefined, t: undefined }); setI(0) }}>拿掉影片，改用朗讀</button>}
    </div></details>}
    <div className="sheet deck" ref={deck}><div>
      {sync ? <>
        <p className="center">聽到放大的這句開始唱，就按一下</p>
        <button className="btn main" onClick={endSync}>開始唱了</button>
        <button className="btn plain" onClick={() => setSync(false)}>先不要對</button>
      </> : marking ? <>
        <p className="center">唱到放大的那一句時，按一下（{i + 1}/{lines.length}）</p>
        <button className="btn main" onClick={mark}>這句開始了</button>
        <div className="row"><button className="btn plain grow" disabled={!i} onClick={() => { const b = i - 1; setI(b); const at = t[b]; if (at != null) pl.current?.seekTo(Math.max(0, at - 3), true) }}>退回一句</button><button className="btn plain grow" onClick={() => { setMarking(false); setI(0) }}>先到這裡</button></div>
      </> : <>
        <div className="row nowrap"><button className="btn plain grow" disabled={!i} onClick={() => jump(i - 1)}>上一句</button><button className="btn main grow" onClick={() => { if (on) pause(); else if (yt) pl.current?.playVideo?.(); else read(i) }}>{on ? '暫停' : '播放'}</button><button className="btn plain grow" disabled={i + 1 >= lines.length} onClick={() => jump(i + 1)}>下一句</button></div>
        <div className="seg"><button aria-pressed={again} onClick={() => setAgain(!again)}>重複這句</button><button aria-pressed={slow} onClick={speed}>放慢</button><button aria-pressed={!!set.lyRoma} onClick={() => put({ set: { ...get().set, lyRoma: !set.lyRoma } })}>拼音</button>{lines.some(x => x.z) && <button aria-pressed={zh} onClick={() => setZh(!zh)}>中文</button>}</div>
      </>}
    </div></div>
  </main>
}
