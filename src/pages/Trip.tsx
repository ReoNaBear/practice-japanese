import { useLayoutEffect, useRef, useState } from 'react'
import { allergens, foods, illness, needs, phrases, sentIndex, stages, trips, type Item } from '../lib/course'
import { get, put, useStore, type Person, type State } from '../lib/store'
import { reading, surface } from '../lib/kana'
import { go, Head, Jp, Listen, playItem, Roma } from '../ui/bits'

const setTrip = (p: Partial<State['trip']>) => put({ trip: { ...get().trip, ...p } })
const who = (pal: boolean) => (pal ? 'この 人[ひと]' : '私[わたし]')
export function sickLine(js: string[], pal = false): Item {
  const xs = illness.filter(a => js.includes(a.j))
  return { j: `${who(pal)}は ${xs.map(x => x.j).join(xs.length === 2 ? 'と ' : '、 ')}が あります。`, z: `${pal ? '這個人' : '我'}有${xs.map(x => x.z).join('、')}。`, a: '' }
}
export function foodLine(js: string[], pal = false): Item {
  const xs = foods.filter(a => js.includes(a.j))
  return { j: `${who(pal)}は ${xs.map(x => x.j).join(xs.length === 2 ? 'と ' : '、 ')}が 食[た]べられません。`, z: `${pal ? '這個人' : '我'}不能吃${xs.map(x => x.z).join('、')}。`, a: '' }
}
/** 兩樣用「と」,三樣以上用「、」 */
export function allergyLine(js: string[], pal = false): Item {
  const xs = allergens.filter(a => js.includes(a.j)), sep = xs.length === 2 ? 'と ' : '、 '
  return { j: `${who(pal)}は ${xs.map(x => x.j).join(sep)}の アレルギーが あります。 これに 入[はい]って いますか。`, z: `${pal ? '這個人' : '我'}對${xs.map(x => x.z.split('、')[0]).join('、')}過敏，這裡面有嗎？`, a: '' }
}
type Big = { w: Item; extra?: string }
function Show({ b, back }: { b: Big; back: () => void }) {
  const fav = useStore().trip.fav, on = fav.includes(b.w.j)
  return <main data-show><Head title="給對方看" back={back} /><div className="card center"><Jp s={b.w.j} cls="jp big" />{b.extra && <p lang="ja" className="jp mid" style={{ whiteSpace: 'pre-wrap', userSelect: 'text' }}>{b.extra}</p>}<Roma s={b.w.j} sent /><h2>{b.w.z}</h2><Listen w={b.w} />
    {sentIndex.has(b.w.j) && <button className="btn plain" aria-pressed={on} onClick={() => setTrip({ fav: on ? fav.filter(x => x !== b.w.j) : [b.w.j, ...fav] })}>{on ? '★ 已放進小抄' : '☆ 放進我的小抄'}</button>}</div></main>
}
const Sent = ({ s, open }: { s: Item; open: (b: Big) => void }) => <button className="item" onClick={() => { open({ w: s }); playItem(s) }}><span className="grow"><b>{s.z}</b><br /><Jp s={s.j} cls="jp mid" /></span><span aria-hidden>🔊</span></button>
const Link = ({ to, t, d }: { to: string; t: string; d: string }) => <button className="item nav" onClick={() => go(to)}><span className="grow"><b>{t}</b><br /><span className="muted small">{d}</span></span></button>

const Group = ({ t, open }: { t: (typeof trips)[number]; open: (b: Big) => void }) => <details className="card"><summary>{t.title}</summary>{t.tips.map(x => <p key={x} className="note">{x}</p>)}<div className="opts">{t.sents.map(s => <Sent key={s.j} s={s} open={open} />)}</div></details>
/** 打開大字畫面時記住原本的位置,返回時不用重找 */
function useBig() {
  const [big, setBig] = useState<Big | null>(null), y = useRef(0)
  useLayoutEffect(() => { scrollTo(0, big ? 0 : y.current) }, [big])
  return [big, (b: Big | null) => { if (b) y.current = scrollY; setBig(b) }] as const
}
const NEAR: [string, string][] = [['廁所', 'トイレ'], ['藥局', '薬局'], ['醫院', '病院'], ['便利商店', 'コンビニ'], ['咖啡店', 'カフェ'], ['車站', '駅'], ['提款機', 'セブン銀行 ATM'], ['派出所', '交番']]
const URGENT = ['緊急的時候', '看醫生', '兩個人走散了', '東西不見了', '地震和颱風']

export function Trip() {
  const [big, setBig] = useBig(), [q, setQ] = useState('')
  const talks = stages.find(s => s.id === 'ta')!.lessons, k = q.trim()
  const groups = stages.filter(s => s.id === 'li' || s.id === 'st').flatMap(s => s.lessons).filter(l => l.sents.length)
  const hit = k ? [...new Set([...trips.flatMap(t => t.sents), ...sentIndex.values()])].filter(s => s.z.includes(k) || surface(s.j).includes(k) || reading(s.j).replace(/ /g, '').includes(k)) : []
  // 收起來的內容也要留在畫面上,返回時才會停在同一個地方
  return <>{big && <Show b={big} back={() => setBig(null)} />}<main hidden={!!big}><Head title="旅行" right={<button className="btn plain" onClick={() => go('set')}>設定</button>} />
    <button className="item nav urgent" onClick={() => go('sos')}><span className="grow"><b>緊急幫忙</b><br /><span className="small">救護車、看醫生、走散、東西不見</span></span></button>
    <Link to="notes" t="我的小抄" d="領隊電話、集合地點、飯店、身體狀況和藥" />
    <div className="find"><input type="search" enterKeyHint="search" aria-label="找句子" placeholder="想說什麼？例如：廁所、熱水" value={q} onChange={e => setQ(e.target.value)} />{q && <button className="btn plain" onClick={() => setQ('')}>清除</button>}</div>
    {k ? hit.length ? <div className="opts">{hit.slice(0, 30).map(s => <Sent key={s.j} s={s} open={setBig} />)}</div> : <p className="note" role="status">沒有找到，換短一點的字試試，例如「水」、「痛」。</p> : <>
      <p className="muted">點一句就會放大和發音，直接拿給對方看就好。</p>
      {trips.filter(t => !URGENT.includes(t.title)).map(t => <Group key={t.title} t={t} open={setBig} />)}
      <h2>旅行小工具</h2>
      <details className="card"><summary>找附近</summary><p className="muted">會打開 Google 地圖，需要網路。</p><div className="chips">{NEAR.map(([t, w]) => <a key={t} className="btn" target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(w)}>{t}</a>)}</div></details>
      <Link to="money" t="日圓換台幣" d="輸入價錢，馬上知道大概多少" />
      <Link to="pack" t="出發前準備" d="護照、藥、保險，一樣一樣打勾" />
      <h2>出發前練習</h2>
      <Link to="price" t="聽價錢" d="聽店員說多少錢" /><Link to="drill/sign" t="認招牌" d="店門口、車站、菜單上的字" />
      <details className="card"><summary>情境對話，換你說說看</summary><div className="opts">{talks.map(l => <button key={l.id} className="item nav" onClick={() => go('lesson/' + l.id)}><span className="grow">{l.title}</span></button>)}</div></details>
      <details className="card" data-old><summary>課程裡學過的句子</summary>{groups.map(l => <details key={l.id}><summary>{l.title}</summary><div className="opts">{l.sents.map(s => <Sent key={s.j} s={s} open={setBig} />)}</div></details>)}</details></>}
  </main></>
}

const Call = ({ n, t, d }: { n: string; t: string; d?: string }) => <a className="item" href={'tel:' + n.replace(/-/g, '')}><span className="grow"><b>{t}</b><br /><b style={{ whiteSpace: 'nowrap', fontSize: '1.3rem' }}>{n}</b>{d && <><br /><span className="muted small">{d}</span></>}</span><span aria-hidden style={{ fontSize: '1.6rem', color: 'var(--acc)' }}>{'☎\uFE0E'}</span></a>
export function Sos() {
  const [big, setBig] = useBig(), { trip } = useStore()
  const says = trips.find(t => t.title === URGENT[0])!
  return <>{big && <Show b={big} back={() => setBig(null)} />}<main hidden={!!big}><Head title="緊急幫忙" back={() => go('talk')} />
    <p className="note warn">這些電話是在日本用的。在台灣按 119、110，會打到台灣的消防隊和警察局。按了會先跳到撥號畫面，再按一次才會打出去。</p>
    <Call n="119" t="救護車、火警" d="免費，24 小時。可以慢慢說「中国語」（ちゅうごくご）" /><Call n="110" t="警察" d="免費，24 小時" />
    <Call n="050-3816-2787" t="旅客中文服務" d="日本觀光局，24 小時，生病、受傷、災害都可以問" />
    <Call n="080-1009-7179" t="台灣駐日代表處" d="護照不見、重大事故、被逮捕時用。打不通改打 080-1009-7436" />
    <h2>拿給旁邊的人看</h2><div className="opts">{says.sents.map(s => <Sent key={s.j} s={s} open={setBig} />)}</div>{says.tips.map(x => <p key={x} className="note">{x}</p>)}
    {trips.filter(t => URGENT.slice(1).includes(t.title)).map(t => <Group key={t.title} t={t} open={setBig} />)}
    {trip.tour && <button className="btn main" onClick={() => { setBig({ w: phrases.tour, extra: trip.tour }); playItem(phrases.tour) }}>走散了，請對方打給領隊</button>}
    {trip.sos && <button className="btn main" onClick={() => { setBig({ w: phrases.sos, extra: trip.sos }); playItem(phrases.sos) }}>請對方打給我的家人</button>}
    <button className="btn plain" onClick={() => go('notes')}>打開我的小抄（醫療卡、藥、過敏）</button>
    <p className="muted small">電話是 2026 年 12 月查的，出發前可以再確認一次。</p></main></>
}

export function Money() {
  const { trip } = useStore(), [n, setN] = useState(''), [rate, setRate] = useState(String(trip.rate))
  const yen = Number(n) || 0, twd = (x: number) => Math.round(x * trip.rate).toLocaleString('en-US')
  return <main><Head title="日圓換台幣" back={() => go('talk')} />
    <div className="card"><label>日圓<input inputMode="numeric" value={n} placeholder="例如 1500" onChange={e => setN(e.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, 9))} /></label>
      <p className="center" role="status" style={{ fontSize: '1.6rem' }}>大約 <b>{twd(yen)}</b> 元台幣</p></div>
    <div className="card"><h2>常見價錢</h2>{[100, 500, 1000, 5000, 10000].map(x => <p key={x}>{x.toLocaleString('en-US')} 日圓　＝　大約 {twd(x)} 元</p>)}</div>
    <div className="card"><label>1 日圓等於多少台幣<input inputMode="decimal" value={rate} onChange={e => { const v = e.target.value.normalize('NFKC'); setRate(v); const x = Number(v); if (x > 0.05 && x < 1) setTrip({ rate: x }) }} /></label>{!(Number(rate) > 0.05 && Number(rate) < 1) && <p className="note warn">匯率通常是 0.2 左右，再看看有沒有打錯。</p>}<p className="muted small">匯率每天都不一樣，這裡先放 0.2，不是今天的匯率。出發前查好再改，沒有網路也能算。</p></div></main>
}

const PACK: [string, [string, string][]][] = [
  ['一定要帶', [['護照', '效期最好還有 6 個月以上'], ['機票和訂房資料', '印一份紙本，手機沒電也不怕'], ['信用卡和一些日圓現金', '小店和神社常常只收現金'], ['老花眼鏡', '多帶一副備用'], ['手機、充電器', '日本插座是兩孔扁的，三腳插頭要轉接']]],
  ['吃的藥', [['平常吃的藥', '放隨身行李，不要託運。處方藥帶一個月以內的量；要帶更多，先向日本申請'], ['英文藥單或處方箋', '請醫院幫忙開，再把藥名寫進小抄'], ['檢查感冒藥', '有些含偽麻黃鹼（pseudoephedrine）的感冒藥、鼻炎藥，不能帶進日本，先問藥師']]],
  ['先辦好', [['海外旅遊險', '記得選有醫療的，保單電話存在手機裡'], ['Visit Japan Web', '入境資料先填好，可以請家人幫忙'], ['手機上網', '漫遊、網卡或 eSIM，兩個人都要有'], ['護照照片存一份給家人', '不見時補辦比較快'], ['把飯店日文地址貼進小抄', '迷路時直接拿給計程車司機看'], ['約好走散時在哪裡等', '例如回到剛才的車站閘門口']]],
]
export function Packing() {
  const { trip } = useStore(), all = PACK.flatMap(x => x[1]).length, n = trip.pack.length
  return <main><Head title="出發前準備" back={() => go('talk')} /><p className="muted">準備好了就點一下打勾。{n >= all ? '全部都好了，玩得開心！' : `已經好了 ${n} 樣，還有 ${all - n} 樣。`}</p>
    {PACK.map(([t, xs]) => <div key={t} className="card"><h2>{t}</h2><div className="opts">{xs.map(([k, d]) => { const on = trip.pack.includes(k); return <button key={k} className={'item check ' + (on ? 'on' : '')} role="checkbox" aria-checked={on} onClick={() => setTrip({ pack: on ? trip.pack.filter(x => x !== k) : [...trip.pack, k] })}><i aria-hidden>{on ? '✓' : ''}</i><span className="grow"><b>{k}</b><br /><span className="muted small">{d}</span></span></button> })}</div></div>)}
    {n > 0 && <button className="btn plain" onClick={() => setTrip({ pack: [] })}>全部重新勾一次</button>}
    <p className="muted small">規定偶爾會改，出發前請再看一次航空公司和日本官方的說明。</p></main>
}

/** 從文字裡找出電話,做成可以直接按的按鈕 */
export const phonesIn = (s: string) => [...new Set((s.normalize('NFKC').replace(/20\d\d[-/.]\d\d?[-/.]\d\d?/g, '|').replace(/\d\d?:\d\d/g, '|').match(/\+?\d[\d\-() ]{6,}\d/g) ?? []).map(x => x.trim()).filter(x => { const n = x.replace(/\D/g, '').length; return n >= 8 && n <= 15 }))]
type Shared = 'hotel' | 'sos' | 'tour' | 'meet' | 'insure' | 'flight'
/** 給醫生看的一頁:只列有填的 */
function MedCard({ p, back }: { p: Person; back: () => void }) {
  const { trip } = useStore(), has = <T extends { j: string }>(all: T[], js: string[]) => all.filter(x => js.includes(x.j))
  const Row = ({ j, z, children }: { j: string; z: string; children: React.ReactNode }) => <div className="medrow"><p><Jp s={j} /> <span className="muted small">{z}</span></p>{children}</div>
  const Items = ({ xs }: { xs: Item[] }) => <ul>{xs.map(x => <li key={x.j}><Jp s={x.j} cls="jp mid" /><span className="muted small">　{x.z}</span></li>)}</ul>
  const Text = ({ t }: { t: string }) => <p lang="ja" style={{ whiteSpace: 'pre-wrap', userSelect: 'text' }}><b>{t}</b></p>
  const sick = has(illness, p.sick), need = has(needs, p.need), al = has(allergens, p.allergy)
  return <main data-show><Head title="醫療卡" back={back} /><div className="card">
    <Row j="言葉[ことば]" z="語言"><p lang="ja"><b>中国語（台湾）</b></p></Row>
    {p.name && <Row j="名前[なまえ]" z="名字"><Text t={p.name} /></Row>}
    {p.birth && <Row j="生年月日[せいねんがっぴ]" z="生日"><Text t={p.birth} /></Row>}
    {p.blood && <Row j="血液型[けつえきがた]" z="血型"><p lang="ja"><b>{p.blood}型</b></p></Row>}
    {sick.length > 0 && <Row j="持病[じびょう]" z="平常的病"><Items xs={sick} /></Row>}
    {need.length > 0 && <Row j="知[し]って おいて ほしい こと" z="請您先知道"><Items xs={need} /></Row>}
    {(al.length > 0 || p.drug) && <Row j="アレルギー" z="過敏">{al.length > 0 && <Items xs={al} />}{p.drug && <><p><Jp s="薬[くすり]の アレルギー" /> <span className="muted small">藥物過敏</span></p><Text t={p.drug} /></>}</Row>}
    {p.med && <Row j="飲[の]んで いる 薬[くすり]" z="正在吃的藥"><Text t={p.med} /></Row>}
    {trip.sos && <Row j="緊急連絡先[きんきゅうれんらくさき]" z="緊急聯絡人"><Text t={trip.sos} /></Row>}
    {trip.insure && <Row j="保険[ほけん]" z="保險"><Text t={trip.insure} /></Row>}
  </div><p className="muted small">內容是自己填的，沒列出來的不代表沒有，請和醫生再確認一次。</p></main>
}
export function Notes() {
  const { trip } = useStore()
  const [big, setBig] = useBig(), [pal, setPal] = useState(false), [card, setCard] = useState(false)
  const me: Person = pal ? trip.pal : trip, save = (p: Partial<Person>) => setTrip(pal ? { pal: { ...get().trip.pal, ...p } } : p), flip = (xs: string[], x: string) => (xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x])
  const favs = trip.fav.flatMap(j => sentIndex.get(j) ?? []), al = me.allergy.length ? allergyLine(me.allergy, pal) : null, si = me.sick.length ? sickLine(me.sick, pal) : null, fo = me.food.length ? foodLine(me.food, pal) : null
  const show = (w: Item, extra?: string) => { setBig({ w, extra }); if (w.a) playItem(w) }
  const area = (id: string, label: string, hint: string, v: string, keep: (v: string) => void) => <textarea key={id} style={{ minHeight: '5.5rem' }} aria-label={label} placeholder={hint} defaultValue={v} onBlur={e => keep(e.target.value.trim())} onChange={e => { if (!e.target.value) keep('') }} />
  const line = (k: 'name' | 'birth', label: string, hint: string) => <label key={k + pal}>{label}<input placeholder={hint} defaultValue={me[k]} onBlur={e => save({ [k]: e.target.value.trim() })} /></label>
  const chips = (xs: { j: string; label: string }[], on: string[], put: (js: string[]) => void) => <div className="chips">{xs.map(a => { const y = on.includes(a.j); return <button key={a.j} className={'chip pick ' + (y ? 'on' : '')} aria-pressed={y} onClick={() => put(flip(on, a.j))}>{y ? '✓ ' : ''}{a.label}</button> })}</div>
  const named = (xs: Item[]) => xs.map(x => ({ j: x.j, label: x.z }))
  const say = (w: Item | null, to: string) => w && <><Jp s={w.j} cls="jp mid" /><p>{w.z}</p><button className="btn" onClick={() => show(w)}>放大給{to}看</button></>
  const fold = (id: string, t: string, full: boolean, body: React.ReactNode) => <details key={id} className="card" data-note={id}><summary><span>{t}{full && <span className="tag" style={{ marginLeft: '.5em' }}>已填</span>}</span></summary>{body}</details>
  /** 大家共用的欄位:寫字、放大、打電話 */
  const shared = (k: Shared, t: string, hint: string, btn = '放大給對方看', call = false) => fold(k, t, !!trip[k], <>{area(k, t, hint, trip[k], v => setTrip({ [k]: v }))}
    {trip[k] ? <button className="btn" onClick={() => show(phrases[k], trip[k])}>{btn}</button> : <p className="muted small">寫好後點一下旁邊空白處，就會出現「{btn}」。</p>}
    {call && phonesIn(trip[k]).map(n => <a key={n} className="btn plain" href={'tel:' + n.replace(/[^\d+]/g, '')}>☎{'\uFE0E'} 打 {n}</a>)}</>)
  return <>{big && <Show b={big} back={() => setBig(null)} />}{card && <MedCard p={me} back={() => { setCard(false); scrollTo(0, 0) }} />}<main hidden={!!big || card}><Head title="我的小抄" back={() => go('talk')} /><p className="muted">只存在這支手機裡（自動備份的檔案也有），沒有網路也看得到。請不要寫護照號碼、信用卡號或密碼。</p>
    <h2>行程</h2>
    {shared('tour', '跟團：領隊和旅行社', '領隊姓名和電話\n旅行社、團名\n遊覽車的編號', '走散了，請對方打給領隊', true)}
    {shared('meet', '今天集合的時間和地點', '例如 15:30 停車場的紀念品店前面\n有日文地名最好', '拿給對方看，問怎麼走')}
    {shared('hotel', '飯店名稱和地址', '貼上訂房信裡的日文名稱和地址\n跟團可以拍飯店名片，再打上店名', '拿給司機看', true)}
    {shared('flight', '去程和回程的班機', '日期、航空公司、班機號碼、航廈', '拿給機場人員看')}
    {shared('sos', '家人的電話', '孩子的姓名和電話，記得加國碼 +886\n一行寫一個人', '請對方打給我的家人', true)}
    {shared('insure', '旅遊保險', '保險公司、保單號碼\n海外急難救助的電話', '拿給醫院看', true)}
    <h2>身體和飲食</h2>
    <div className="seg" role="group" aria-label="誰的資料"><button aria-pressed={!pal} onClick={() => setPal(false)}>{trip.name || '我的'}</button><button aria-pressed={pal} onClick={() => setPal(true)}>{trip.pal.name || '一起去的人'}</button></div>
    <button className="btn main" onClick={() => { setCard(true); scrollTo(0, 0) }}>打開醫療卡，給醫生看</button>
    {fold('who', '名字、生日、血型', !!(me.name || me.birth || me.blood), <>{line('name', '名字', '和護照上的英文一樣')}{line('birth', '生日', '例如 1958-03-21')}<div><b>血型</b><div className="seg" role="group" aria-label="血型">{['A', 'B', 'O', 'AB'].map(b => <button key={b} aria-pressed={me.blood === b} onClick={() => save({ blood: me.blood === b ? '' : b })}>{b}</button>)}</div></div><p className="muted small">不確定的就不要填。</p></>)}
    {fold('sick', '平常的病', !!si, <>{chips(named(illness), me.sick, sick => save({ sick }))}{say(si, '醫生')}</>)}
    {fold('need', '醫生和店員要先知道的事', me.need.length > 0, <>{chips(needs.map(x => ({ j: x.j, label: x.t })), me.need, need => save({ need }))}{needs.filter(x => me.need.includes(x.j)).map(x => <Sent key={x.j} s={x} open={b => show(b.w)} />)}</>)}
    {fold('med', '正在吃的藥', !!me.med, <>{area('med' + pal, '正在吃的藥', '藥名（最好寫英文學名）、一天吃幾次\n一行寫一種', me.med, med => save({ med }))}{me.med && <button className="btn" onClick={() => show(phrases[pal ? 'medpal' : 'med'], me.med)}>放大給藥師看</button>}</>)}
    {fold('drug', '對什麼藥過敏', !!me.drug, <>{area('drug' + pal, '對什麼藥過敏', '例如 Penicillin（盤尼西林）、Aspirin（阿斯匹靈）', me.drug, drug => save({ drug }))}{me.drug && <button className="btn" onClick={() => show(phrases.drug, me.drug)}>放大給醫生看</button>}</>)}
    {fold('allergy', '對什麼食物過敏', !!al, <>{chips(named(allergens), me.allergy, allergy => save({ allergy }))}{say(al, '店員')}<p className="muted small">嚴重過敏的人，請再和店家確認一次，不要只靠這張小抄。</p></>)}
    {fold('food', '不吃的東西', !!fo, <>{chips(named(foods), me.food, food => save({ food }))}{say(fo, '店員')}<p className="muted small">日本很多湯頭有柴魚或肉，吃素的人把「肉、魚、柴魚高湯」都選起來。</p></>)}
    <h2>收藏的句子</h2>{favs.length ? <div className="opts">{favs.map(s => <Sent key={s.j} s={s} open={setBig} />)}</div> : <p className="muted">在「旅行」點開一句，按「放進我的小抄」，就會出現在這裡。</p>}
    <button className="btn plain" onClick={() => go('sos')}>緊急電話和求救的句子</button>
  </main></>
}
