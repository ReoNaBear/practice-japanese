// 從 kanjium 的重音資料挑出 App 用到的字:node scripts/build-accents.mjs <下載資料夾>
import fs from 'node:fs'
import { reading, surface, toHira } from '../src/lib/kana.ts'
const src = new Map(fs.readFileSync(process.argv[2] + '/acc/accents.txt', 'utf8').split(/\r?\n/).map(l => { const [w, r, p] = l.split('\t'); return [w + '|' + toHira(r || w), p] }))
const c = JSON.parse(fs.readFileSync('src/data/course.json', 'utf8')), out = {}
const vocab = [5, 4, 3].flatMap(n => fs.readFileSync(`content/vocab/n${n}.txt`, 'utf8').split('\n').filter(l => l && l[0] !== '#').map(l => l.split('|')[0]))
for (const j of [...c.stages.flatMap(s => s.lessons.flatMap(l => l.words.map(w => w.j))), ...c.songs.flatMap(s => s.words.map(w => w.j)), ...vocab]) {
  const p = src.get(surface(j) + '|' + toHira(reading(j)))?.match(/\d+/)
  if (p) out[`${surface(j)}|${reading(j)}`] = +p[0]
}
fs.writeFileSync('content/accents.json', JSON.stringify(out)); console.log('有重音的字', Object.keys(out).length)
