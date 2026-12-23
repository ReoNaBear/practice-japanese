import raw from '../data/course.json'
import strokesRaw from '../data/strokes.json'
/** p 是東京腔重音:0 平板,1 頭高,n 表示第 n 拍之後下降 */
export type Item = { j: string; z: string; a: string; p?: number }
export type Line = Item & { who: string }
export type Lesson = { id: string; title: string; tip: string; kana?: string[]; words: Item[]; sents: Item[]; talk?: Line[] }
export type Stage = { id: string; title: string; goal: string; lessons: Lesson[] }
export type Song = { id: string; title: string; read: string; artist: string; group: string; note: string; words: Item[] }
export type Folk = { id: string; title: string; read: string; by: string; note: string; lines: Item[] }
export type Sign = Item & { kind: string; sub: string; more: string }
const c = raw as unknown as { ver: string; signs: Sign[]; allergens: Item[]; illness: Item[]; foods: Item[]; needs: (Item & { t: string })[]; trips: { title: string; tips: string[]; sents: Item[] }[]; phrases: Record<'hotel' | 'sos' | 'med' | 'medpal' | 'tour' | 'meet' | 'insure' | 'flight' | 'drug', Item>; prices: (Item & { n: number })[][]; stages: Stage[]; songs: Song[]; folk: Folk[]; kanaAudio: Record<string, string>; vocab: Record<string, { id: string; title: string; n: number }[]> }
export const { stages, songs, folk, kanaAudio, vocab, ver, signs, allergens, illness, foods, needs, trips, phrases, prices } = c
export const strokes = strokesRaw as Record<string, string[]>
export const lessons = stages.flatMap(s => s.lessons)
export const stageOf = (id: string) => stages.find(s => s.lessons.some(l => l.id === id))!
export const lessonById = (id: string) => lessons.find(l => l.id === id)
/** 以「寫法」查單字,複習卡用 */
export const wordIndex = new Map<string, Item>()
for (const w of [...lessons.flatMap(l => l.words), ...songs.flatMap(s => s.words)]) if (!wordIndex.has(w.j)) wordIndex.set(w.j, w)

/** 會話句子,小抄收藏用 */
export const sentIndex = new Map<string, Item>([...lessons.flatMap(l => l.sents), ...trips.flatMap(t => t.sents)].map(s => [s.j, s]))
export type Phase = { n: number; name: string; goal: string; ids: string[]; level?: 5 | 4 | 3 }
export const PHASES: Phase[] = [
  { n: 1, name: '看懂假名、旅行能溝通', goal: '看得懂日文字母，會打招呼、買東西、點餐和問路', ids: ['h', 'k', 'li', 'ta', 'st'] },
  { n: 2, name: 'N5 打基礎', goal: '自己說出完整的句子，聽懂歌裡常出現的字', ids: ['gr', 'ly'], level: 5 },
  { n: 3, name: 'N4 日常對話', goal: '聊經驗和打算，聽得懂簡單敬語', ids: ['n4'], level: 4 },
  { n: 4, name: 'N3 生活文章', goal: '看懂公告、新聞標題和日劇常用說法', ids: ['n3'], level: 3 },
  { n: 5, name: 'N2 新聞和正式文章', goal: '看懂書面語和細膩的語氣', ids: ['n2'] },
  { n: 6, name: 'N1 文學和評論', goal: '讀懂古雅的說法、演歌和小說', ids: ['n1'] },
]
export const phaseStages = (p: Phase) => stages.filter(s => p.ids.includes(s.id))
export const phaseLessons = (p: Phase) => phaseStages(p).flatMap(s => s.lessons)
/** 主題單字用到才下載 */
export async function loadVocab(id: string): Promise<Lesson | undefined> {
  const r = await fetch(`./data/vocab/n${id[1]}.json?v=${ver}`)
  if (!r.ok) throw new Error('單字下載失敗')
  return ((await r.json()) as Lesson[]).find(x => x.id === id)
}
