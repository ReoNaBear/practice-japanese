import { audioUrl } from './audio'
import { allergens, illness, foods, needs, trips, folk, kanaAudio, lessons, phrases, prices, signs, songs, ver, type Lesson } from './course'
import type { Cloze, Text } from './practice'

const abs = (u: string) => new URL(u, document.baseURI).href
export const dataUrl = (f: string) => abs(`./data/${f}?v=${ver}`)
const DICT = ['base', 'cc', 'check', 'tid', 'tid_map', 'tid_pos', 'unk', 'unk_char', 'unk_compat', 'unk_invoke', 'unk_map', 'unk_pos']

/** 換版後把舊的資料檔清掉,不然手機會一直用舊的單字和字典 */
export async function dropOldData() {
  if (!globalThis.caches) return
  const c = await caches.open('mama-data')
  for (const r of await c.keys()) if (!r.url.endsWith('?v=' + ver)) await c.delete(r)
}
/** 全部要存進手機的檔案,依快取名稱分組 */
async function wanted(): Promise<[string, string][]> {
  const data = ['zhdict.json', 'practice.json', 'vocab/n5.json', 'vocab/n4.json', 'vocab/n3.json'].map(dataUrl)
  const load = async (u: string) => { const r = (await caches.match(u)) ?? (await fetch(u)); if (!r.ok) throw new Error('下載失敗'); return r.json() }
  const pr = (await load(data[1])) as { cloze: Cloze[]; texts: Text[] }
  const sets = (await Promise.all(data.slice(2).map(u => load(u) as Promise<Lesson[]>))).flat()
  const items = [...lessons.flatMap(l => [...l.words, ...l.sents, ...(l.talk ?? [])]), ...songs.flatMap(s => s.words), ...folk.flatMap(f => f.lines), ...sets.flatMap(s => s.words), ...pr.cloze, ...pr.texts.flatMap(t => [...t.lines, t.q]), ...trips.flatMap(t => t.sents), ...illness, ...foods, ...needs, ...signs, ...allergens, ...prices.flat(), ...Object.values(phrases)]
  const ids = new Set([...items.map(w => w.a), ...Object.values(kanaAudio)].filter(Boolean))
  return [...data.map((u): [string, string] => ['mama-data', u]), ...DICT.map((d): [string, string] => ['mama-dict', abs(`./dict/${d}.bin`)]), ...[...ids].map((i): [string, string] => ['mama-audio', audioUrl(i)])]
}
export async function missing() {
  const have = new Set<string>()
  for (const n of ['mama-data', 'mama-dict', 'mama-audio']) for (const r of await (await caches.open(n)).keys()) have.add(r.url)
  const all = await wanted()
  return { all: all.length, todo: all.filter(([, u]) => !have.has(u)) }
}
/** 下載全部;中斷了再按一次會從沒下載的繼續 */
export async function downloadAll(at: (done: number, all: number) => void, dead: () => boolean) {
  const { all, todo } = await missing()
  let n = all - todo.length, bad = 0
  at(n, all)
  const work = async () => {
    for (let x = todo.shift(); x && !dead() && bad < 8; x = todo.shift()) {
      try {
        const r = await fetch(x[1])
        if (r.status !== 200) throw new Error('下載失敗')
        await (await caches.open(x[0])).put(x[1], r)
        at(++n, all)
      } catch { bad++ }
    }
  }
  await Promise.all(Array.from({ length: 6 }, work))
  if (bad) throw new Error('有些檔案沒有下載成功')
}
