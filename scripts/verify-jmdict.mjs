// 核對每個單字的「漢字+讀音」是否存在於 JMdict:node scripts/verify-jmdict.mjs <下載資料夾>
import fs from 'node:fs'
const heads = new Map(JSON.parse(fs.readFileSync(process.argv[2] + '/heads.json', 'utf8')).map(([k, v]) => [k, new Set(v)]))
const c = JSON.parse(fs.readFileSync('src/data/course.json', 'utf8'))
const R = /([一-龯々ヶ]+)\[([^\]]+)\]/g
let ok = 0; const bad = []
for (const w of [...c.stages.flatMap(s => s.lessons.flatMap(l => l.words)), ...c.songs.flatMap(s => s.words), ...[5, 4].flatMap(n => JSON.parse(fs.readFileSync(`public/data/vocab/n${n}.json`, 'utf8')).flatMap(x => x.words))]) {
  const s = w.j.replace(R, '$1'), k = w.j.replace(R, '$2')
  const hit = heads.get(s)?.has(k) || (s[0] === 'お' && heads.get(s.slice(1))?.has(k.slice(1)))
  hit ? ok++ : bad.push(`${s}(${k})`)
}
console.log('字典查到', ok, '查不到', bad.length, '\n' + bad.join(' '))
