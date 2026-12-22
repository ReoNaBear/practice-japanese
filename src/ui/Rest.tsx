import { useEffect, useRef, useState } from 'react'
import { chime, isPlaying, stopAll } from '../lib/audio'
import { get, put, today, useStore } from '../lib/store'
import { BREAK, IDLE, tick, type Timer } from '../lib/rest'

const KEY = 'mama-timer'
const load = (): Timer => { try { const t = JSON.parse(localStorage.getItem(KEY)!); if (Number.isFinite(t.sec) && Number.isFinite(t.last)) return t } catch { /* 沒有紀錄就從零開始 */ } return { sec: 0, last: Date.now() } }

export function Rest() {
  const { rest } = useStore().set
  const t = useRef(load()), touch = useRef(Date.now()), box = useRef<HTMLDivElement>(null)
  const [until, setUntil] = useState(0)
  const [left, setLeft] = useState(0)
  const save = (n: Timer) => { t.current = n; localStorage.setItem(KEY, JSON.stringify(n)) }
  useEffect(() => {
    const hit = () => { touch.current = Date.now() }
    const evs = ['pointerdown', 'keydown', 'scroll'] as const
    evs.forEach(e => addEventListener(e, hit, { passive: true }))
    return () => evs.forEach(e => removeEventListener(e, hit))
  }, [])
  useEffect(() => {
    const id = setInterval(() => {
      const now = Date.now()
      if (until) { setLeft(Math.max(0, Math.ceil((until - now) / 1000))); return }
      const before = t.current.sec
      const n = tick(t.current, now, document.visibilityState === 'visible' && (now - touch.current < IDLE * 1000 || isPlaying()))
      save(n)
      if (n.sec > before) { const d = today(), m = get().mins; if (Math.floor(n.sec / 60) > Math.floor(before / 60)) put({ mins: { ...m, [d]: (m[d] ?? 0) + 1 } }) }
      if (n.sec >= rest * 60) { stopAll(); chime(); setLeft(BREAK); setUntil(now + BREAK * 1000) }
    }, 1000)
    return () => clearInterval(id)
  }, [until, rest])
  useEffect(() => { if (until) box.current?.focus() }, [until])
  if (!until) return null
  const end = (sec: number) => { save({ sec, last: Date.now() }); touch.current = Date.now(); setUntil(0) }
  return (
    <div className="over" role="dialog" aria-modal="true" aria-labelledby="rest-t" ref={box} tabIndex={-1}>
      <div className="center">
        <div style={{ fontSize: '4rem' }} aria-hidden>🍵</div>
        <h1 id="rest-t">學了 {rest} 分鐘，休息一下吧</h1>
        <p>起來走一走、喝口水，看看窗外遠一點的地方，讓眼睛放鬆。</p>
        <p className="jp big" style={{ fontVariantNumeric: 'tabular-nums' }}>{left ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : '休息夠了，歡迎回來'}</p>
        <button className="btn main" onClick={() => end(0)}>我休息好了</button>
        {left > 0 && <button className="btn plain" onClick={() => end(Math.max(0, rest * 60 - 300))}>再 5 分鐘就好</button>}
      </div>
    </div>
  )
}
