// 檢查中文部分有沒有簡體字或中國用語:node scripts/check-words.mjs
import fs from 'node:fs'
import * as OpenCC from 'opencc-js'
const tw = OpenCC.Converter({ from: 'cn', to: 'tw' })
const BAD = ['軟件', '網絡', '視頻', '音頻', '信息', '屏幕', '默認', '登錄', '鏈接', '反饋', '高亮', '界面', '出租車', '公交', '酒店', '打印', '質量', '保存', '菜單欄', '土豆', '黃油', '酸奶', '早上好', '晚上好']
let n = 0
const look = (where, s) => { const t = s.replace(/「[^」]*」/g, '').replace(/[ぁ-ゖァ-ヶー]/g, ''); const c = [...t].filter(x => tw(x) !== x && !'台吃喔著群床裡周涌峰'.includes(x)); const b = BAD.filter(x => t.includes(x)); if (c.length || b.length) { n++; console.log(where, c.join(''), b.join(' '), t.slice(0, 50)) } }
const c = JSON.parse(fs.readFileSync('src/data/course.json', 'utf8'))
for (const s of c.stages) { look('階段', s.title + s.goal); for (const l of s.lessons) { look(l.id, l.title + l.tip); [...l.words, ...l.sents].forEach(w => look(l.id, w.z)) } }
for (const s of c.songs) { look(s.title, s.note); s.words.forEach(w => look(s.title, w.z)) }
for (const f of c.folk) { look(f.title, f.note); f.lines.forEach(w => look(f.title, w.z)) }
for (const f of ['ui', 'pages', 'lib']) for (const x of fs.readdirSync('src/' + f)) if (x !== 'kana.ts') look(x, (fs.readFileSync(`src/${f}/${x}`, 'utf8').match(/[一-龯，。？！：；、「」…]{2,}/g) ?? []).join('|'))
console.log(n ? `有 ${n} 處要看一下` : '沒有簡體字和中國用語'); process.exit(n ? 1 : 0)
