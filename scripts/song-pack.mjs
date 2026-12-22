// 把「歌詞」資料夾整理成給家人的歌曲檔:node scripts/song-pack.mjs [--show]
// 歌詞有著作權,資料夾和產生的檔案都不進版控
import fs from 'node:fs'
import path from 'node:path'
import { createServer } from 'vite'
import kuromoji from 'kuromoji'
const DIR = '歌詞', NOTES = DIR + '/解說.json'
const vite = await createServer({ configFile: false, publicDir: false, server: { middlewareMode: true, watch: null, ws: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error', appType: 'custom' })
const { useTokenizer, analyzeLine } = await vite.ssrLoadModule('/src/lib/analyze.ts')
const { readSongs } = await vite.ssrLoadModule('/src/lib/songfile.ts')
useTokenizer(await new Promise((ok, no) => kuromoji.builder({ dicPath: 'node_modules/kuromoji/dict' }).build((e, t) => (e ? no(e) : ok(t)))), JSON.parse(fs.readFileSync('public/data/zhdict.json', 'utf8')))
const notes = fs.existsSync(NOTES) ? JSON.parse(fs.readFileSync(NOTES, 'utf8')) : {}
const videos = fs.existsSync(DIR + '/影片.json') ? JSON.parse(fs.readFileSync(DIR + '/影片.json', 'utf8')) : {}
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.txt')).sort(), only = process.argv.slice(3)
const songs = [], packs = new Set(JSON.parse(fs.readFileSync('src/data/course.json', 'utf8')).songs.map(s => s.title))
for (const f of files) {
  const [s] = readSongs(f, fs.readFileSync(path.join(DIR, f), 'utf8')), n = notes[s.title] ?? {}
  // 開頭重複的歌名和歌手拿掉
  const L = s.text.replace(/\r\n?/g, '\n').split('\n'); while (L.length && ['', s.title, s.artist].includes(L[0].trim())) L.shift()
  s.text = L.join('\n')
  // 同一個字在不同句唸法不同時,只在那一句標
  for (const [a, b] of n.line ?? []) { if (!s.text.includes(a)) console.log('⚠ 找不到要標的句子', s.title, a); s.text = s.text.split(a).join(b) }
  s.fix = n.fix ?? {}
  if (n.guide) s.guide = n.guide
  const all = s.text.split('\n').flatMap(l => analyzeLine(l.trim(), s.fix)), rs = all.map(p => p.ruby).join('')
  for (const [k, v] of Object.entries(s.fix)) if (!rs.includes(v.includes('[') ? v : `${k}[${v}]`)) console.log('⚠ 訂正沒有用到', s.title, k, [...new Set(all.filter(p => p.sf.includes(k[0])).map(p => p.sf + '→' + p.ruby))].join(' '))
  for (const p of all) if (/[一-龯々](?![^\[]*\])/.test(p.ruby.replace(/[一-龯々ヶ]+\[[ぁ-ゖー]+\]/g, ''))) console.log('⚠ 沒有唸法', s.title, p.ruby)
  if (!n.guide) console.log('⚠ 沒有解說', s.title)
  if (!packs.has(s.title)) console.log('⚠ 沒有連到歌曲介紹', s.title)
  s.id = 'pack-' + [...s.title].map(c => c.codePointAt(0).toString(36)).join('').slice(0, 24)
  const v = videos[s.title], count = s.text.split('\n').filter(l => analyzeLine(l.trim(), s.fix).length).length
  if (!v) console.log('⚠ 沒有影片', s.title)
  else { s.yt = v.yt; if (v.t?.length === count) s.t = v.t; else console.log('⚠ 沒有對好的時間', s.title, v.t?.length, count) }
  songs.push(s)
  if (process.argv[2] === '--show' && (!only.length || only.some(o => s.title.includes(o)))) {
    console.log('##', s.title); const seen = new Set()
    s.text.split('\n').forEach((l, i) => { const r = analyzeLine(l.trim(), s.fix).map(p => p.ruby).join(''); if (r && !seen.has(r)) { seen.add(r); console.log(i + 1 + ' ' + r) } })
  }
}
// 節目版:歌詞/節目版.md 只記「第幾秒唱第幾行」,歌詞從原本的歌重排
// 「# 歌名 | 歌手 | 節目 | 影片」開頭,下面一行「秒數 行號」;行號 13/2 是用全形空格隔開的第 2 段,1+2 是兩行一起唱,1=字 是只唱那一行裡的這幾個字,行號 - 是空一行,「~ 說明」會放在大意最前面
const SHOW = DIR + '/節目版.md', shows = []
for (const b of fs.existsSync(SHOW) ? fs.readFileSync(SHOW, 'utf8').split(/^# /m).slice(1) : []) {
  const [head, ...rows] = b.trim().split(/\r?\n/), [title, artist, show, yt] = head.split('|').map(x => x.trim()), o = songs.find(s => s.title === title)
  if (!o) { console.log('⚠ 節目版找不到原曲', title); continue }
  const src = o.text.split('\n'), text = [], t = []
  let note = ''
  for (const r of rows.map(x => x.trim()).filter(Boolean)) {
    if (r === '-') { text.push(''); continue }
    if (r[0] === '~') { note += r.slice(1).trim(); continue }
    const [at, no] = r.split(/\s+/), only = r.split('=')[1]?.trim(), ls = no.split('=')[0].split('+').map(x => { const [n, from, to] = x.split(/[/-]/).map(Number), l = src[n - 1]?.trim(); return from ? l?.split(/　/).slice(from - 1, to || from).join('　') : l })
    const whole = ls.every(Boolean) && ls.join('　'), line = only ? whole && whole.includes(only) && only : whole
    if (!line || !(+at >= 0)) { console.log('⚠ 節目版行號或秒數不對', title, artist, r); continue }
    if (t.length && +at <= t.at(-1)) console.log('⚠ 節目版時間沒有往後', title, artist, r)
    if (!analyzeLine(line, o.fix).length) console.log('⚠ 節目版這行沒有字', title, artist, r)
    text.push(line); t.push(+at)
  }
  shows.push({ id: 'show-' + yt, title, artist, text: text.join('\n'), fix: o.fix, show, yt, t, ...(o.guide ? { guide: { ...o.guide, about: note + o.guide.about, parts: [] } } : {}) })
  if (process.argv[2] === '--showver') console.log('##', title, artist, show, t.length, '句\n' + text.map(l => l || '').join('\n'))
}
if (shows.length) console.log('節目版', shows.length, '首')
songs.push(...shows)
if (!process.argv[2]) { const out = `${DIR}/給媽媽的歌.json`; fs.writeFileSync(out, JSON.stringify({ v: 1, kind: 'songs', songs })); console.log(out, songs.length, '首,有解說', songs.filter(s => s.guide).length, '有影片', songs.filter(s => s.yt).length, '有時間', songs.filter(s => s.t).length) }
await vite.close()
process.exit()
