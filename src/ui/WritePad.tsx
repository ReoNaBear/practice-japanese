import { useEffect, useMemo, useRef, useState } from 'react'
import { strokes } from '../lib/course'
import { checkFree, checkStroke, type P } from '../lib/strokes'

const cache = new Map<string, P[][]>()
function refOf(ch: string): P[][] {
  if (!cache.has(ch)) cache.set(ch, strokes[ch].map(d => {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    p.setAttribute('d', d)
    const n = p.getTotalLength()
    return Array.from({ length: 40 }, (_, i) => { const q = p.getPointAtLength((n * i) / 39); return [q.x, q.y] as P })
  }))
  return cache.get(ch)!
}
const line = (p: P[]) => p.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('')
type Mode = 'show' | 'trace' | 'free'

/** 手寫練習:看筆順 → 描一描 → 自己寫 */
export function WritePad({ ch, onDone, exam }: { ch: string; onDone?: () => void; exam?: (ok: boolean) => void }) {
  const ref = useMemo(() => refOf(ch), [ch])
  const [mode, setMode] = useState<Mode>(exam ? 'free' : 'show')
  const [ink, setInk] = useState<P[][]>([])
  const [cur, setCur] = useState<P[]>([])
  const [frame, setFrame] = useState(0)
  const [msg, setMsg] = useState<{ t: string; ok?: boolean }>({ t: '' })
  const [done, setDone] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const pen = useRef<P[] | null>(null)

  const start = (m: Mode) => {
    setMode(m); setInk([]); setCur([]); setDone(false); pen.current = null; setFrame(0)
    setMsg({ t: m === 'show' ? '先看看怎麼寫' : m === 'trace' ? '從圓點開始，跟著淺色的線描' : '憑印象寫寫看，寫完按「寫好了」' })
  }
  useEffect(() => start(exam ? 'free' : 'show'), [ch])
  // 筆順示範:一畫約 0.9 秒
  useEffect(() => {
    if (mode !== 'show' || frame >= ref.length * 40) return
    const t = setTimeout(() => setFrame(f => f + 1), frame % 40 === 0 && frame ? 380 : 22)
    return () => clearTimeout(t)
  }, [mode, frame, ref])

  const at = (e: React.PointerEvent): P => { const r = svg.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 109, ((e.clientY - r.top) / r.height) * 109] }
  const down = (e: React.PointerEvent) => {
    if (mode === 'show' || done || pen.current || !e.isPrimary) return
    svg.current!.setPointerCapture(e.pointerId); pen.current = [at(e)]; setCur(pen.current)
  }
  const move = (e: React.PointerEvent) => { if (pen.current && e.isPrimary) { pen.current = [...pen.current, at(e)]; setCur(pen.current) } }
  const up = (e: React.PointerEvent) => {
    const p = pen.current
    if (!p || !e.isPrimary) return
    pen.current = null; setCur([])
    const len = p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0)
    if (len < 3) return
    if (mode === 'free') return setInk([...ink, p])
    const i = ink.length, v = checkStroke(p, ref[i])
    if (v !== 'ok') return setMsg({ t: v === 'reverse' ? '方向反過來，從圓點那一頭開始' : '沒關係，再描一次，從圓點開始' })
    setInk([...ink, ref[i]])
    if (i + 1 === ref.length) { setDone(true); setMsg({ t: '描得很好！', ok: true }) } else setMsg({ t: `很好，換第 ${i + 2} 畫` })
  }
  const check = () => { const r = checkFree(ink, ref); setMsg({ t: r.msg, ok: r.ok }); setDone(true); exam?.(r.ok) }
  const shown = Math.floor(frame / 40), part = frame % 40
  const ghost = mode !== 'free' || done
  const next = mode === 'trace' && !done ? ref[ink.length] : null
  return (
    <div className="card">
      {!exam && <div className="seg" role="group" aria-label="練習方式">
        {([['show', '看筆順'], ['trace', '描一描'], ['free', '自己寫']] as const).map(([m, t]) => <button key={m} aria-pressed={mode === m} onClick={() => start(m)}>{t}</button>)}
      </div>}
      <svg ref={svg} className="pad" viewBox="0 0 109 109" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { pen.current = null; setCur([]) }} role="img" aria-label={`手寫格 ${ch}`} data-mode={mode}>
        <path d="M54.5 4V105M4 54.5H105" stroke="#d9dacb" strokeWidth=".6" strokeDasharray="3 3" />
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          {ghost && ref.map((r, i) => <path key={i} d={line(r)} stroke="#d5dccb" strokeWidth="7" />)}
          {mode === 'show' && ref.map((r, i) => (i < shown || (i === shown && part > 1) ? <path key={i} d={line(i < shown ? r : r.slice(0, part))} stroke="#3f6b59" strokeWidth="6" /> : null))}
          {next && <><path d={line(next)} stroke="#a9c4ae" strokeWidth="7" /><circle cx={next[0][0]} cy={next[0][1]} r="4.5" fill="#8a6a26" /></>}
          {ink.map((r, i) => <path key={i} d={line(r)} stroke="#3f6b59" strokeWidth="5.5" />)}
          {cur.length > 0 && <path d={line(cur)} stroke="#3f6b59" strokeWidth="5.5" />}
        </g>
        {mode === 'show' && ref.map((r, i) => (i <= shown ? <text key={i} x={Math.max(5, r[0][0] - 6)} y={Math.max(9, r[0][1] - 3)} fontSize="8" fill="#7a5a1c" fontWeight="700">{i + 1}</text> : null))}
      </svg>
      <p className={'note center ' + (msg.ok ? 'good' : '')} role="status">{msg.t}</p>
      <div className="row" style={{ justifyContent: 'center' }}>
        {mode === 'show' && <><button className="btn plain" onClick={() => start('show')}>再看一次</button><button className="btn" onClick={() => start('trace')}>我來描描看</button></>}
        {mode === 'trace' && <><button className="btn plain" onClick={() => start('trace')}>重來</button>{done && <button className="btn" onClick={() => start('free')}>自己寫寫看</button>}</>}
        {mode === 'free' && !done && exam && <button className="btn plain" onClick={() => { setDone(true); setMsg({ t: '看看淺色的字，下次再寫' }); exam(false) }}>想不起來</button>}
        {mode === 'free' && !done && <><button className="btn plain" disabled={!ink.length} onClick={() => setInk(ink.slice(0, -1))}>擦掉一畫</button><button className="btn" disabled={!ink.length} onClick={check}>寫好了</button></>}
        {mode === 'free' && done && !exam && <button className="btn" onClick={() => start('free')}>再寫一次</button>}
      </div>
      {onDone && <button className="btn main" onClick={onDone}>下一步</button>}
    </div>
  )
}
