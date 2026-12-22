import { useEffect, useRef, useState } from 'react'
import { downloadAll, missing } from '../lib/offline'
import { native, shareFile } from '../lib/native'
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
export function Settings() {
  const { set } = useStore()
  const [msg, setMsg] = useState('')
  const [wait, setWait] = useState<State | null>(null)
  const ch = (p: Partial<State['set']>) => put({ set: { ...get().set, ...p } })
  const save = async () => {
    const name = `媽媽的日文時光-${new Date().toLocaleDateString('sv')}.json`
    if (native) { try { await shareFile(name, JSON.stringify(get())); setMsg('備份檔準備好了，記得確認有存到或傳出去。') } catch { setMsg('這次沒有存出去，需要時再按一次就好。') } return }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(get())], { type: 'application/json' }))
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); setMsg('存好了，檔案在「下載」裡。')
  }
  const open = async (f?: File) => { if (!f) return; try { setWait(readState(await f.text())); setMsg('') } catch { setMsg('這個檔案不是學習紀錄，請換一個試試。') } }
  return <main><Head title="設定" back={() => go('')} />
    <Seg t="字的大小" v={set.size} os={[[0, '大'], [1, '特大'], [2, '超大']]} on={size => ch({ size })} />
    <Seg t="發音速度" v={set.slow} os={[[false, '一般'], [true, '慢慢唸']]} on={slow => ch({ slow })} />
    <Seg t="羅馬拼音" v={set.romaji} os={[[true, '顯示'], [false, '不顯示']]} on={romaji => ch({ romaji })} />
    <Seg t="學多久提醒休息" v={set.rest} os={[[20, '20 分鐘'], [30, '30 分鐘'], [40, '40 分鐘']]} on={rest => ch({ rest })} />
    {!native && <Offline />}
    <div className="card"><h2>備份學習紀錄</h2><p>{native ? '紀錄存在這個 App 裡，清除瀏覽器資料不會影響。移除 App 或清除 App 的資料，紀錄就可能不見，所以最好偶爾備份一次。' : '紀錄只存在這台裝置的瀏覽器裡，清除瀏覽資料時可能會一起不見。'}換手機，或想把整理好的歌傳給家人時，先存成檔案，再到另一台打開。小抄裡的飯店、藥名和電話也會一起存進去，傳給別人前請留意。</p><div className="row"><button className="btn" onClick={save}>存成檔案</button><label className="btn plain">打開備份檔<input type="file" accept=".json,application/json" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, padding: 0 }} onChange={e => { open(e.target.files?.[0]); e.target.value = '' }} /></label></div>
      {wait && <div className="note warn"><p>這份備份有 {Object.keys(wait.done).length} 課、{Object.keys(wait.cards).length} 個字、{wait.songs.length} 首歌。打開後會取代現在的紀錄。</p><div className="row"><button className="btn" onClick={() => { put(wait); setWait(null); setMsg('紀錄已經換好了。') }}>用這份取代</button><button className="btn plain" onClick={() => setWait(null)}>先不要</button></div></div>}{msg && <p className="note" role="status">{msg}</p>}</div>
    <details className="card"><summary>資料來源</summary><p className="small">筆順：KanjiVG © Ulrich Apel（CC BY-SA 3.0）。歌詞字典的中文解釋：中文維基詞典（CC BY-SA 4.0），經 kaikki.org 整理，再轉成台灣用字。單字讀音核對：JMdict，EDRDG（CC BY-SA 4.0）。高低音：kanjium（CC BY-SA 4.0）。N5、N4 單字範圍參考 Jonathan Waller 的 JLPT 單字表（日本官方沒有公布單字表）。斷詞：kuromoji.js（Apache 2.0）和 IPADIC。語音：微軟日語語音合成。童謠歌詞的作者過世都已超過 50 年，或屬於古謠、文部省唱歌。</p></details>
  </main>
}
