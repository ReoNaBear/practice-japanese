import { useEffect, useRef, useState } from 'react'
import { kanaRoma, parseRuby, partsOf, reading, romaji, surface, type Part } from '../lib/kana'
import { play, stop } from '../lib/audio'
import { get, put, useStore } from '../lib/store'
import type { Item } from '../lib/course'

/** 日文加上漢字唸法;空格處稍微斷開 */
export function Jp({ s, cls = '' }: { s: string; cls?: string }) {
  return <span lang="ja" className={cls}>{s.split(' ').map((w, i) => <span key={i} className={s.includes(' ') ? 'wd' : ''}>{parseRuby(w).map((g, j) => (g.r ? <ruby key={j}>{g.t}<rt>{g.r}</rt></ruby> : <span key={j}>{g.t}</span>))}</span>)}</span>
}
/** 每個假名上面加羅馬拼音 */
export function KanaRoma({ s, tail, next }: Part & { next?: string }) {
  return <span lang="ja" className="kr">{kanaRoma(s, tail, next).map((g, i) => { const cs = g.c.map((c, k) => <span key={k} className="c"><i aria-hidden>{c.r || '\u00a0'}</i>{c.k}</span>); return g.t ? <span key={i} className="k"><span className="f">{cs}</span>{g.t}</span> : <span key={i}>{cs}</span> })}</span>
}
/** 一句歌詞:照開關決定假名上要不要有羅馬拼音 */
export function Lyric({ s, parts }: { s: string; parts?: Part[] }) {
  if (!useStore().set.lyRoma) return <Jp s={s} cls="jp mid" />
  const ps = parts ?? partsOf(s)
  return <span className="jp mid">{ps.map((p, i) => <span key={i} className={parts ? '' : 'wd'}><KanaRoma {...p} next={ps[i + 1]?.s} /></span>)}</span>
}
export function RomaSwitch() {
  const on = !!useStore().set.lyRoma
  return <button className="switch" role="switch" aria-checked={on} onClick={() => put({ set: { ...get().set, lyRoma: !on } })}><span className="grow">羅馬拼音</span><span className="muted small">{on ? '開' : '關'}</span><i aria-hidden /></button>
}
export function Roma({ s, sent }: { s: string; sent?: boolean }) {
  return useStore().set.romaji ? <span className="muted">{romaji(s, sent)}</span> : null
}
export const playItem = (w: Item, slow?: boolean) => play(w.a, surface(w.j), slow)
export function Listen({ w }: { w: Item }) {
  return <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => playItem(w)}>🔊 聽聽看</button><button className="btn plain" onClick={() => playItem(w, true)}>慢慢唸</button></div>
}
export function Bar({ v }: { v: number }) {
  return <div className="bar" role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${v * 100}%` }} /></div>
}
export function Head({ title, back, right }: { title: string; back?: () => void; right?: React.ReactNode }) {
  return <header className="head">{back && <button className="btn plain" onClick={back}>← 返回</button>}<h1 style={{ flex: 1 }}>{title}</h1>{right}</header>
}
export const go = (h: string) => { location.hash = h }
export function useHash() {
  const [h, set] = useState(() => decodeURIComponent(location.hash.slice(1)))
  useEffect(() => { const f = () => { set(decodeURIComponent(location.hash.slice(1))); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h
}

/** 高低音:線在上面唸高,掉下來唸低 */
export function Pitch({ w }: { w: Item }) {
  if (w.p === undefined) return null
  const m = reading(w.j).match(/[^ぁぃぅぇぉゃゅょァィゥェォャュョ][ぁぃぅぇぉゃゅょァィゥェォャュョ]?/g) ?? [], p = w.p
  const high = (i: number) => (p === 0 ? i > 0 : p === 1 ? i === 0 : i > 0 && i < p)
  return <div className="pitch" lang="ja" aria-label={`高低音，${p === 0 ? '低起之後保持高' : p === 1 ? '第一拍高，之後低' : `到第 ${p} 拍高，之後低`}`}>{m.map((x, i) => <span key={i} className={(high(i) || (m.length === 1 && p === 0) ? 'hi' : 'lo') + (p > 0 && i === p - 1 ? ' drop' : '') + (i > 0 && high(i) && !high(i - 1) ? ' rise' : '')}>{x}</span>)}</div>
}

/** 錄下自己的聲音和示範比較;只留在記憶體,離開就消失 */
export function Record({ w }: { w: Item }) {
  const [st, setSt] = useState<'idle' | 'wait' | 'on' | 'bad'>('idle')
  const [url, setUrl] = useState('')
  const rec = useRef<MediaRecorder | null>(null), alive = useRef(true), mine = useRef<HTMLAudioElement | null>(null)
  const off = () => { if (rec.current?.state === 'recording') rec.current.stop() }
  useEffect(() => { alive.current = true; return () => { alive.current = false; off(); mine.current?.pause() } }, [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])
  if (!globalThis.MediaRecorder || !navigator.mediaDevices) return null
  const start = async () => {
    stop(); mine.current?.pause(); setSt('wait')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) return s.getTracks().forEach(t => t.stop())
      const r = new MediaRecorder(s), parts: Blob[] = []
      r.ondataavailable = e => { parts.push(e.data) }
      r.onstop = () => { s.getTracks().forEach(t => t.stop()); if (alive.current) { setUrl(URL.createObjectURL(new Blob(parts, { type: r.mimeType }))); setSt('idle') } }
      rec.current = r; r.start(); setSt('on'); setTimeout(() => r.state === 'recording' && r.stop(), 12000)
    } catch { if (alive.current) setSt('bad') }
  }
  return <div className="opts center">
    <div className="row" style={{ justifyContent: 'center' }}>
      {st === 'on' ? <button className="btn main" style={{ width: 'auto' }} onClick={off}>唸完了，停止錄音</button> : <button className="btn plain" disabled={st === 'wait'} onClick={start}>🎤 {st === 'wait' ? '準備中…' : url ? '再錄一次' : '錄下我唸的'}</button>}
      {url && st !== 'on' && <><button className="btn" onClick={() => { stop(); mine.current?.pause(); mine.current = new Audio(url); mine.current.play() }}>聽我唸的</button><button className="btn plain" onClick={() => { mine.current?.pause(); playItem(w) }}>聽示範</button></>}
    </div>
    {st === 'bad' && <p className="note warn">沒辦法使用麥克風。請在瀏覽器或手機設定裡允許麥克風，再試一次。</p>}
  </div>
}
