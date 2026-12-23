import { useEffect, useMemo, useRef, useState } from 'react'
import { kanaAudio, lessons, type Item, type Sign } from '../lib/course'
import { play } from '../lib/audio'
import { hasKanji, reading, romaji, surface, toHira } from '../lib/kana'
import { WritePad } from './WritePad'
import { Bar, Jp, playItem, Roma } from './bits'

export type Q = { key: string; type: 'hear' | 'mean' | 'say' | 'kana' | 'order' | 'write' | 'sign' | 'read' | 'look' | 'fill' | 'roma'; item?: Item; ch?: string; pool: string[]; ans?: string; blank?: string; why?: string; hint?: string }
export const shuffle = <T,>(a: T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
export const playKana = (k: string, slow?: boolean) => play(kanaAudio[toHira(k)], k, slow)

/** 選項:答案加上三個意思(或聲音)不同的 */
function pick(ans: string, pool: string[], same: (x: string) => string): string[] {
  const seen = new Set([same(ans)]), out = [ans]
  for (const x of shuffle(pool)) { if (out.length === 4) break; if (!seen.has(same(x))) { seen.add(same(x)); out.push(x) } }
  return shuffle(out)
}
/** 意思有重疊的不能當錯誤選項,例如「好像…」和「好像、聽說…」 */
const bits = (z: string) => z.replace(/（.*?）|…+/g, '').split(/[、；，]/).map(x => x.trim()).filter(Boolean)
export const overlap = (a: string, b: string) => bits(a).some(x => bits(b).some(y => x === y || (x.length > 1 && y.includes(x)) || (y.length > 1 && x.includes(y))))
export function wordQ(w: Item, near: Item[], i: number): Q {
  const all = lessons.flatMap(l => l.words)
  const pool = [...near, ...shuffle(all).slice(0, 12)].filter(x => reading(x.j) !== reading(w.j) && !overlap(x.z, w.z))
  const type = (['mean', 'hear', 'say'] as const)[i % 3]
  return { key: 'w:' + w.j, type, item: w, pool: type === 'say' ? pool.map(x => x.j) : pool.map(x => x.z) }
}
export const kanaQ = (k: string, near: string[]): Q => ({ key: 'k:' + k, type: 'kana', ch: k, pool: near })
/** を和お、ぢ和じ聽起來一樣,不能同時當選項 */
const soundOf = (r: string) => (r === 'wo' ? 'o' : r)
/** 看字選唸法 */
export const romaQ = (k: string, near: string[]): Q => ({ key: 'k:' + k, type: 'roma', ch: k, ans: romaji(k), pool: near.map(x => romaji(x)) })
export const writeQ = (k: string, near: string[]): Q => ({ key: 'k:' + k, type: 'write', ch: k, pool: near })
export const orderQ = (s: Item): Q => ({ key: 's:' + s.j, type: 'order', item: s, pool: [] })

/** 有空格的句子 */
export function Blank({ s, fill = '　？　' }: { s: string; fill?: string }) {
  // 後面的標點跟著空格走,不要單獨掉到下一行
  const [a, b] = s.split('___'), mark = b.match(/^[、。？]+/)?.[0] ?? '', rest = b.slice(mark.length).trim()
  return <span className="jp mid">{a && <Jp s={a} />}<span lang="ja" className="wd"><b className="blank">{fill.includes('[') ? <Jp s={fill} /> : fill}</b>{mark}</span>{rest && <Jp s={rest} />}</span>
}
/** 畫出來的招牌:考試時不標唸法,和真的一樣 */
export function SignBoard({ s }: { s: Sign }) {
  return <div className={'board ' + s.kind} lang="ja"><b>{surface(s.j)}</b>{s.sub && <span>{s.sub}</span>}</div>
}

/** 一題一題來;答錯的放到最後再試一次,第一次作答才算進複習成績 */
export function Quiz({ qs, onAnswer, onDone }: { qs: Q[]; onAnswer?: (key: string, ok: boolean) => void; onDone: (right: number) => void }) {
  const [list, setList] = useState(qs)
  const [i, setI] = useState(0)
  const [got, setGot] = useState<string | null>(null)
  const [built, setBuilt] = useState<number[]>([])
  const first = useRef(new Map<string, boolean>())
  const q = list[i], w = q.item
  const chunks = useMemo(() => (q.type === 'order' ? shuffle(w!.j.split(' ').map((t, n) => ({ t, n }))) : []), [i])
  const ans = q.ans ?? (q.ch ? q.ch : q.type === 'say' ? w!.j : w!.z)
  const opts = useMemo(() => pick(ans, q.pool, q.type === 'roma' ? soundOf : q.ch ? k => soundOf(romaji(k)) : x => x), [i])
  const sound = (slow?: boolean) => (q.ch ? playKana(q.ch, slow) : playItem(w!, slow))
  useEffect(() => { if ((q.ch && q.type !== 'roma') || q.type === 'hear') sound() }, [i])
  const settle = (ok: boolean, label: string) => {
    if (got) return
    setGot(label); if (!q.ch || q.type === 'roma') sound()
    if (!first.current.has(q.key)) { first.current.set(q.key, ok); onAnswer?.(q.key, ok) }
    if (!ok) setList([...list, q.type === 'write' ? { ...q, type: 'kana' } : q])
  }
  const next = () => {
    setGot(null); setBuilt([])
    if (i + 1 >= list.length) onDone([...first.current.values()].filter(Boolean).length); else setI(i + 1)
  }
  const right = q.type === 'order' || q.type === 'write' ? got === 'ok' : got === ans
  const madeWord = (idx: number) => {
    const b = [...built, idx]; setBuilt(b)
    if (b.length === chunks.length) settle(b.map(x => chunks[x].t).join(' ') === w!.j, b.map(x => chunks[x].t).join(' ') === w!.j ? 'ok' : 'no')
  }
  return (
    <div className="card" data-quiz={q.type} data-answer={ans}>
      <Bar v={i / list.length} />
      <p className="muted">{{ kana: '聽聲音，選出是哪一個字', hear: '聽聲音，選出意思', mean: '這是什麼意思？', say: '日文怎麼說？', order: '照順序點，排成一句日文', write: '聽聲音，把字寫出來', sign: '這個牌子是什麼意思？', read: '這個字怎麼唸？', roma: '這個字怎麼唸？', look: '漢字怎麼寫？', fill: '空格裡要放哪一個？' }[q.type]}</p>
      <div className="center card" style={{ border: 0, padding: '.4rem' }}>
        {q.type === 'sign' && <><SignBoard s={w as Sign} />{got && <><Jp s={w!.j} cls="jp mid" />{(w as Sign).more && <p className="muted">{(w as Sign).more}</p>}</>}</>}
        {q.type === 'mean' && <><Jp s={w!.j} cls="jp big" /><Roma s={w!.j} /></>}
        {(q.type === 'say' || q.type === 'order') && <h2 style={{ fontSize: '1.5rem' }}>{w!.z}</h2>}
        {q.type === 'roma' && <span lang="ja" className="huge">{q.ch}</span>}
        {q.type === 'read' && <><span lang="ja" className="jp big">{surface(w!.j)}</span>{got && <h2>{w!.z}</h2>}</>}
        {q.type === 'look' && <><span lang="ja" className="jp big">{reading(w!.j)}</span><h2>{w!.z}</h2></>}
        {q.type === 'fill' && <><Blank s={q.blank!} fill={got ? ans : undefined} />{q.hint ? <p>少掉的字是「{q.hint}」的意思</p> : got && <p>{w!.z}</p>}</>}
        {q.type === 'hear' && got && <Jp s={w!.j} cls="jp big" />}
        {((q.ch && q.type !== 'roma') || q.type === 'hear' || q.type === 'mean' || got) && <div className="row" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => sound()}>🔊 再聽一次</button><button className="btn plain" onClick={() => sound(true)}>慢慢唸</button></div>}
      </div>
      {q.type === 'write' ? <><p className="center"><b style={{ fontSize: '1.5rem' }}>{romaji(q.ch!)}</b>　（{toHira(q.ch!) === q.ch ? '平假名' : '片假名'}）</p><WritePad key={i} ch={q.ch!} exam={ok => settle(ok, ok ? 'ok' : 'no')} /></> : q.type === 'order' ? <>
        <div className="chips note" aria-label="排好的句子">{built.map(x => <span key={x} className="chip"><Jp s={chunks[x].t} /></span>)}</div>
        <div className="chips">{chunks.map((c, x) => <button key={x} data-n={c.n} className={'chip ' + (built.includes(x) ? 'used' : '')} disabled={built.includes(x) || !!got} onClick={() => madeWord(x)}><Jp s={c.t} /></button>)}</div>
        {!got && built.length > 0 && <button className="btn plain" onClick={() => setBuilt(built.slice(0, -1))}>退回一格</button>}
      </> : <div className={'opts ' + (['kana', 'roma'].includes(q.type) ? 'two' : '')}>
        {opts.map(o => <button key={o} disabled={!!got} className={`opt ${q.type === 'kana' ? 'kana' : ''} ${got && o === ans ? 'good' : got === o ? 'miss' : ''}`} onClick={() => settle(o === ans, o)}>{['kana', 'say', 'read', 'look', 'fill'].includes(q.type) ? <Jp s={o} cls={hasKanji(o) || q.type === 'read' ? 'jp mid' : ''} /> : o}</button>)}
      </div>}
      {got && <><div className={'note ' + (right ? 'good' : 'warn')} role="status">{right ? '答對了！' : <>沒關係，正確的是「{q.ch ? <><span lang="ja">{q.ch}</span>（{romaji(q.ch)}）</> : <Jp s={q.type === 'fill' ? ans : w!.j} />}{!q.ch && q.type !== 'fill' && `　${w!.z}`}」，等一下會再出現一次。</>}{q.why && <p>{q.why}</p>}</div><button className="btn main" onClick={next}>下一題</button></>}
    </div>
  )
}
