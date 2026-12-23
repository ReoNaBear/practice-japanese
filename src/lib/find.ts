import { folk, songs } from './course'
import { romaji, toHira } from './kana'
import type { State } from './store'

/** 日文漢字和台灣漢字寫法不同時,打哪一種都找得到 */
const SAME = '桜櫻恋戀国國転轉来來涙淚雪雪広廣沢澤浜濱会會竜龍気氣実實変變声聲夢夢帰歸辺邊対對伝傳続續黒黑悪惡乗乘両兩売賣読讀楽樂応應関關経經済濟図圖駅驛'
const same = new Map<string, string>()
for (let i = 0; i < SAME.length; i += 2) same.set(SAME[i], SAME[i + 1])
export const norm = (s: string) => toHira(s.normalize('NFKC').toLowerCase()).replace(/[\s・、。,.!?！？〜~'’\-－–]/g, '').replace(/./gu, c => same.get(c) ?? c)

/** 所有歌放在一起找;to 是網址,也當「我的最愛」的記號 */
export type Hit = { to: string; title: string; artist: string; tag?: string; read: string; text: string }
export function allSongs(s: State): Hit[] {
  const read = new Map(songs.map(x => [x.title, x.read])), own = new Set(s.songs.map(m => m.title))
  return [
    ...s.songs.map(m => ({ to: 'my/' + m.id, title: m.title, artist: m.artist, tag: m.show && '節目版', read: read.get(m.title) ?? '', text: m.text })),
    ...songs.filter(x => !own.has(x.title) || s.favs.includes('song/' + x.id)).map(x => ({ to: 'song/' + x.id, title: x.title, artist: x.artist, tag: '單字預習', read: x.read, text: '' })),
    ...folk.map(f => ({ to: 'folk/' + f.id, title: f.title, artist: f.by, tag: '童謠和老歌', read: f.read, text: f.lines.map(l => l.j.replace(/\[[^\]]*\]| /g, '')).join('\n') })),
  ]
}
/** 先找歌名和歌手,再找歌詞裡的字 */
export function findSongs(all: Hit[], q: string): { name: Hit[]; words: Hit[] } {
  const k = norm(q)
  if (!k) return { name: [], words: [] }
  const name = all.filter(x => [x.title, x.artist, x.read].some(t => norm(t).includes(k)) || (/^[a-z]{2,}$/.test(k) && norm(romaji(x.read)).includes(k)))
  return { name, words: k.length < 2 ? [] : all.filter(x => !name.includes(x) && norm(x.text).includes(k)) }
}
