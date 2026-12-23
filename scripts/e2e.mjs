// 用真的瀏覽器走過主要流程:先 npm run build,再 node scripts/e2e.mjs [截圖資料夾] [只跑這些流程…]
import puppeteer from 'puppeteer-core'
import { preview } from 'vite'
import fs from 'node:fs'
import os from 'node:os'
import { AsyncLocalStorage } from 'node:async_hooks'

const out = process.argv[2]
if (out) fs.mkdirSync(out, { recursive: true })
const srv = await preview({ preview: { port: 4188, strictPort: true }, logLevel: 'error' })
const URL0 = 'http://localhost:4188/'
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const errs = []
// 每個流程記住自己開的分頁,跑完就關,不然聲音資源會被佔滿
const mine = new AsyncLocalStorage()
const assert = (c, m) => { if (!c) throw new Error(m) }
const wait = ms => new Promise(r => setTimeout(r, ms))

async function open(hash, seed, w = 390, h = 844) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage()
  mine.getStore()?.push(ctx)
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
const unfold = (p, id) => p.$eval(`[data-note=${id}]`, e => { e.open = true })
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
    assert((await p.$$('.step')).length === 2 && (await p.$eval('.step.now', e => e.innerText)).includes('上課'), '第一次打開應該先上課'); await p.click('.step.now'); await wait(60); await click(p, '下一步'); await wait(300); await shot(p, 'kana'); await click(p, '下一步')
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
    await p.click('.step.now'); await wait(60); await quiz(p)
    assert(Object.values((await store(p)).cards).every(c => c.b === 2), '複習沒有往後排')
    return `題數 ${n}`
  },
  async 每種課都能走完() {
    const ids = ['h11', 'k1', 'k12', 'li8', 'li-pitch', 'ta1', 'gr-te', 'st2', 'ly22', 'n4-6', 'n1-1', 'v5-1', 'v4-41', 'v3-1', 'v3-61']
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
    for (const [h, n] of [['kana', 'chart'], ['write/ツ', 'write-page'], ['course', 'course'], ['songs', 'songs'], ['song/s1', 'pack'], ['folk/f6', 'folk'], ['talk', 'talk'], ['notes', 'notes'], ['more', 'more'], ['price', 'price'], ['set', 'set']]) {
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
  async 聽力價錢招牌和常錯的字() {
    await Promise.all(['hear', 'price0', 'price1', 'price2', 'sign'].map(async k => {
      const p = await open('drill/' + k); await noOverflow(p, k); await shot(p, 'drill-' + k)
      const n = await quiz(p); assert(n >= 8 && (await text(p)).includes('練習完成'), k + ' 沒走完 ' + n)
    }))
    const p = await open('drill/weak', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=JSON.stringify({v:1,done:{},cards:{'k:つ':{b:1,d:99999,m:2},'k:あ':{b:1,d:99999,m:1}},set:{}})}`)
    assert(await quiz(p) === 1, '常錯題數不對')
    const c = (await store(p)).cards['k:つ']; assert(c.m === 1 && c.b === 1 && c.d === 99999, '常錯次數不對 ' + JSON.stringify(c))
    return ''
  },
  async 從檔案加歌() {
    const dir = fs.mkdtempSync(os.tmpdir() + '/mama-'), f1 = dir + '/春の歌-測試.txt', f2 = dir + '/歌.json'
    fs.writeFileSync(f1, '春風が吹く\n花が咲く'); fs.writeFileSync(f2, JSON.stringify({ v: 1, kind: 'songs', songs: [{ id: 's9', title: '第二首', artist: '', text: '山に行く', fix: {} }] }))
    const p = await open('songs', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=JSON.stringify({v:1,done:{h1:5},cards:{'k:あ':{b:3,d:99999}},set:{},songs:[]})}`)
    await p.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true }))
    await (await p.$('input[type=file]')).uploadFile(f1, f2); await wait(500)
    assert((await text(p)).includes('加了 2 首歌'), '沒有加進去'); await noOverflow(p, '加歌'); await shot(p, 'songfile')
    const s = await store(p); assert(s.songs.length === 2 && s.done.h1 === 5 && s.cards['k:あ'].b === 3, '進度被動到了')
    fs.rmSync(dir, { recursive: true })
    return ''
  },
  async 小抄() {
    const p = await open('notes')
    await shot(p, 'note-top'); await unfold(p, 'allergy'); await click(p, '蛋'); await click(p, '花生'); assert((await text(p)).includes('我對蛋、花生過敏'), '過敏句子不對')
    await unfold(p, 'hotel'); await p.type('textarea[aria-label^=飯店]', 'テストホテル\n東京都1-2-3'); await p.click('h1'); await wait(100)
    await click(p, '拿給司機看'); await wait(100); assert((await text(p)).includes('東京都1-2-3'), '地址沒出現'); await shot(p, 'note-big')
    await p.goto(URL0 + '#talk'); await p.waitForFunction(() => document.querySelector('details'))
    await p.evaluate(() => { document.querySelectorAll('details')[1].open = true; document.querySelectorAll('details')[1].querySelector('.item').click() })
    await wait(100); await click(p, '☆ 放進我的小抄')
    await p.goto(URL0 + '#notes'); await p.reload(); await p.waitForSelector('main')
    const s = (await store(p)).trip; assert(s.fav.length === 1 && s.allergy.length === 2 && s.hotel.includes('東京都'), '小抄沒存 ' + JSON.stringify(s))
    assert(!(await text(p)).includes('就會出現在這裡。\n在日本'), '收藏沒出現')
    return ''
  },
  async 醫療卡() {
    const old = `localStorage['mama-nihongo']=localStorage['mama-nihongo']??JSON.stringify({v:1,done:{},cards:{},trip:{fav:[],allergy:[],hotel:'舊飯店',sos:'',med:'',sick:[],pal:{allergy:[],sick:[],med:'舊的藥'},rate:0.2,pack:[]}})`
    const p = await open('notes', old); assert((await store(p)).trip.hotel === '舊飯店', '舊小抄不見了')
    const fill = async (id, sel, v) => { await unfold(p, id); await p.type(sel, v); await p.click('h1'); await wait(60) }
    await fill('tour', '[data-note=tour] textarea', '領隊 王小姐 090-1234-5678\n5 號車 2026-12-30'); assert(await p.$$eval('[data-note=tour] a', e => e.map(x => x.getAttribute('href')).join()) === 'tel:09012345678', '領隊電話按鈕不對')
    await fill('sos', '[data-note=sos] textarea', '女兒 +886 912-345-678')
    await unfold(p, 'who'); await p.type('[data-note=who] input', 'WANG MEI'); await click(p, 'AB'); await unfold(p, 'sick'); await click(p, '高血壓'); await unfold(p, 'need'); await click(p, '有假牙'); await unfold(p, 'food'); await click(p, '牛肉'); await unfold(p, 'drug')
    await p.type('[data-note=drug] textarea', 'Penicillin'); await p.click('h1'); await wait(60); assert((await text(p)).includes('我不能吃牛肉'), '不吃的東西句子不對'); await noOverflow(p, '小抄全打開')
    await click(p, '打開醫療卡'); await wait(100); const t = await p.$eval('[data-show]', e => e.innerText)
    for (const x of ['WANG MEI', 'AB型', '高血壓', '有戴假牙', 'Penicillin', '+886 912-345-678']) assert(t.includes(x), '醫療卡少了 ' + x)
    assert(!t.includes('舊的藥'), '混到另一個人的資料'); await noOverflow(p, '醫療卡'); await shot(p, 'medcard'); await p.click('[data-show] .head .btn'); await wait(100)
    await click(p, '一起去的人'); await wait(50); await click(p, '打開醫療卡'); await wait(100); const u = await p.$eval('[data-show]', e => e.innerText); assert(u.includes('舊的藥') && !u.includes('WANG MEI') && !u.includes('高血壓'), '一起去的人醫療卡不對')
    await p.evaluate(() => { location.hash = 'sos' }); await wait(150); await click(p, '走散了，請對方打給領隊'); await wait(100); assert((await text(p)).includes('王小姐'), '緊急頁沒有領隊'); return ''
  },
  async 旅行() {
    const p = await open('talk'); await noOverflow(p, '旅行'); await shot(p, 'trip')
    await p.type('.find input', '廁所'); await wait(100); assert((await text(p)).includes('最近的廁所在哪裡'), '找不到句子'); await shot(p, 'trip-find')
    await p.evaluate(() => scrollTo(0, 400)); await wait(50); const y = await p.evaluate(() => scrollY); await p.evaluate(() => [...document.querySelectorAll('main:not([hidden]) .item')].find(x => x.innerText.includes('最近的廁所')).click()); await wait(150); assert(await p.$('[data-show]'), '沒有放大'); await shot(p, 'trip-show')
    await p.click('[data-show] .head .btn'); await wait(150); assert(Math.abs((await p.evaluate(() => scrollY)) - y) < 5 && await p.$eval('.find input', e => e.value) === '廁所', '返回後位置跑掉')
    await p.evaluate(() => { location.hash = 'sos' }); await wait(150); assert(await p.$$eval('a[href^=tel]', e => e.map(x => x.getAttribute('href')).join()) === 'tel:119,tel:110,tel:05038162787,tel:08010097179', '電話不對'); await noOverflow(p, '緊急'); await shot(p, 'sos')
    await p.evaluate(() => { location.hash = 'money' }); await wait(150); await p.type('input', '1500'); assert((await text(p)).includes('大約 300 元台幣'), '換算不對'); await p.$$eval('input', e => e[1].focus()); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.type('0.21'); assert((await text(p)).includes('大約 315 元台幣'), '改匯率沒有用'); await shot(p, 'money')
    await p.evaluate(() => { location.hash = 'pack' }); await wait(150); await click(p, '護照'); await wait(50); assert((await store(p)).trip.pack[0] === '護照' && (await text(p)).includes('已經好了 1 樣'), '打勾沒存'); await shot(p, 'pack')
    await p.evaluate(() => { location.hash = 'notes' }); await wait(150); await unfold(p, 'sick'); await click(p, '高血壓'); await click(p, '一起去的人'); await unfold(p, 'sick'); await unfold(p, 'allergy'); await click(p, '糖尿病'); await click(p, '花生'); assert((await text(p)).includes('這個人有糖尿病') && (await text(p)).includes('這個人對花生過敏'), '一起去的人句子不對'); await shot(p, 'notes2')
    const t = (await store(p)).trip; assert(t.sick.length === 1 && t.pal.sick[0].startsWith('糖尿病') && t.pal.allergy.length === 1 && !t.allergy.length, '兩個人的資料混在一起'); return ''
  },
  async 跟唱() {
    const p = await open('folk/f6'); await click(p, '跟著一句一句唱'); await wait(200); await noOverflow(p, '跟唱')
    await click(p, '播放'); await wait(300); await shot(p, 'sing')
    await p.waitForFunction(() => document.querySelectorAll('.ly')[1].classList.contains('now'), { timeout: 20000, polling: 200 })
    await click(p, '暫停'); await wait(100); assert((await text(p)).includes('播放'), '沒有暫停')
    // 假的播放器:時間由測試控制
    const y = await open('songs', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=JSON.stringify({v:1,done:{},cards:{},set:{},songs:[{id:'t1',title:'測試',artist:'',text:'春が来た\\n花が咲く\\n山に行く',fix:{}}]})};
      window.__t=0;window.YT={Player:function(el,o){const me=this;window.__p=me;el.textContent='影片';me.getCurrentTime=()=>window.__t;me.seekTo=s=>{window.__t=s;window.__seek=s};me.playVideo=()=>o.events.onStateChange({data:1});me.pauseVideo=()=>o.events.onStateChange({data:2});me.setPlaybackRate=r=>{window.__r=r};me.destroy=()=>{};setTimeout(()=>o.events.onReady({target:me}),20)}}`)
    await y.goto(URL0 + '#my/t1'); await y.waitForFunction(() => [...document.querySelectorAll('button')].some(x => x.innerText.startsWith('跟唱')), { timeout: 40000, polling: 200 })
    await click(y, '跟唱'); await y.evaluate(() => { document.querySelector('details').open = true })
    await y.type('input', 'https://youtu.be/M7lc1UVf-VE'); await click(y, '用這支影片'); await wait(200)
    await click(y, '開始對時間')
    for (const t of [2, 6, 10]) { await y.evaluate(t => { window.__t = t }, t); await click(y, '這句開始了') }
    const saved = (await store(y)).songs[0]; assert(saved.yt === 'M7lc1UVf-VE' && saved.t.join() === '1.75,5.75,9.75', '時間沒存 ' + JSON.stringify(saved))
    const at = () => y.$$eval('.ly', e => e.findIndex(x => x.classList.contains('now')))
    await y.evaluate(() => { window.__t = 7 }); await wait(400); assert(await at() === 1, '沒有跟著時間走')
    await click(y, '重複這句'); await y.evaluate(() => { window.__t = 9.9 }); await wait(400)
    assert(await at() === 1 && await y.evaluate(() => window.__seek) === 5.75, '沒有重複')
    await click(y, '重複這句'); await y.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true })); await click(y, '從頭對一次'); await y.evaluate(() => { window.__t = 4.25 }); await wait(300); assert(await at() === 0, '對時間時不該往下跑'); await click(y, '開始唱了')
    { const g = (await store(y)).songs[0]; assert(g.t.join() === '4,8,12' && g.own, '整首沒有一起挪 ' + g.t) }
    await y.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = true })); await click(y, '歌詞快一點'); assert((await store(y)).songs[0].t.join() === '3.5,7.5,11.5', '快一點沒作用')
    await y.evaluate(() => { window.__t = 8 }); await wait(400); assert(await at() === 1, '挪完沒有跟著走')
    await click(y, '放慢'); assert(await y.evaluate(() => window.__r) === 0.75, '沒有放慢'); await shot(y, 'sing-video')
    const v = await y.evaluate(async () => { scrollTo(0, 9999); await new Promise(r => setTimeout(r, 200)); return [scrollY, document.querySelector('.video').getBoundingClientRect().top] }); assert(v[0] < 90 || v[1] === 0, '影片沒有固定在上面 ' + v)
    return ''
  },
  async 標題列和拼音開關() {
    const seed = `localStorage['mama-nihongo']=localStorage['mama-nihongo']??JSON.stringify({v:1,done:{},cards:{},set:{size:2},songs:[{id:'t1',title:'測試用很長很長的歌名でも大丈夫かな',artist:'',text:Array(8).fill('私は海へ行った\\n東京の夜を抱きしめて').join('\\n'),fix:{},guide:{about:'測試',parts:['一'],points:[['海[うみ]','海']]}}]})`
    const p = await open('my/t1', seed, 360, 760), c = await p.createCDPSession()
    await c.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 48, topMax: 48, bottom: 24, bottomMax: 24 } })
    await p.waitForSelector('.tok', { timeout: 40000 })
    const head = () => p.evaluate(() => { const h = document.querySelector('.head').getBoundingClientRect(), b = document.querySelector('.head .btn').getBoundingClientRect(), t = document.querySelector('h1').getBoundingClientRect(); return [h.top, b.top, t.top, scrollY] })
    let h = await head(); assert(h[1] >= 48 && h[2] >= 48, '標題被鏡頭擋到 ' + h); await shot(p, 'head-top')
    await p.click('.switch'); await wait(200); assert((await store(p)).set.lyRoma === true, '開關沒存'); await noOverflow(p, '拼音')
    const ro = await p.$$eval('.line', e => { const l = e.find(x => x.querySelector('.kr') && x.textContent.includes('私')); return [...l.querySelectorAll('.kr .c i')].map(x => x.textContent).join('-') })
    assert(ro === 'wa-ta-shi-wa-u-mi-e-i-t-ta', '拼音不對 ' + ro)
    await p.evaluate(() => document.querySelector('.switch').scrollIntoView({ block: 'center' })); await wait(150)
    assert(await p.evaluate(() => document.querySelector('.head').offsetHeight) < 48 + 110, '標題列太高'); h = await head(); assert(h[3] > 100 && h[0] === 0 && h[1] >= 48, '捲動後標題沒有固定 ' + h); await shot(p, 'head-roma')
    await click(p, '跟唱'); await wait(500); assert(await p.$('.ly .kr'), '跟唱沒有拼音'); await noOverflow(p, '跟唱拼音'); await shot(p, 'sing-roma')
    const cut = await p.evaluate(() => document.querySelector('.ly.now').getBoundingClientRect().bottom - document.querySelector('.deck').getBoundingClientRect().top); assert(cut <= 0, '唱到的這句被按鈕擋住 ' + cut)
    await click(p, '拼音'); assert(!(await p.$('.ly .kr')), '拼音關不掉')
    for (const x of ['', 'course', 'songs', 'talk', 'set', 'kana', 'more', 'lesson/h11']) {
      await p.evaluate(x => { location.hash = x }, x); await wait(250); await noOverflow(p, x || '今天')
      const y = await p.evaluate(() => Math.min(...[...document.querySelectorAll('main button,main h1,main h2')].map(e => e.getBoundingClientRect()).filter(r => r.height).map(r => r.top)))
      assert(y >= 48, '最上面被擋到 ' + x + ' ' + y); if (['', 'course', 'songs', 'talk'].includes(x)) await shot(p, 'ui-' + (x || 'home'))
    }
    return ''
  },
  // 手機把字型和螢幕都放大時
  async 手機放大() {
    const seed = `localStorage['mama-fs']='1.6';localStorage['mama-nihongo']=localStorage['mama-nihongo']??JSON.stringify({v:1,done:{h1:1},cards:{},set:{size:1,romaji:true},songs:[{id:'t1',title:'長い名前の歌でも大丈夫かな',artist:'歌手の名前',text:Array(9).fill('もっと違う季節に会いたかった').join('\\n'),fix:{}}]})`
    for (const h of ['', 'course', 'kana', 'write/あ', 'songs', 'talk', 'notes', 'sos', 'money', 'pack', 'more', 'set', 'lesson/h11', 'kanatest', 'review', 'speak', 'n4', 'n4d/read', 'n4d/g', 'text/r3', 'text/l6', 'mock', 'my/t1']) {
      const p = await open(h, seed, 320, 640); await wait(/^(n4|text|mock)/.test(h) ? 700 : 150); await noOverflow(p, '放大 ' + h)
      if (h === 'notes') { await p.$$eval('details', e => e.forEach(x => { x.open = true })); await wait(50); await noOverflow(p, '放大 小抄打開') }
      const cut = await p.$$eval('button,.btn,summary,h1,h2', es => es.filter(e => e.clientWidth && e.offsetParent && e.scrollWidth > e.clientWidth + 3).map(e => e.innerText.slice(0, 12)))
      assert(!cut.length, `放大 ${h} 字被切掉:${cut}`)
      if (h === 'songs') assert(await p.evaluate(() => document.documentElement.hasAttribute('data-tight')), '沒有換成省空間的排法')
      if (h !== 'my/t1') continue
      await ready(p, '跟唱'); await click(p, '跟唱'); await p.evaluate(() => document.querySelectorAll('.ly')[7].click()); await wait(900)
      const r = await p.evaluate(() => { const q = x => document.querySelector(x).getBoundingClientRect(); return [q('.ly.now').top - q('.head').bottom, q('.deck').top - q('.ly.now').top] })
      assert(r[0] >= 0 && r[1] > 120, '放大時現在這句被蓋住 ' + r); await shot(p, 'zoom-sing')
    }
  },
  async 節目版() {
    const o = { id: 't1', title: '春の歌', artist: '本人', text: '春が来た\n花が咲く\n山に行く', fix: {} }, v = { ...o, id: 'show-1', artist: '参加者', show: '測試節目', text: '花が咲く\n春が来た', yt: 'M7lc1UVf-VE', t: [1, 5], guide: { about: '春天的歌', parts: [], points: [['春[はる]', '春天']] } }
    const p = await open('songs', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=${JSON.stringify(JSON.stringify({ v: 1, done: {}, cards: {}, set: {}, songs: [o, v] }))}}`)
    let t = await text(p); assert(t.includes('我的歌（1）') && t.includes('節目版（1）'), '兩個清單沒有分開')
    await click(p, '節目版'); assert((await text(p)).includes('測試節目'), '沒有節目名稱'); await noOverflow(p, '節目版'); await shot(p, 'show-list')
    await click(p, '春の歌\n参加者'); await p.waitForSelector('.tok', { timeout: 40000 }); t = await text(p)
    assert(t.includes('参加者') && t.includes('「測試節目」') && !t.includes('每一段的意思'), '節目版說明不對'); await noOverflow(p, '節目版歌詞'); await shot(p, 'show-song')
    assert(await p.$$eval('.line .tok', e => e.map(x => x.textContent).join('').indexOf('花') < e.map(x => x.textContent).join('').indexOf('春')), '順序不是節目版的')
    await click(p, '這首歌的其他版本'); await click(p, '本人'); await p.waitForFunction(() => location.hash === '#my/t1' && document.body.innerText.includes('節目版（1）'), { timeout: 5000, polling: 100 })
    return ''
  },
  async 五十音小考() {
    const p = await open('kana'); await click(p, '五十音小考'); await ready(p, '開始'); await click(p, '混著考'); await click(p, '10 題'); await shot(p, 'kt'); await noOverflow(p, '五十音小考')
    await click(p, '開始'); await p.waitForSelector('[data-quiz=roma]'); await shot(p, 'kt-roma'); assert((await quiz(p, true)) === 11, '題數不對')
    let t = await text(p); assert(t.includes('10 題裡第一次就答對 9 題') && t.includes('再考這 1 個字'), '成績不對 ' + t.slice(0, 80)); await shot(p, 'kt-end')
    await click(p, '再考這 1 個字'); assert((await quiz(p)) === 1, '沒有只考答錯的'); assert((await text(p)).includes('全部都認得'), '全對沒有稱讚')
    await click(p, '重新選範圍'); await click(p, '學過的'); assert((await text(p)).includes('還沒學過'), '沒學過時沒有說明')
    return ''
  },
  async 每日複習() {
    const cards = Object.fromEntries([...'あいうえおかきくけこさしすせそ'].map((c, i) => ['k:' + c, { b: 3, d: i < 2 ? 1 : 99999 }]))
    const p = await open('', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=${JSON.stringify(JSON.stringify({ v: 1, done: { h1: 1 }, cards, set: {} }))}}`)
    const now = () => p.$eval('.step.now', e => e.innerText); assert((await now()).includes('每日複習') && (await p.$$('.step')).length === 3, '首頁沒有每日複習'); await shot(p, 'daily-home'); await noOverflow(p, '首頁每日複習')
    await p.click('.step.now'); await wait(60); await quiz(p); const t = await text(p); assert(t.includes('今天的複習完成了') && t.includes('有 1 天做了複習'), '複習沒有完成'); await shot(p, 'daily-end')
    const s = await store(p); assert(Object.keys(s.daily).length === 1 && s.cards['k:あ'].d > 1 && s.cards['k:う'].d === 99999, '複習時間被打亂')
    await click(p, '回首頁'); assert((await text(p)).includes('今天做完了') && (await now()).includes('上課'), '做完後首頁沒有變'); await shot(p, 'daily-done')
    return ''
  },
  async 開口說() {
    const fake = `window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){setTimeout(()=>{const x=window.__say?.shift();if(x)this.onresult({results:[[{transcript:x}]]});else this.onerror({error:'no-speech'});this.onend()},80)}stop(){}abort(){}}`
    const p = await open('speak', fake); await ready(p, '🗣'); await noOverflow(p, '開口說')
    const said = await p.$eval('.card > .jp', e => { const c = e.cloneNode(true); c.querySelectorAll('rt').forEach(x => x.remove()); return c.textContent })
    await p.evaluate(s => { window.__say = [s, 'まったく違う話です'] }, said)
    await click(p, '🗣'); await p.waitForFunction(() => document.body.innerText.includes('聽懂了，說得很清楚'), { timeout: 30000, polling: 100 }); await shot(p, 'speak')
    await click(p, '🗣'); await p.waitForFunction(() => document.body.innerText.includes('手機聽到：まったく'), { timeout: 5000, polling: 100 }); assert(!(await text(p)).includes('說得很清楚'), '亂說也算對')
    await click(p, '🗣'); await wait(300); assert((await text(p)).includes('沒有聽到聲音'), '沒聲音時沒有說明')
    for (let i = 0; i < 8; i++) await click(p, i < 7 ? '下一句' : '完成'); assert((await text(p)).includes('8 句都練完了'), '沒有結束')
    const q = await open('speak', 'delete window.webkitSpeechRecognition;delete window.SpeechRecognition'); await wait(200); assert((await text(q)).includes('沒有語音辨識'), '不支援時沒有說明')
    return ''
  },
  async N4練習() {
    const p = await open('more'); await click(p, 'N4 練習'); await ready(p, '看漢字'); await noOverflow(p, 'N4'); await shot(p, 'n4')
    for (const [t, a] of [['看漢字', 'n4-read'], ['看假名', 'n4-look'], ['文法填空', 'n4-g'], ['單字填空', 'n4-w']]) {
      await click(p, t); await p.waitForSelector('[data-quiz]'); await noOverflow(p, t); await shot(p, a)
      if (a === 'n4-read') assert(!(await p.$('.big ruby')) && !(await p.$('.big rt')), '看漢字題把唸法標出來了')
      assert((await quiz(p, true)) === 11, t + ' 題數不對'); assert((await text(p)).includes('10 題裡第一次就答對 9 題'), t + ' 成績不對'); await click(p, '回上一頁'); await ready(p, '看漢字')
    }
    for (const [t, first, a] of [['看短文', '1．公園的規定', 'n4-text'], ['聽對話', '1．約在', 'n4-talk']]) {
      await click(p, t); await click(p, first); await p.waitForSelector('[data-text]')
      if (a === 'n4-talk') { assert(!(await text(p)).includes('人が'), '還沒答就看得到對話'); await click(p, '🔊 開始聽'); await wait(700); assert((await text(p)).includes('停止'), '對話沒有播放') }
      await shot(p, a); await p.evaluate(() => { const m = document.querySelector('[data-text]'); [...m.querySelectorAll('.opt')].find(o => o.querySelector('.jp').cloneNode(true) && [...o.querySelectorAll('rt')].reduce((s, r) => s.replace(r.textContent, ''), o.textContent) === m.dataset.answer)?.click() })
      await wait(80); assert((await text(p)).includes('答對了'), t + ' 答對沒有反應'); await noOverflow(p, t); await shot(p, a + '-done'); await click(p, '回 N4'); await ready(p, '看漢字')
    }
    assert((await text(p)).includes('（1/10）') && (await text(p)).includes('（1/12）'), '答對過沒有記住')
    return ''
  },
  async 模擬考() {
    const p = await open('mock'); await ready(p, '開始'); let n = 0
    for (let s = 0; s < 3; s++) {
      await click(p, '開始'); await wait(80); assert(await p.$('[role=timer]'), '沒有計時')
      if (s === 2) { await click(p, '🔊 開始聽'); await wait(300); assert((await text(p)).includes('播放中'), '聽力沒有播放') }
      await shot(p, 'mock' + s); await noOverflow(p, '模擬考')
      for (let k = 0; k < 30; k++) {
        const skip = s === 0 && k === 3
        if (!skip) await p.evaluate(() => { const a = document.querySelector('[data-mock]').dataset.answer; [...document.querySelectorAll('.opt')].find(o => { const c = o.cloneNode(true); c.querySelectorAll('rt').forEach(r => r.remove()); return c.textContent === a }).click() })
        n++; await wait(20)
        const last = (await text(p)).includes('交卷'); await click(p, last ? '交卷' : '下一題'); if (last) break
      }
      if (s === 0) { assert((await text(p)).includes('還有 1 題沒有選'), '沒有提醒漏答'); await click(p, '直接交卷') }
    }
    const t = await text(p); assert(n === 43 && t.includes('答對 98%') && t.includes('沒答對的 1 題') && t.includes('這題沒有選'), '成績不對 ' + n + t.slice(0, 200)); await shot(p, 'mock-end'); await noOverflow(p, '模擬考結果')
    const m = (await store(p)).mocks; assert(m.length === 1 && m[0].s[0][0] === 19, '模擬考沒有記錄')
    return ''
  },
  async 找歌和最愛() {
    const o = { id: 't1', title: '雪の華', artist: '本人', text: '白い花が静かに咲く\n青い空を見る\n海で友達と歌う\n春の風が吹く', fix: {} }, more = Array.from({ length: 9 }, (_, i) => ({ id: 'x' + i, title: '歌' + i, artist: '人', text: '山', fix: {} }))
    const p = await open('songs', `if(!localStorage.seeded){localStorage.seeded=1;localStorage['mama-nihongo']=${JSON.stringify(JSON.stringify({ v: 1, done: {}, cards: {}, set: {}, songs: [o, ...more] }))}}`)
    await p.type('.find input', 'ゆきのはな'); await wait(100); assert((await text(p)).includes('雪の華'), '用假名找不到'); await click(p, '清除')
    await p.type('.find input', '友達と'); await wait(100); assert((await text(p)).includes('歌詞裡有「友達と」'), '用歌詞找不到'); await noOverflow(p, '找歌'); await shot(p, 'find')
    await click(p, '雪の華'); await p.waitForSelector('.tok', { timeout: 40000 }); await click(p, '♡ 加到'); await shot(p, 'fav')
    await click(p, '聽歌認字'); await shot(p, 'songquiz'); const n = await quiz(p); assert(n >= 4, '聽歌認字題數太少 ' + n); assert((await text(p)).includes('第一次就答對'), '沒有結果'); await click(p, '回到歌曲')
    await click(p, '← 返回'); await wait(150); assert(await p.$eval('.find input', e => e.value) === '友達と', '回來時搜尋字不見了'); await click(p, '清除')
    assert((await text(p)).includes('我的最愛（1）'), '最愛沒有出現'); await shot(p, 'favs'); await p.reload(); await p.waitForSelector('main'); assert((await store(p)).favs[0] === 'my/t1', '最愛沒有存')
    await click(p, '雪の華'); await ready(p, '♥ 已經'); await click(p, '♥ 已經'); assert(!(await store(p)).favs.length, '最愛拿不掉')
    await p.evaluate(() => { location.hash = 'song/' + 'x' }); await wait(80)
    return ''
  },
  async 全部下載後斷網() {
    const p = await open('set'); await p.evaluate(async () => { await navigator.serviceWorker.ready }); await wait(500); await p.reload(); await p.waitForSelector('main')
    await click(p, '開始下載')
    await p.waitForFunction(() => document.body.innerText.includes('全部下載好了'), { timeout: 60000, polling: 300 })
    await shot(p, 'offline'); await p.setOfflineMode(true)
    for (const h of ['lesson/v3-61', 'import']) { await p.goto(URL0 + '#' + h); await p.reload(); await p.waitForSelector('main') }
    const id = JSON.parse(fs.readFileSync('src/data/course.json', 'utf8')).prices[2][3].a
    const t = await p.evaluate(async id => { const a = new Audio(`./audio/${id}.mp3`); await a.play(); for (let i = 0; i < 50 && a.currentTime < 0.3; i++) await new Promise(r => setTimeout(r, 100)); return [a.currentTime, a.duration, a.readyState, a.error?.message] }, id)
    assert(t[0] >= 0.3, '斷網後沒有聲音 ' + t)
    await p.type('input', '歌'); await p.type('textarea', '春風が吹く'); await click(p, '開始整理歌詞'); await p.waitForSelector('.tok', { timeout: 40000 })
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
  const t = Date.now(), own = []
  try { console.log('✓', n, await mine.run(own, f), Date.now() - t + 'ms') } catch (e) { bad++; console.log('✗', n, e.message) }
  await Promise.all(own.map(c => c.close().catch(() => {})))
}
// 麥克風只給最前面的分頁用,跟唱要量聲音的時間,這兩個都單獨先跑
const solo = ['對話錄音小考和手寫複習', '跟唱']
const only = process.argv.slice(3), todo = Object.entries(flows).filter(([n]) => !only.length || only.includes(n))
for (const x of todo.filter(([n]) => solo.includes(n))) await run(x)
// 一次最多跑四個,太多一起跑會互相拖慢
const queue = todo.filter(([n]) => !solo.includes(n))
await Promise.all([0, 1, 2, 3].map(async () => { for (let x = queue.shift(); x; x = queue.shift()) await run(x) }))
if (errs.length) { bad++; console.log('瀏覽器錯誤', [...new Set(errs)]) }
await b.close()
await srv.close()
process.exit(bad ? 1 : 0)
