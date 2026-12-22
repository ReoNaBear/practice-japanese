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
if (process.argv[2] !== '--show') { const out = `${DIR}/給媽媽的歌.json`; fs.writeFileSync(out, JSON.stringify({ v: 1, kind: 'songs', songs })); console.log(out, songs.length, '首,有解說', songs.filter(s => s.guide).length, '有影片', songs.filter(s => s.yt).length, '有時間', songs.filter(s => s.t).length) }
await vite.close()
process.exit()
