import { useEffect, useRef, useState } from 'react'
import type { Item } from '../lib/course'
import { canHear, check, hear, hearCancel, hearDone, type Verdict } from '../lib/speech'
import { Jp } from './bits'

const WHY: Record<string, string> = {
  mic: '還沒有允許使用麥克風。請到手機設定裡允許，再試一次。',
  net: '語音辨識需要網路，等一下再試試。',
  quiet: '沒有聽到聲音，靠近手機一點，再說一次。',
  lang: '手機的語音辨識還沒有日文。請到手機設定的語音輸入，加上日文。',
  none: '這支手機沒有語音辨識，可以改用錄音，自己聽聽看。',
}
/** 說一次,看手機聽成什麼 */
export function Speak({ w }: { w: Item }) {
  const [can, setCan] = useState(false), [st, setSt] = useState<'idle' | 'on' | 'think'>('idle'), [v, setV] = useState<Verdict | null>(null), [bad, setBad] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; canHear().then(x => { if (alive.current) setCan(x) }); return () => { alive.current = false; hearCancel() } }, [])
  if (!can) return null
  const start = async () => {
    setBad(''); setV(null); setSt('on')
    try {
      const xs = await hear(); if (!alive.current) return
      if (!xs.length) throw { code: 'quiet' }
      setSt('think'); const r = await check(w.j, xs); if (alive.current) setV(r)
    } catch (e) { const c = (e as { code?: string }).code ?? ''; if (alive.current && c !== 'cancel') setBad(WHY[c] ?? '這次沒有聽清楚，再試一次就好。') }
    if (alive.current) setSt('idle')
  }
  return <div className="opts center" data-speak={v ? Math.round(v.rate * 100) : ''}>
    {st === 'on' ? <button className="btn main" onClick={hearDone}>正在聽…說完按這裡</button> : <button className="btn plain" disabled={st === 'think'} onClick={start}>{st === 'think' ? '正在比對…' : v || bad ? '🗣 再說一次' : '🗣 說給手機聽'}</button>}
    {bad && <p className="note warn" role="status">{bad}</p>}
    {v && <div className={'note ' + (v.rate >= 0.85 ? 'good' : 'warn')} role="status"><p><b>{v.rate >= 0.85 ? '聽懂了，說得很清楚！' : v.rate >= 0.5 ? '大部分聽懂了' : '這次聽成別的了，慢慢再說一次'}</b></p><p>手機聽到：<span lang="ja">{v.heard}</span></p>
      {v.rate < 0.85 && v.rate >= 0.5 && v.bits.some(b => !b.ok) && <p>再練一下：{v.bits.filter(b => !b.ok).map((b, i) => <span key={i}><Jp s={b.j} />　</span>)}</p>}</div>}
  </div>
}
