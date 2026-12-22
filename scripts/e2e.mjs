// 用真的瀏覽器走過主要流程:先 npm run build,再 node scripts/e2e.mjs [截圖資料夾]
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'
import fs from 'node:fs'

const out = process.argv[2]
if (out) fs.mkdirSync(out, { recursive: true })
const srv = await preview({ preview: { port: 4188, strictPort: true }, logLevel: 'error' })
const URL0 = 'http://localhost:4188/'
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const errs = []
const assert = (c, m) => { if (!c) throw new Error(m) }
const wait = ms => new Promise(r => setTimeout(r, ms))

async function open(hash, seed, w = 390, h = 844) {
  const p = await (await b.createBrowserContext()).newPage()
  await p.setViewport({ width: w, height: h, hasTouch: w < 800, isMobile: w < 800 })
  p.on('pageerror', e => errs.push(hash + ' ' + e.message))
  p.on('console', m => m.type() === 'error' && errs.push(hash + ' ' + m.text()))
  p.on('response', r => r.status() >= 400 && errs.push(r.status() + ' ' + r.url()))
  if (seed) await p.evaluateOnNewDocument(seed)
  await p.goto(URL0 + '#' + hash, { waitUntil: 'load' })
  await p.waitForSelector('main')
  return p
}
const shot = async (p, n) => out && p.screenshot({ path: `${out}/${n}.png` })
const text = p => p.$eval('#root', e => e.innerText)
const store = p => p.evaluate(() => JSON.parse(localStorage['mama-nihongo']))
const timer = p => p.evaluate(() => JSON.parse(localStorage['mama-timer']).sec)
const click = async (p, t) => {
  const ok = await p.evaluate(t => {
    const e = [...document.querySelectorAll('button,a,summary')].find(x => x.innerText.trim().startsWith(t) && !x.disabled)
    e?.click()
    return !!e
  }, t)
  assert(ok, '找不到按鈕:' + t)
  await wait(60)
}
const ready = (p, t) => p.waitForFunction(t => [...document.querySelectorAll('button')].some(x => x.innerText.startsWith(t)), { timeout: 10000, polling: 200 }, t)
const noOverflow = async (p, n) => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), n + ' 橫向超出畫面')

async function quiz(p, missFirst) {
  for (let n = 0; n < 60; n++) {
    const q = await p.$('[data-quiz]')
    if (!q) return n
    const { type, ans } = await q.evaluate(e => ({ type: e.dataset.quiz, ans: e.dataset.answer }))
    if (type === 'write') await click(p, '想不起來')
    else if (type === 'order') {
      const c = await p.$$eval('[data-n]', e => e.length)
      for (let i = 0; i < c; i++) await p.click(`[data-n="${i}"]`)
    } else {
      await p.evaluate((ans, miss) => {
        const base = ans.replace(/([一-龯々ヶ]+)\[([^\]]+)\]/g, '$1$2').replace(/ /g, '')
        const os = [...document.querySelectorAll('.opt')]
        const hit = os.find(o => o.textContent.replace(/ /g, '') === base)
        if (!hit) throw new Error('選項沒有答案 ' + ans)
        const target = miss ? os.find(o => o !== hit) : hit
        target.click()
      }, ans, missFirst && n === 0)
    }
    await wait(40)
    if (n === 0 && missFirst) await shot(p, 'quiz')
    await click(p, '下一題')
  }
  throw new Error('測驗沒有結束')
}
const toQuiz = async (p, each) => {
  for (let i = 0; i < 40 && !(await p.$('[data-quiz]')); i++) {
    if (each) await each(i)
    await click(p, (await text(p)).includes('來小試身手') ? '來小試身手' : '下一步')
  }
}

const flows = {
  async 上課與手寫() {
    const p = await open('')
    await shot(p, 'home'); await noOverflow(p, '首頁')
    await click(p, '開始上課'); await click(p, '下一步'); await wait(300); await shot(p, 'kana'); await click(p, '下一步')
    await wait(3200); await shot(p, 'write-show')
    await click(p, '我來描描看')
    await p.$eval('.pad', e => e.scrollIntoView({ block: 'center' }))
    const box = await (await p.$('.pad')).boundingBox()
    const paths = JSON.parse(fs.readFileSync('src/data/strokes.json', 'utf8'))['あ']
    const draw = async rev => {
      for (const d of paths) {
        const pts = await p.evaluate(d => {
          const e = document.createElementNS('http://www.w3.org/2000/svg', 'path')
          e.setAttribute('d', d)
          const n = e.getTotalLength()
          return Array.from({ length: 14 }, (_, i) => { const q = e.getPointAtLength((n * i) / 13); return [q.x + 2, q.y - 2] })
        }, d)
        if (rev) pts.reverse()
        const at = q => [box.x + (q[0] / 109) * box.width, box.y + (q[1] / 109) * box.height]
        await p.mouse.move(...at(pts[0])); await p.mouse.down()
        for (const q of pts) await p.mouse.move(...at(q))
        await p.mouse.up()
        if (rev) return
      }
    }
    await draw(true); assert((await text(p)).includes('方向反過來'), '反方向沒有提醒')
    await draw(); assert((await text(p)).includes('描得很好'), '描紅沒過'); await shot(p, 'write-trace')
    await click(p, '自己寫寫看')
    const now = await (await p.$('.pad')).boundingBox(); box.x = now.x; box.y = now.y
    await draw(); await click(p, '寫好了'); assert((await text(p)).includes('寫得很好'), '自己寫沒過')
    await p.reload(); await p.waitForSelector('.pad')
    await toQuiz(p)
    const n = await quiz(p, true)
    assert((await text(p)).includes('學完了'), '沒有完成畫面'); await shot(p, 'done')
    const s = await store(p)
    assert(s.done.h1 && Object.keys(s.cards).length === 10, '進度沒存')
    await p.evaluate(() => {
      const s = JSON.parse(localStorage['mama-nihongo'])
      for (const c of Object.values(s.cards)) c.d -= 1
      localStorage['mama-nihongo'] = JSON.stringify(s)
    })
    await p.goto(URL0 + '#'); await p.reload(); await p.waitForSelector('main')
    await click(p, '開始複習'); await quiz(p)
    assert(Object.values((await store(p)).cards).every(c => c.b === 2), '複習沒有往後排')
    return `題數 ${n}`
  },
  async 每種課都能走完() {
    const ids = ['h11', 'k1', 'k12', 'li8', 'li-pitch', 'ta1', 'gr-te', 'st2', 'ly22', 'n4-6', 'n1-1', 'v5-1', 'v4-41']
    await Promise.all(ids.map(async id => {
      const p = await open('lesson/' + id)
      await toQuiz(p, async i => { await noOverflow(p, id); if (id === 'li8' && i === 10) await shot(p, 'sentence') })
      await quiz(p)
      assert((await text(p)).includes('學完了'), id)
    }))
    return ids.join()
  },
  async 對話錄音小考和手寫複習() {
    const p = await open('lesson/ta5')
    await click(p, '下一步'); await click(p, '🔊 從頭播放'); await wait(300); await shot(p, 'talk-all'); assert(await p.$('.say.now'), '對話沒有播放')
    await click(p, '下一步'); await click(p, '🎤 錄下我唸的'); await ready(p, '唸完了'); await wait(400); await click(p, '唸完了'); await ready(p, '聽我唸的')
    await click(p, '聽我唸的'); await click(p, '想好了'); await shot(p, 'role'); await noOverflow(p, '角色扮演')
    for (let i = 0; i < 5; i++) { await click(p, '下一句'); if ((await text(p)).includes('輪到你了')) await click(p, '想好了') }
    assert((await text(p)).includes('從頭再來'), '對話沒走完')
    const w = await open('lesson/li-pitch'); await click(w, '下一步'); await wait(150); assert(await w.$('.pitch .hi'), '沒有高低音'); await shot(w, 'pitch')
    const e = await open('exam/1'); await quiz(e); assert((await text(e)).includes('100 分'), '小考分數不對')
    const r = await open('review', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=JSON.stringify({v:1,done:{},cards:{'k:つ':{b:3,d:0},'w:沒有這個字':{b:1,d:1},'w:洗[あら]う':{b:2,d:1,z:'洗'}},set:{}})}`)
    assert(await r.$('[data-quiz=write]'), '沒有手寫題'); await shot(r, 'write-quiz'); await quiz(r)
    const c = (await store(r)).cards; assert(c['k:つ'].b === 1 && c['w:洗[あら]う'].b === 3 && !c['w:沒有這個字'], '複習紀錄不對 ' + JSON.stringify(c))
    return ''
  },
  async 貼歌詞() {
    const p = await open('import')
    const [t, a] = await p.$$('input')
    await t.type('自己寫的歌'); await a.type('測試')
    await p.type('textarea', '春風がそっと頬を包む\nもう一度だけ君に会いたかった\n\n二人の運命(さだめ)を信じてる')
    const t0 = Date.now()
    await click(p, '開始整理歌詞'); await p.waitForSelector('.tok', { timeout: 40000 })
    const ms = Date.now() - t0
    const r = await p.$$eval('rt', e => e.map(x => x.textContent))
    assert(r.includes('はるかぜ') && r.includes('さだめ') && r.includes('ふたり'), '唸法不對 ' + r)
    await noOverflow(p, '歌詞')
    await p.evaluate(() => [...document.querySelectorAll('.tok')].find(x => x.textContent.startsWith('会')).click())
    await wait(200); await shot(p, 'song')
    const sh = await p.$eval('.sheet', e => e.innerText)
    assert(sh.includes('見面') && sh.includes('想要'), '單字說明不對 ' + sh)
    await click(p, '加進複習')
    return `解析 ${ms} 毫秒`
  },
  async 休息提醒() {
    const p = await open('kana', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-timer']=JSON.stringify({sec:1797,last:Date.now()})}`)
    await p.waitForSelector('[role=dialog]', { timeout: 15000 }); await wait(1100); await shot(p, 'rest')
    await click(p, '再 5 分鐘')
    const later = await timer(p)
    assert(later >= 1500 && later < 1510, '延後不對')
    const q = await open('kana', `if(!localStorage.seeded2){localStorage.seeded2=1;localStorage['mama-timer']=JSON.stringify({sec:1798,last:Date.now()})}`)
    await q.waitForSelector('[role=dialog]', { timeout: 15000 })
    await click(q, '我休息好了')
    assert((await timer(q)) < 5, '沒有歸零')
    return ''
  },
  async 其他頁面() {
    for (const [h, n] of [['kana', 'chart'], ['write/ツ', 'write-page'], ['course', 'course'], ['songs', 'songs'], ['song/s1', 'pack'], ['folk/f6', 'folk'], ['talk', 'talk'], ['set', 'set']]) {
      for (const size of [1, 2]) {
        const p = await open(h, `localStorage['mama-nihongo']=JSON.stringify({v:1,done:{},cards:{},set:{size:${size}}})`, size === 2 ? 340 : 390)
        await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true }))
        await wait(80); await noOverflow(p, h + size)
        if (h === 'kana') { await p.click('.cell'); await wait(80) }
        if (size === 1) await shot(p, n)
        await p.close()
      }
    }
    await shot(await open('', undefined, 1100, 800), 'desktop')
    return ''
  },
  async 離線() {
    const p = await open('')
    await p.evaluate(async () => { await navigator.serviceWorker.ready })
    await wait(800); await p.reload(); await p.waitForSelector('main')
    await p.setOfflineMode(true); await p.reload(); await p.waitForSelector('main', { timeout: 8000 })
    assert((await text(p)).includes('慢慢來'), '離線打不開')
    return ''
  },
}
let bad = 0
const run = async ([n, f]) => {
  const t = Date.now()
  try { console.log('✓', n, await f(), Date.now() - t + 'ms') } catch (e) { bad++; console.log('✗', n, e.message) }
}
// 麥克風只給最前面的分頁用,所以錄音流程要單獨先跑
const solo = '對話錄音小考和手寫複習'
await run([solo, flows[solo]])
await Promise.all(Object.entries(flows).filter(([n]) => n !== solo).map(run))
if (errs.length) { bad++; console.log('瀏覽器錯誤', [...new Set(errs)]) }
await b.close()
await srv.close()
process.exit(bad ? 1 : 0)
