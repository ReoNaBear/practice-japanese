// 只在要更新字典時才需要跑:node scripts/build-dicts.mjs <下載資料夾>
// 來源:KanjiVG(筆順)、JMdict(核對讀音)、中文維基詞典(中文解釋)
import fs from 'node:fs'
import readline from 'node:readline'
import * as OpenCC from 'opencc-js'
const D = process.argv[2]
const tw = OpenCC.Converter({ from: 'cn', to: 'twp' })
// 1. 筆順
const strokes = {}
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i))
for (const c of [...range(0x3041, 0x3093), ...range(0x30a1, 0x30f3)]) {
  const f = `${D}/kvg/kanji/${c.charCodeAt(0).toString(16).padStart(5, '0')}.svg`
  if (!fs.existsSync(f)) continue
  strokes[c] = [...fs.readFileSync(f, 'utf8').matchAll(/<path[^>]*?\sd="([^"]+)"/g)].map(m => m[1])
}
fs.writeFileSync('src/data/strokes.json', JSON.stringify(strokes))
// 2. JMdict 索引
const jm = JSON.parse(fs.readFileSync(fs.readdirSync(`${D}/jm`).filter(f => f.endsWith('.json')).map(f => `${D}/jm/${f}`)[0], 'utf8'))
const heads = new Map()
for (const w of jm.words) {
  const ks = w.kana.map(k => k.text)
  for (const t of [...w.kanji.map(k => k.text), ...ks]) { if (!heads.has(t)) heads.set(t, new Set()); ks.forEach(k => heads.get(t).add(k)) }
}
fs.writeFileSync(`${D}/heads.json`, JSON.stringify([...heads].map(([k, v]) => [k, [...v]])))
// 3. 中文解釋
const dict = {}
const skip = new Set(['name', 'romanization', 'soft-redirect', 'character', 'affix'])
for (const pass of [0, 1]) for (const f of ['a', 'b']) {
  for await (const l of readline.createInterface({ input: fs.createReadStream(`${D}/zw/${f}.jsonl`) })) {
    const d = JSON.parse(l)
    if (!heads.has(d.word) || (skip.has(d.pos) !== (pass === 1)) || d.pos === 'romanization' || d.pos === 'soft-redirect' || d.pos === 'name') continue
    const clean = x => x.replace(/^[^\n]*【[^】]*】\s*/, '').split('\n').map(y => y.replace(/^[\s\d.、．]+/, '').replace(/^(\(代\)；?|[名形副代自他動感接尾数助連体五上下一サカ変・•·、\s]{1,8}(?=\s|$))/, '').replace(/^[（(](自然|尊稱|敬稱)[）)]\s*/, '').trim()).find(y => y && !/^[名形副代自他動感接尾数助連体五上下一サカ変・•·、\s]+$/.test(y)) ?? ''
    const g = d.senses.flatMap(s => s.glosses?.slice(-1) ?? []).map(clean).filter(x => x && x.length <= 40 && !/級漢字|羅馬字|罗马字|的平假名|的片假名|異體|的假名|另一種寫法|另一种|拼寫法|同義詞|同义词|尚未建立|詞條|词条|見\S{1,4}$/.test(x) && !/[ぁ-ゖ]{4,}/.test(x))
    if (!g.length) continue
    const old = dict[d.word]
    if (old && (pass === 1 || f === 'b' || old.length > 40)) continue
    dict[d.word] = [...new Set([...(old ? old.split('；') : []), ...g.slice(0, 3).map(x => tw(x).replace(/。$/, ''))])].slice(0, 3).join('；').slice(0, 60)
  }
}
// 同一個字的不同寫法(逢う/会う、抱きしめる/抱き締める)共用解釋
for (const w of jm.words) {
  const src = w.kanji.map(k => k.text).find(t => dict[t]) ?? (w.kanji.length ? undefined : w.kana.map(k => k.text).find(t => dict[t]))
  if (!src) continue
  for (const k of w.kanji) dict[k.text] ??= dict[src]
  if (!w.kanji.length || w.sense.some(x => x.misc.includes('uk'))) for (const k of w.kana) dict[k.text] ??= dict[src]
}
for (const n of [5, 4, 3]) for (const l of fs.readFileSync(`content/vocab/n${n}.txt`, 'utf8').split('\n')) if (l.includes('|')) { const [j, z] = l.split('|'); dict[j.replace(/([一-龯々ヶ]+)\[[^\]]+\]/g, '$1')] = z }
for (const [a, b] of [['煙草', '香菸'], ['黃油', '奶油'], ['出租車', '計程車'], ['姐姐', '姊姊'], ['米，公尺', '公尺'], ['土豆', '馬鈴薯'], ['公共汽車', '公車']]) for (const k in dict) if (dict[k].includes(a)) dict[k] = dict[k].split(a).join(b)
fs.writeFileSync('public/data/zhdict.json', JSON.stringify(dict))
console.log('筆順', Object.keys(strokes).length, '中文字典', Object.keys(dict).length, fs.statSync('public/data/zhdict.json').size)
for (const w of ['涙', '切ない', '抱きしめる', '夢', '会う', '逢う', '儚い', '囁く', '黄昏', '面影', '走る', '街', '君', 'ずっと']) console.log(w, dict[w])
