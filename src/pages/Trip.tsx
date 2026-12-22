import { useState } from 'react'
import { allergens, phrases, sentIndex, stages, type Item } from '../lib/course'
import { get, put, useStore, type State } from '../lib/store'
import { go, Head, Jp, Listen, playItem, Roma } from '../ui/bits'

const setTrip = (p: Partial<State['trip']>) => put({ trip: { ...get().trip, ...p } })
/** 兩樣用「と」,三樣以上用「、」 */
export function allergyLine(js: string[]): Item {
  const xs = allergens.filter(a => js.includes(a.j)), sep = xs.length === 2 ? 'と ' : '、 '
  return { j: `私[わたし]は ${xs.map(x => x.j).join(sep)}の アレルギーが あります。 これに 入[はい]って いますか。`, z: `我對${xs.map(x => x.z.split('、')[0]).join('、')}過敏，這裡面有嗎？`, a: '' }
}
type Big = { w: Item; extra?: string }
function Show({ b, back }: { b: Big; back: () => void }) {
  const fav = useStore().trip.fav, on = fav.includes(b.w.j)
  return <main><Head title="給對方看" back={back} /><div className="card center"><Jp s={b.w.j} cls="jp big" />{b.extra && <p lang="ja" className="jp mid" style={{ whiteSpace: 'pre-wrap', userSelect: 'text' }}>{b.extra}</p>}<Roma s={b.w.j} sent /><h2>{b.w.z}</h2><Listen w={b.w} />
    {sentIndex.has(b.w.j) && <button className="btn plain" aria-pressed={on} onClick={() => setTrip({ fav: on ? fav.filter(x => x !== b.w.j) : [b.w.j, ...fav] })}>{on ? '★ 已放進小抄' : '☆ 放進我的小抄'}</button>}</div></main>
}
const Sent = ({ s, open }: { s: Item; open: (b: Big) => void }) => <button className="item" onClick={() => { open({ w: s }); playItem(s) }}><span className="grow"><b>{s.z}</b><br /><Jp s={s.j} cls="jp mid" /></span></button>
const Link = ({ to, t, d }: { to: string; t: string; d: string }) => <button className="item" onClick={() => go(to)}><span className="grow"><b>{t}</b><br /><span className="muted small">{d}</span></span><span aria-hidden>›</span></button>

export function Trip() {
  const [big, setBig] = useState<Big | null>(null)
  const talks = stages.find(s => s.id === 'ta')!.lessons
  const groups = stages.filter(s => s.id === 'li' || s.id === 'st').flatMap(s => s.lessons).filter(l => l.sents.length)
  if (big) return <Show b={big} back={() => setBig(null)} />
  return <main><Head title="旅行" right={<button className="btn plain" onClick={() => go('set')}>設定</button>} />
    <Link to="notes" t="我的小抄" d="過敏、飯店地址、緊急聯絡人和常用句子" />
    <Link to="price" t="聽價錢" d="聽店員說多少錢" /><Link to="drill/sign" t="認招牌" d="店門口、車站、菜單上的字" />
    <h2>旅行會話</h2><p className="muted">點一句就會放大和發音，可以直接拿給店員看。</p>
    <details className="card"><summary>情境對話，換你說說看</summary><div className="opts">{talks.map(l => <button key={l.id} className="item" onClick={() => go('lesson/' + l.id)}><span className="grow">{l.title}</span><span aria-hidden>›</span></button>)}</div></details>
    {groups.map(l => <details key={l.id} className="card"><summary>{l.title}</summary><div className="opts">{l.sents.map(s => <Sent key={s.j} s={s} open={setBig} />)}</div></details>)}
  </main>
}

export function Notes() {
  const { trip } = useStore()
  const [big, setBig] = useState<Big | null>(null)
  if (big) return <Show b={big} back={() => setBig(null)} />
  const favs = trip.fav.flatMap(j => sentIndex.get(j) ?? []), al = trip.allergy.length ? allergyLine(trip.allergy) : null
  const Box = ({ k, t, hint }: { k: 'hotel' | 'sos' | 'med'; t: string; hint: string }) => <div className="card"><h2>{t}</h2><textarea style={{ minHeight: '5.5rem' }} aria-label={t} placeholder={hint} defaultValue={trip[k]} onBlur={e => setTrip({ [k]: e.target.value.trim() })} onChange={e => { if (!e.target.value) setTrip({ [k]: '' }) }} />{trip[k] ? <button className="btn" onClick={() => { setBig({ w: phrases[k], extra: trip[k] }); playItem(phrases[k]) }}>放大給對方看</button> : <p className="muted small">寫好後點一下旁邊空白處，就會出現「放大給對方看」。</p>}</div>
  return <main><Head title="我的小抄" back={() => go('talk')} /><p className="muted">只存在這台手機裡，沒有網路也看得到。</p>
    <div className="card"><h2>我對什麼過敏</h2><div className="chips">{allergens.map(a => { const on = trip.allergy.includes(a.j); return <button key={a.j} className={'chip pick ' + (on ? 'on' : '')} aria-pressed={on} onClick={() => setTrip({ allergy: on ? trip.allergy.filter(x => x !== a.j) : [...trip.allergy, a.j] })}>{on ? '✓ ' : ''}{a.z}</button> })}</div>
      {al && <><Jp s={al.j} cls="jp mid" /><p>{al.z}</p><button className="btn" onClick={() => setBig({ w: al })}>放大給店員看</button><p className="muted small">嚴重過敏的人，請再和店家確認一次，不要只靠這張小抄。</p></>}</div>
    {Box({ k: 'hotel', t: '飯店名稱和地址', hint: '貼上訂房信裡的日文名稱和地址' })}
    {Box({ k: 'med', t: '正在吃的藥', hint: '藥名，最好寫英文學名' })}
    {Box({ k: 'sos', t: '緊急聯絡人', hint: '姓名和電話，記得加國碼 +886' })}
    <div className="card"><h2>收藏的句子</h2>{favs.length ? <div className="opts">{favs.map(s => <Sent key={s.j} s={s} open={setBig} />)}</div> : <p className="muted">在「旅行會話」點開一句，按「放進我的小抄」，就會出現在這裡。</p>}</div>
    <p className="note">在日本，救護車和火警撥 <b>119</b>，警察撥 <b>110</b>。</p>
  </main>
}
