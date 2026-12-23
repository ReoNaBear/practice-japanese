// 把 content/*.txt 轉成 App 用的 src/data/course.json,並列出要產生的語音
import fs from 'node:fs'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
const kuromoji = createRequire(import.meta.url)('kuromoji')
const tk = await new Promise((ok, no) => kuromoji.builder({ dicPath: 'node_modules/kuromoji/dict/' }).build((e, t) => (e ? no(e) : ok(t))))

const RUBY = /([一-龯々ヶ]+)\[([^\]]+)\]/g
const surface = s => s.replace(RUBY, '$1')
const kana = s => s.replace(RUBY, '$2')
const kata = s => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60))
const norm = s => kata(s).replace(/[\s。、？！?!「」・〜～]/g, '')
const tkRead = s => norm(tk.tokenize(s).map(t => t.reading || t.surface_form).join(''))
const lines = f => fs.readFileSync(`content/${f}.txt`, 'utf8').split(/\r?\n/).filter(Boolean)

const audio = new Map()
/** 漢字寫法唸起來和標音一致就用漢字(語調較自然),否則改用假名,避免唸錯 */
function speak(raw, male = false) {
  const clean = raw.replace(/〜(?=.)/g, (_, i) => (i ? '、' : '')).replace(/（.*?）/g, '')
  const sf = surface(clean).replace(/ /g, ''), kn = kana(clean).replace(/ /g, '')
  // 整句唸法一致就照原文;不一致時,只把猜錯的那一小段換成假名,語調才自然
  const part = clean.split(' ').map(c => (tkRead(surface(c)) === norm(kana(c)) ? surface(c) : kana(c))).join('')
  const text = tkRead(sf) === norm(kn) ? sf : tkRead(part) === norm(kn) ? part : kn
  const id = crypto.createHash('sha1').update((male ? 'm:' : '') + text).digest('hex').slice(0, 10)
  audio.set(id, male ? { m: text } : text)
  return id
}
// 東京腔重音:0 平板,1 頭高,n 表示第 n 拍之後下降
const accents = fs.existsSync('content/accents.json') ? JSON.parse(fs.readFileSync('content/accents.json', 'utf8')) : {}
const item = (raw, zh, male) => {
  const j = raw.trim(), p = accents[`${surface(j)}|${kana(j)}`]
  return { j, z: zh.trim(), a: speak(j, male), ...(p === undefined ? {} : { p }) }
}
const pairs = s => (s || '').split(/ (?=[^=]+=)/).filter(Boolean).map(p => { const [a, b] = p.split('='); return item(a, b) })

const stages = [
  { id: 'h', title: '認識平假名', goal: '日文的基本字母，一課五個，慢慢來', lessons: [] },
  { id: 'k', title: '認識片假名', goal: '看懂菜單和招牌上的外來語', lessons: [] },
]
for (const l of lines('kana')) {
  if (l[0] === '#') continue
  const [k, title, ks, tip, ex] = l.split('|')
  const st = stages[k === 'h' ? 0 : 1]
  st.lessons.push({ id: `${k}${st.lessons.length + 1}`, title, tip, kana: ks.split(' ').filter(x => x !== 'っ'), words: pairs(ex), sents: [] })
}
for (const f of ['life', 'talk', 'street', 'grammar', 'lyrics', 'n4', 'n3', 'n2', 'n1']) {
  let st
  for (const l of lines(f)) {
    if (l.startsWith('# ')) { const [, title, goal] = l.slice(2).split('|'); st = { id: l.slice(2).split('|')[0], title, goal, lessons: [] }; stages.push(st) }
    else if (l.startsWith('= ')) {
      // 插進中間的新課用「@編號」固定住,其他課的編號才不會跑掉,已學的紀錄也不會亂
      const [title, own] = l.slice(2).split(' @')
      st.lessons.push({ id: own ?? `${st.id}${st.id[0] === 'n' ? '-' : ''}${st.lessons.filter(x => !x.own).length + 1}`, own: !!own, title, tip: '', words: [], sents: [] })
    }
    else {
      const cur = st.lessons.at(-1)
      if (l.startsWith('! ')) cur.tip += (cur.tip ? '\n' : '') + l.slice(2)
      else if (/^[店人我] /.test(l)) { const [a, b] = l.slice(2).split('|'); (cur.talk ??= []).push({ who: l[0], ...item(a, b, l[0] !== '我') }) }
      else { const s = l.startsWith('> '); const [a, b] = (s ? l.slice(2) : l).split('|'); if (!b) throw new Error('缺中文:' + l); (s ? cur.sents : cur.words).push(item(a, b)) }
    }
  }
}
const folk = []
for (const l of lines('folk')) {
  if (l.startsWith('# ')) { const [title, read, by, note] = l.slice(2).split('|'); folk.push({ id: 'f' + (folk.length + 1), title, read, by, note, lines: [] }) }
  else { const [a, b] = l.split('|'); folk.at(-1).lines.push(item(a, b)) }
}
const songs = lines('songs').filter(l => l[0] !== '#').map((l, i) => {
  const [title, read, artist, group, note, words] = l.split('|')
  return { id: 's' + (i + 1), title, read, artist, group, note, words: pairs(words) }
})
// 五十音單音:用片假名唸,避免「は、へ」被當成助詞唸成 wa、e
const kanaAudio = {}
for (const s of stages) for (const l of s.lessons) delete l.own
for (const l of [...stages[0].lessons, ...stages[1].lessons]) for (const k of l.kana.map(x => x.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)))) { const t = kata(k); const id = crypto.createHash('sha1').update('k:' + t).digest('hex').slice(0, 10); audio.set(id, t); kanaAudio[k] = id }

// JLPT 單字:依主題分組手寫,用到才下載
fs.mkdirSync('public/data/vocab', { recursive: true })
const vocab = {}
for (const n of [5, 4, 3]) {
  const sets = []
  for (const l of lines(`vocab/n${n}`)) {
    if (l.startsWith('# ')) sets.push({ id: `v${n}-${sets.length + 1}`, title: l.slice(2), tip: '', words: [], sents: [] })
    else { const [a, b] = l.split('|'); if (!b) throw new Error('缺中文:' + l); sets.at(-1).words.push(item(a, b)) }
  }
  vocab[n] = sets.map(x => ({ id: x.id, title: x.title, n: x.words.length }))
  fs.writeFileSync(`public/data/vocab/n${n}.json`, JSON.stringify(sets))
}
// 招牌、過敏原、價錢聽力
const body = f => lines(f).filter(l => l[0] !== '#').map(l => l.split('|'))
const signs = body('signs').map(([kind, j, sub, z, more]) => ({ kind, sub, more, ...item(j, z) }))
// 旅行句子:「# 場面」下面「! 提醒」和「日文|中文」。不算在課程裡,不會影響進度
const trips = []
for (const l of lines('trip')) {
  if (l.startsWith('# ')) trips.push({ title: l.slice(2), tips: [], sents: [] })
  else if (l.startsWith('! ')) trips.at(-1).tips.push(l.slice(2))
  else { const [j, z] = l.split('|'); if (!z) throw new Error('缺中文:' + l); trips.at(-1).sents.push(item(j, z)) }
}
const illness = body('illness').map(([j, z]) => item(j, z))
const needs = body('needs').map(([j, t, z]) => ({ ...item(j, z), t }))
const foods = body('foods').map(([j, z]) => item(j, z))
const allergens = body('allergens').map(([j, z]) => item(j, z))
const phrases = Object.fromEntries([['hotel', 'ここへ 行[い]って ください。', '請載我到這裡。'], ['sos', 'この 番号[ばんごう]に 電話[でんわ]して ください。', '請打這個電話。'], ['med', 'この 薬[くすり]を 飲[の]んで います。', '我正在吃這些藥。'], ['medpal', 'この 人[ひと]は この 薬[くすり]を 飲[の]んで います。', '這個人正在吃這些藥。'],
  ['tour', 'ツアーの グループと はぐれました。 この 番号[ばんごう]に 電話[でんわ]して ください。', '我和旅行團走散了，請打這個電話。'], ['meet', 'ここに 行[い]きたいです。', '我想去這裡。'], ['insure', 'この 保険[ほけん]に 入[はい]って います。', '我有保這個保險。'], ['flight', 'この 飛行機[ひこうき]に 乗[の]ります。', '我要搭這班飛機。'], ['drug', 'この 薬[くすり]に アレルギーが あります。', '對這些藥過敏。']].map(([k, j, z]) => [k, item(j, z)]))
/** 金額的唸法,百和千有變音:300 さんびゃく、800 はっぴゃく、3000 さんぜん */
function yen(n) {
  const K = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'], R = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう']
  const HY = { 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' }, SE = { 1: 'せん', 3: 'さんぜん', 8: 'はっせん' }
  let j = ''
  const add = (k, r) => { j += `${k}[${r}]` }
  const m = Math.floor(n / 10000), t = Math.floor(n / 1000) % 10, h = Math.floor(n / 100) % 10, d = Math.floor(n / 10) % 10
  if (n % 10) throw new Error('只支援到十位')
  if (m) add(K[m] + '万', R[m] + 'まん')
  if (t) add((t > 1 ? K[t] : '') + '千', SE[t] ?? R[t] + 'せん')
  if (h) add((h > 1 ? K[h] : '') + '百', HY[h] ?? R[h] + 'ひゃく')
  if (d) add((d > 1 ? K[d] : '') + '十', (d > 1 ? R[d] : '') + 'じゅう')
  return j + '円[えん]です'
}
const PRICES = [[100, 150, 180, 200, 280, 300, 350, 400, 480, 500, 580, 600, 650, 700, 780, 800, 850, 900, 980], [1000, 1080, 1200, 1300, 1500, 1680, 1800, 2000, 2300, 2600, 2980, 3000, 3300, 3600, 3800, 4500, 5000, 5800, 6300, 7600, 8000, 8800, 9800], [10000, 12000, 13800, 16000, 18000, 20000, 23000, 28000, 30000, 36000, 48000, 58000, 68000, 83000, 98000]]
const prices = PRICES.map(g => g.map(n => ({ n, ...item(yen(n), `${n.toLocaleString('en-US')} 日圓`) })))
// N4 練習(alt-readings.json 是同一個寫法的其他唸法,依 JMdict 整理,不能當錯的選項):填空、短文、聽對話。考試時才下載,不放進主程式
const cloze = body('cloze').map(([kind, q, ans, x, y, w, z, why]) => { if (!why || !q.includes('___')) throw new Error('填空題格式不對:' + q); return { kind, q, ans, no: [x, y, w], z, why, a: speak(q.replace('___', ans)) } })
const texts = []
for (const l of lines('reading')) {
  if (l.startsWith('# ')) { const [kind, title] = l.slice(2).split('|'); texts.push({ id: kind + (texts.filter(t => t.kind === kind).length + 1), kind, title, lines: [], no: [] }); continue }
  const t = texts.at(-1), [j, z] = l.slice(2).split('|')
  if (!z) throw new Error('缺中文:' + l)
  if (l[0] === '-' || l[0] === '男' || l[0] === '女') t.lines.push({ who: l[0] === '-' ? '' : l[0], ...item(j, z, l[0] === '男') })
  else if (l[0] === '?') t.q = item(j, z)
  else if (l[0] === '+') t.ans = { j, z }
  else if (l[0] === 'x') t.no.push({ j, z })
  else throw new Error('看不懂這行:' + l)
}
for (const t of texts) if (!t.q || !t.ans || t.no.length !== 3) throw new Error('題目不完整:' + t.title)
fs.writeFileSync('public/data/practice.json', JSON.stringify({ cloze, texts, alt: JSON.parse(fs.readFileSync('content/alt-readings.json', 'utf8')) }))
// 資料檔的版本:內容有變,手機才會抓新的
const ver = crypto.createHash('sha1')
for (const f of ['public/data/zhdict.json', 'public/data/practice.json', 'public/data/vocab/n5.json', 'public/data/vocab/n4.json', 'public/data/vocab/n3.json']) ver.update(fs.readFileSync(f))
const course = { ver: ver.digest('hex').slice(0, 8), signs, allergens, illness, needs, foods, trips, phrases, prices, vocab, stages, folk, songs, kanaAudio }
fs.writeFileSync('src/data/course.json', JSON.stringify(course))
fs.writeFileSync('content/audio-list.json', JSON.stringify(Object.fromEntries(audio), null, 0))
const n = stages.map(s => `${s.title} ${s.lessons.length} 課`).join('、')
const words = stages.flatMap(s => s.lessons.flatMap(l => l.words)), sents = stages.flatMap(s => s.lessons.flatMap(l => l.sents))
if (process.argv.includes('--prices')) console.log(prices.flat().map(x => `${x.n} ${kana(x.j)}`).join('\n'))
console.log(n, `\n單字 ${words.length}、句子 ${sents.length}、歌曲 ${songs.length}、童謠 ${folk.length}、語音 ${audio.size}`)
if (process.argv.includes('--diff')) for (const w of [...words, ...sents, ...songs.flatMap(s => s.words)]) {
  const s = surface(w.j).replace(/ /g, ''), a = tkRead(s), b = norm(kana(w.j)); if (a !== b) console.log(s, '標音', b, '機器', a)
}
