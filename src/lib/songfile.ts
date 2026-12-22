import { get, put, type Guide, type MySong } from './store'

const str = (x: unknown) => (typeof x === 'string' ? x : '')
function guide(x: unknown): Guide | undefined {
  const g = x as Guide | undefined
  if (!g || typeof g !== 'object' || !str(g.about)) return
  return { about: g.about, parts: (Array.isArray(g.parts) ? g.parts : []).filter(p => str(p)), points: (Array.isArray(g.points) ? g.points : []).filter(p => Array.isArray(p) && str(p[0]) && str(p[1])) }
}
const newId = (n: number) => Date.now().toString(36) + n.toString(36)
/** 把檔案內容變成歌。可以讀:歌曲檔、完整備份(只拿歌)、純文字歌詞(檔名是「歌名-歌手.txt」) */
export function readSongs(name: string, text: string): MySong[] {
  if (/\.txt$/i.test(name)) {
    if (!/[ぁ-ゖァ-ヶ一-龯]/.test(text)) throw new Error('沒有日文歌詞')
    const [title, ...rest] = name.replace(/\.txt$/i, '').split(/\s*[-－–]\s*/)
    return [{ id: '', title: title.trim() || '沒有名字的歌', artist: rest.join('-').trim(), text: text.replace(/^\uFEFF/, '').trim(), fix: {} }]
  }
  const o = JSON.parse(text)
  if (!o || !Array.isArray(o.songs)) throw new Error('不是歌曲檔')
  const xs = (o.songs as Record<string, unknown>[]).filter(x => x && str(x.title) && str(x.text)).map((x): MySong => ({
    id: str(x.id), title: str(x.title), artist: str(x.artist), text: str(x.text),
    fix: Object.fromEntries(Object.entries((x.fix ?? {}) as object).filter(([, v]) => typeof v === 'string')),
    ...(/^[\w-]{11}$/.test(str(x.yt)) ? { yt: str(x.yt) } : {}),
    ...(guide(x.guide) ? { guide: guide(x.guide) } : {}),
    ...(Array.isArray(x.t) ? { t: x.t.map(n => (typeof n === 'number' ? n : null)) } : {}),
    ...(x.own === true ? { own: true } : {}),
    ...(str(x.show) ? { show: str(x.show) } : {}),
  }))
  if (!xs.length) throw new Error('裡面沒有歌')
  return xs
}
/** 只加歌:同一首就更新,其他的加進來。原本的歌一首都不會少 */
export function mergeSongs(old: MySong[], add: MySong[]): { songs: MySong[]; added: number; updated: number } {
  const songs = [...old]
  let added = 0, updated = 0
  add.forEach((n, k) => {
    const i = songs.findIndex(o => (n.id && o.id === n.id) || (o.title === n.title && o.artist === n.artist && o.show === n.show))
    if (i < 0) { songs.push({ ...n, id: n.id || newId(k) }); added++; return }
    const o = songs[i]
    // 歌詞換了,舊的對時間就對不上,不留
    const { t: _, ...rest } = o
    const keep = o.own && !n.own && o.text === n.text ? { yt: o.yt, t: o.t, own: true } : {}
    songs[i] = { ...(o.text === n.text ? o : rest), ...n, ...keep, fix: { ...o.fix, ...n.fix }, id: o.id }; updated++
  })
  return { songs, added, updated }
}
export async function addSongFiles(files: File[]): Promise<string> {
  let a = 0, u = 0
  const bad: string[] = []
  for (const f of files) {
    try { const r = mergeSongs(get().songs, readSongs(f.name, await f.text())); put({ songs: r.songs }); a += r.added; u += r.updated } catch { bad.push(f.name) }
  }
  return [a && `加了 ${a} 首歌。`, u && `更新了 ${u} 首歌。`, a + u && '學習紀錄沒有動。', bad.length && `這些檔案讀不出歌詞：${bad.join('、')}`].filter(Boolean).join('')
}
export const songFile = () => JSON.stringify({ v: 1, kind: 'songs', songs: get().songs })

/** 給家人的 APK 會附一份歌曲檔。內容有更新才加進去,學習紀錄和自己調過的時間都不動 */
export async function addPackedSongs(url = './family-songs.json') {
  const r = await fetch(url).catch(() => null), text = r?.ok ? await r.text() : ''
  if (!text.startsWith('{')) return // 沒有附歌曲檔
  let h = 0
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0
  if (localStorage.getItem('mama-songs') === String(h)) return
  put({ songs: mergeSongs(get().songs, readSongs('family-songs.json', text)).songs })
  // 真的存好了才記下來,空間不足時下次會再試
  if ((localStorage.getItem('mama-nihongo') ?? '').includes('"show-')) localStorage.setItem('mama-songs', String(h))
}
