import { useEffect, useState } from 'react'
import { parseRuby, romaji, surface } from '../lib/kana'
import { play } from '../lib/audio'
import { useStore } from '../lib/store'
import type { Item } from '../lib/course'

/** 日文加上漢字唸法;空格處稍微斷開 */
export function Jp({ s, cls = '' }: { s: string; cls?: string }) {
  return <span lang="ja" className={cls}>{s.split(' ').map((w, i) => <span key={i} className={s.includes(' ') ? 'wd' : ''}>{parseRuby(w).map((g, j) => (g.r ? <ruby key={j}>{g.t}<rt>{g.r}</rt></ruby> : <span key={j}>{g.t}</span>))}</span>)}</span>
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
  return <div className="top">{back && <button className="btn plain" onClick={back}>← 返回</button>}<h1 style={{ flex: 1 }}>{title}</h1>{right}</div>
}
export const go = (h: string) => { location.hash = h }
export function useHash() {
  const [h, set] = useState(() => decodeURIComponent(location.hash.slice(1)))
  useEffect(() => { const f = () => { set(decodeURIComponent(location.hash.slice(1))); scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h
}
