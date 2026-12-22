import raw from '../data/course.json'
import strokesRaw from '../data/strokes.json'
export type Item = { j: string; z: string; a: string }
export type Lesson = { id: string; title: string; tip: string; kana?: string[]; words: Item[]; sents: Item[] }
export type Stage = { id: string; title: string; goal: string; lessons: Lesson[] }
export type Song = { id: string; title: string; read: string; artist: string; group: string; note: string; words: Item[] }
export type Folk = { id: string; title: string; read: string; by: string; note: string; lines: Item[] }
const c = raw as unknown as { stages: Stage[]; songs: Song[]; folk: Folk[]; kanaAudio: Record<string, string> }
export const { stages, songs, folk, kanaAudio } = c
export const strokes = strokesRaw as Record<string, string[]>
export const lessons = stages.flatMap(s => s.lessons)
export const stageOf = (id: string) => stages.find(s => s.lessons.some(l => l.id === id))!
export const lessonById = (id: string) => lessons.find(l => l.id === id)
/** 以「寫法」查單字,複習卡用 */
export const wordIndex = new Map<string, Item>()
for (const w of [...lessons.flatMap(l => l.words), ...songs.flatMap(s => s.words)]) if (!wordIndex.has(w.j)) wordIndex.set(w.j, w)
