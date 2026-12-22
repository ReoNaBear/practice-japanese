import { useState } from 'react'
import { stages, type Item } from '../lib/course'
import { go, Head, Jp, Listen, playItem, Roma } from '../ui/bits'
/** 會話小抄:點一句就放大,可以直接拿給店員看 */
export function Talk() {
  const [big, setBig] = useState<Item | null>(null)
  const talks = stages.find(s => s.id === 'ta')!.lessons
  const groups = [...stages.find(s => s.id === 'li')!.lessons, ...stages.find(s => s.id === 'st')!.lessons].filter(l => l.sents.length)
  if (big) return <main><Head title="給對方看" back={() => setBig(null)} /><div className="card center"><Jp s={big.j} cls="jp big" /><Roma s={big.j} sent /><h2>{big.z}</h2><Listen w={big} /></div></main>
  return <main><Head title="旅行會話" right={<button className="btn plain" onClick={() => go('set')}>設定</button>} /><p className="muted">點一句就會放大和發音，出國時可以直接拿給店員看。</p>
    <details className="card"><summary>情境對話，換你說說看</summary><div className="opts">{talks.map(l => <button key={l.id} className="item" onClick={() => go('lesson/' + l.id)}><span className="grow">{l.title}</span><span aria-hidden>›</span></button>)}</div></details>
    {groups.map(l => <details key={l.id} className="card"><summary>{l.title}</summary><div className="opts">{l.sents.map(s => <button key={s.j} className="item" onClick={() => { setBig(s); playItem(s) }}><span className="grow"><b>{s.z}</b><br /><Jp s={s.j} cls="jp mid" /></span></button>)}</div></details>)}
  </main>
}
