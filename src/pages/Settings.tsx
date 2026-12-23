import { useEffect, useRef, useState } from 'react'
import { downloadAll, missing } from '../lib/offline'
import { autoBackup, lastBackup, onBackup } from '../lib/auto'
import { native, reminder, saveFile } from '../lib/native'
import { get, put, readState, useStore, type State } from '../lib/store'
import { go, Head } from '../ui/bits'
function Seg<T extends string | number | boolean>({ t, v, os, on }: { t: string; v: T; os: [T, string][]; on: (v: T) => void }) {
  return <div className="card"><h2>{t}</h2><div className="seg" role="group" aria-label={t}>{os.map(([k, n]) => <button key={n} aria-pressed={v === k} onClick={() => on(k)}>{n}</button>)}</div></div>
}
function Offline() {
  const [n, setN] = useState<[number, number] | null>(null)
  const [st, setSt] = useState<'idle' | 'run' | 'bad'>('idle')
  const dead = useRef(false)
  useEffect(() => { dead.current = false; missing().then(m => { if (!dead.current) setN([m.all - m.todo.length, m.all]) }, () => {}); return () => { dead.current = true } }, [])
  const halt = useRef(false)
  const run = async () => {
    setSt('run'); halt.current = false
    try { await downloadAll((a, b) => { if (!dead.current) setN([a, b]) }, () => dead.current || halt.current); if (!dead.current) setSt('idle') } catch { if (!dead.current) setSt('bad') }
  }
  const full = !!n && n[0] >= n[1]
  return <div className="card"><h2>下載到手機，沒網路也能用</h2><p>把全部的發音和歌詞字典存起來，大約 65 MB，建議連 Wi-Fi。出國前按一次就好。</p>
    {n && <><div className="bar" role="progressbar" aria-label="下載進度" aria-valuenow={Math.floor((n[0] / n[1]) * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${(n[0] / n[1]) * 100}%` }} /></div><p className="muted">{full ? '全部下載好了，可以放心出門。' : `已經存好 ${n[0]} 個，共 ${n[1]} 個檔案`}</p></>}
    {st === 'bad' && <p className="note warn" role="alert">有些檔案沒有下載成功。確認網路和手機空間後，再按一次會接著下載。</p>}
    {!full && (st === 'run' ? <button className="btn plain" onClick={() => { halt.current = true }}>先暫停</button> : <button className="btn" onClick={run}>{n && n[0] > 20 ? '繼續下載' : '開始下載'}</button>)}
    <p className="muted small">YouTube 影片和整句翻譯還是需要網路。</p></div>
}
function Remind() {
  const [hour, setHour] = useState(-1), [msg, setMsg] = useState('')
  useEffect(() => { reminder.get().then(r => setHour(r.hour), () => {}) }, [])
  const set = async (h: number) => {
    try { const r = await reminder.set({ hour: h }); setHour(r.hour); setMsg(h < 0 ? '' : r.hour < 0 ? '手機還沒有允許通知。請到手機設定打開「日文時光」的通知，再選一次。' : '設好了。當天已經學過，就不會再提醒。') } catch { setMsg('沒有設定成功，請再試一次。') }
  }
  return <><Seg t="每天提醒學日文" v={hour} os={[[-1, '不提醒'], [9, '早上 9 點'], [15, '下午 3 點'], [20, '晚上 8 點']]} on={set} />{msg && <p className="note" role="status">{msg}</p>}
    {hour >= 0 && <button className="btn plain" onClick={() => reminder.show().catch(() => {})}>先看看提醒長什麼樣子</button>}</>
}
function AutoBackup() {
  const { set } = useStore(), on = !set.noBackup, [l, setL] = useState(lastBackup)
  useEffect(() => onBackup(() => setL(lastBackup())), [])
  const flip = async (v: boolean) => { put({ set: { ...get().set, noBackup: !v } }); if (v) await autoBackup(true) }
  return <div className="card"><button className="switch" role="switch" aria-checked={on} onClick={() => flip(!on)}><span className="grow">自動備份</span><span className="muted small">{on ? '開' : '關'}</span><i aria-hidden /></button>
    <p>每天自動存一份到手機的「文件／日文時光備份」，留最近 7 天。移除 App 後檔案還在，用下面的「打開備份檔」就能找回來。</p>
    {on && l && <p className={l.ok ? 'muted' : 'note warn'}>{l.ok ? `上次備份：${l.day}` : '上次沒有備份成功，請先用下面的「存成檔案」。'}</p>}
    <p className="muted small">檔案只在這支手機裡。如果怕手機弄丟，偶爾用「存成檔案」傳到雲端硬碟或給家人。</p></div>
}
export function Settings() {
  const { set } = useStore()
  const [msg, setMsg] = useState('')
  const [wait, setWait] = useState<State | null>(null)
  const ch = (p: Partial<State['set']>) => put({ set: { ...get().set, ...p } })
  const save = async () => setMsg(await saveFile(`媽媽的日文時光-${new Date().toLocaleDateString('sv')}.json`, JSON.stringify(get())))
  const open = async (f?: File) => { if (!f) return; try { setWait(readState(await f.text())); setMsg('') } catch { setMsg('這個檔案不是學習紀錄，請換一個試試。') } }
  return <main><Head title="設定" back={() => go('')} />
    <Seg t="字的大小" v={set.size} os={[[0, '大'], [1, '特大'], [2, '超大']]} on={size => ch({ size })} />
    <Seg t="發音速度" v={set.slow} os={[[false, '一般'], [true, '慢慢唸']]} on={slow => ch({ slow })} />
    <Seg t="羅馬拼音" v={set.romaji} os={[[true, '顯示'], [false, '不顯示']]} on={romaji => ch({ romaji })} />
    <Seg t="學多久提醒休息" v={set.rest} os={[[20, '20 分鐘'], [30, '30 分鐘'], [40, '40 分鐘']]} on={rest => ch({ rest })} />
    {native ? <><Remind /><AutoBackup /></> : <Offline />}
    <div className="card"><h2>備份學習紀錄</h2><p>{native ? '紀錄存在這個 App 裡，清除瀏覽器資料不會影響。移除 App 或清除 App 的資料，紀錄就可能不見，有自動備份就能找回來。' : '紀錄只存在這台裝置的瀏覽器裡，清除瀏覽資料時可能會一起不見。'}換手機時，先存成檔案，再到新手機打開。只想傳歌給家人，請到「歌曲」用「把歌傳給家人」。小抄裡的飯店、藥名和電話也會一起存進去，傳給別人前請留意。</p><div className="row"><button className="btn" onClick={save}>存成檔案</button><label className="btn plain">打開備份檔<input type="file" accept=".json,application/json" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, padding: 0 }} onChange={e => { open(e.target.files?.[0]); e.target.value = '' }} /></label></div>
      {wait && <div className="note warn"><p>這份備份有 {Object.keys(wait.done).length} 課、{Object.keys(wait.cards).length} 個字、{wait.songs.length} 首歌。打開後會取代現在的紀錄。</p><div className="row"><button className="btn" onClick={() => { put(wait); setWait(null); setMsg('紀錄已經換好了。') }}>用這份取代</button><button className="btn plain" onClick={() => setWait(null)}>先不要</button></div></div>}{msg && <p className="note" role="status">{msg}</p>}</div>
    <details className="card"><summary>資料來源</summary><p className="small">筆順：KanjiVG © Ulrich Apel（CC BY-SA 3.0）。歌詞字典的中文解釋：中文維基詞典（CC BY-SA 4.0），經 kaikki.org 整理，再轉成台灣用字。單字讀音核對：JMdict，EDRDG（CC BY-SA 4.0）。高低音：kanjium（CC BY-SA 4.0）。N5、N4 單字範圍參考 Jonathan Waller 的 JLPT 單字表（日本官方沒有公布單字表）。斷詞：kuromoji.js（Apache 2.0）和 IPADIC。語音：微軟日語語音合成。童謠歌詞的作者過世都已超過 50 年，或屬於古謠、文部省唱歌。</p></details>
  </main>
}
