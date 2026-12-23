// 在模擬器上實際操作 APK:node scripts/apk-test.mjs <apk> <結果資料夾>   (由 .github/workflows/apk-test.yml 執行)
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
const [apk, out] = process.argv.slice(2), PKG = 'io.github.reonabear.nihongo'
fs.mkdirSync(out, { recursive: true })
const lines = [], wait = ms => new Promise(r => setTimeout(r, ms))
const log = m => { console.log(m); lines.push(m); fs.writeFileSync(out + '/result.txt', lines.join('\n') + '\n') }
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', timeout: 60000 })
const sh = (...a) => adb('shell', ...a)
const shot = n => fs.writeFileSync(`${out}/${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 3e7, timeout: 30000 }))
const top = () => sh('dumpsys activity activities').split('\n').find(l => /topResumedActivity|ResumedActivity:/.test(l))?.trim() ?? ''
let ws, id = 0
async function start() {
  sh('am', 'start', '-n', PKG + '/.MainActivity')
  for (let i = 0; i < 40; i++) {
    await wait(1000)
    try {
      const pid = sh('pidof', PKG).trim()
      adb('forward', 'tcp:9333', 'localabstract:webview_devtools_remote_' + pid)
      const t = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(x => x.type === 'page')
      if (!t) continue
      ws = new WebSocket(t.webSocketDebuggerUrl)
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no })
      if (await js(`!!document.querySelector('main')`)) return
    } catch { /* 還沒開好 */ }
  }
  throw new Error('App 沒有開起來')
}
function js(code) {
  return new Promise((ok, no) => {
    const n = ++id, t = setTimeout(() => no(new Error('沒有回應:' + code.slice(0, 60))), 60000)
    const f = e => { const m = JSON.parse(e.data); if (m.id !== n) return; clearTimeout(t); ws.removeEventListener('message', f); const x = m.result?.exceptionDetails; x ? no(new Error(x.exception?.description ?? x.text)) : ok(m.result?.result?.value) }
    ws.addEventListener('message', f)
    ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: code, awaitPromise: true, returnByValue: true, userGesture: true } }))
  })
}
const text = () => js('document.body.innerText')
const click = async t => { if (!(await js(`(()=>{const e=[...document.querySelectorAll('button,a,summary')].find(x=>x.innerText.trim().startsWith(${JSON.stringify(t)})&&!x.disabled);e?.click();return !!e})()`))) throw new Error('找不到按鈕:' + t); await wait(500) }
const go = async h => { await js(`location.hash=${JSON.stringify(h)}`); await wait(900) }
const until = async (f, m, s = 20) => { for (let i = 0; i < s * 2; i++) { if (await f()) return; await wait(500) } throw new Error(m) }
const assert = (c, m) => { if (!c) throw new Error(m) }
/** 點系統畫面上的按鈕(例如允許麥克風) */
async function tap(re, times = 12) {
  for (let i = 0; i < times; i++) {
    try {
      sh('uiautomator', 'dump', '/sdcard/u.xml')
      const n = [...sh('cat', '/sdcard/u.xml').matchAll(/<node [^>]*>/g)].map(x => x[0]).find(x => re.test(x))
      if (n) { const [, a, b, c, d] = n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).map(Number); sh('input', 'tap', String((a + c) >> 1), String((b + d) >> 1)); return true }
    } catch { /* 畫面還在動 */ }
    await wait(700)
  }
  return false
}
let bad = 0
const test = async (n, f, must = true) => { try { log(`✓ ${n} ${(await f()) ?? ''}`) } catch (e) { if (must) bad++; log(`${must ? '✗' : '△'} ${n} ${e.message}`); try { shot('fail-' + lines.length) } catch { /* 沒圖也沒關係 */ } } }

// 雲端模擬器剛開機很忙,系統自己的「沒有回應」視窗會擋住畫面
sh('settings', 'put', 'global', 'hide_error_dialogs', '1'); await wait(15000)
if (await tap(/text="Wait"/, 2)) log('  關掉系統的沒有回應視窗')
adb('install', '-r', apk)
await start(); await wait(1500)
log('網頁元件 ' + await js('navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]') + ' 防止螢幕關閉 ' + await js('!!navigator.wakeLock'))
await test('首頁', async () => { shot('home'); assert((await text()).includes('上課'), '首頁不對') })
await test('先斷網,其他功能都要能用', async () => { sh('cmd', 'connectivity', 'airplane-mode', 'enable'); await wait(2000); assert(await js(`fetch('https://www.google.com/generate_204',{mode:'no-cors'}).then(()=>false,()=>true)`), '網路沒有斷') })
await test('發音', async () => { await go('kana'); await js(`(()=>{const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){window.__a=this;return p.call(this)};document.querySelector('.cell').click()})()`); await until(() => js('window.__a?.currentTime>0.2'), '沒有聲音'); shot('kana') })
await test('N3 單字課', async () => { await go('lesson/v3-1'); await until(async () => (await text()).includes('下一步'), '課程沒出現'); await click('下一步'); shot('n3') })
await test('歌詞解析', async () => {
  await go('import')
  await js(`(()=>{const s=(e,v)=>{Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))};s(document.querySelector('input'),'測試歌');s(document.querySelector('textarea'),'春風がそっと頬を包む')})()`)
  await click('開始整理歌詞'); await until(() => js(`[...document.querySelectorAll('rt')].some(x=>x.textContent==='はるかぜ')`), '沒有標出唸法', 60); shot('lyrics')
})
await test('唸自己貼的歌詞(系統語音)', async () => {
  const T = `window.Capacitor.Plugins.TextToSpeech`
  log('  支援日文 ' + await js(T + `.isLanguageSupported({lang:'ja-JP'}).then(r=>r.supported)`))
  const r = await js(`(async()=>{const t=Date.now();await ${T}.speak({text:'春風が吹く',lang:'ja-JP',rate:0.85});return Date.now()-t})()`)
  assert(r > 400, '太快結束,可能沒有唸 ' + r); return r + 'ms'
}, false)
await test('跟唱會一句一句往下走', async () => {
  await js(`(()=>{const s=JSON.parse(localStorage['mama-nihongo']);s.songs[0].text='春が来た\\n花が咲く\\n山に行く';localStorage['mama-nihongo']=JSON.stringify(s)})()`)
  await js('setTimeout(()=>location.reload(),50)'); await wait(3000)
  await until(async () => (await text()).includes('跟唱'), '沒有跟唱按鈕', 60); await click('跟唱'); await click('播放')
  await until(() => js(`[...document.querySelectorAll('.ly')].findIndex(x=>x.classList.contains('now'))>=1`), '停在第一句', 30); shot('sing'); await click('返回').catch(() => {})
})
await test('錄音:會詢問麥克風,允許後錄得到', async () => {
  await go('lesson/li-pitch'); await click('下一步'); await click('🎤'); await wait(1500); shot('mic')
  assert(await tap(/permission_allow_foreground_only_button/), '沒有出現麥克風詢問')
  await until(async () => (await text()).includes('唸完了'), '沒有開始錄'); await wait(1000); await click('唸完了'); await until(async () => (await text()).includes('聽我唸的'), '沒有錄到')
})
await test('備份會叫出分享', async () => { await go('set'); assert(!(await text()).includes('開始下載'), '不該有下載區'); await js(`[...document.querySelectorAll('h2')].at(-1).scrollIntoView()`); await wait(500); shot('set'); await click('存成檔案'); await wait(3500); const t = top(); shot('share'); assert(/chooser|resolver/i.test(t), '沒有分享畫面 ' + t); sh('input', 'keyevent', '4'); await wait(1500) })
await test('每天提醒:同意通知後會排時間,也跳得出來', async () => {
  await go('set'); await click('晚上 8 點'); assert(await tap(/permission_allow_button"/), '沒有詢問通知'); await until(async () => (await text()).includes('設好了'), '沒有設好'); shot('remind-set')
  assert(sh('dumpsys', 'alarm').includes('nihongo.REMIND'), '沒有排時間')
  await click('先看看提醒'); await wait(1500); assert(sh('dumpsys', 'notification', '--noredact').includes('來複習一下吧'), '沒有跳出提醒'); sh('cmd', 'statusbar', 'expand-notifications'); await wait(1500); shot('remind'); sh('cmd', 'statusbar', 'collapse'); await wait(800)
  await click('不提醒'); await wait(800); assert(!/nihongo\.REMIND/.test(sh('dumpsys', 'alarm').split('Past-due')[0].split('Alarm Stats')[0]) || await js(`window.Capacitor.Plugins.Reminder.get().then(r=>r.hour)`) === -1, '關不掉')
})
await test('自動備份:檔案在「文件」裡,內容讀得回來', async () => {
  await js(`(()=>{const s=JSON.parse(localStorage['mama-nihongo']);s.done={h1:1};localStorage['mama-nihongo']=JSON.stringify(s)})()`); await js('setTimeout(()=>location.reload(),50)'); await wait(3500)
  await until(() => js(`!!JSON.parse(localStorage['mama-backup']??'null')?.ok`), '沒有備份成功')
  const D = '/sdcard/Documents/日文時光備份', f = sh('ls', D).trim().split(/\s+/); assert(f.length === 1 && /^日文時光-\d{4}-\d\d-\d\d\.json$/.test(f[0]), '檔名不對 ' + f)
  assert(JSON.parse(sh('cat', D + '/' + f[0])).songs[0].title === '測試歌', '內容不對'); await go('set'); await js(`document.querySelector('.switch').scrollIntoView({block:'center'})`); await wait(400); shot('backup'); assert((await text()).includes('上次備份'), '沒有顯示'); return f[0]
})
await test('緊急電話:只跳到撥號畫面,不會直接打出去', async () => {
  await go('sos'); shot('sos'); await js(`document.querySelector('a[href="tel:119"]').click()`); await wait(3500); const t = top(); shot('dial')
  assert(/dialer|DialtactsActivity/i.test(t), '沒有撥號畫面 ' + t); assert(!/mCallState=[12]/.test(sh('dumpsys', 'telephony.registry')), '直接打出去了'); await start()
})
await test('語音辨識', async () => { const r = await js(`window.Capacitor.Plugins.Hear.available().then(r=>r.ok)`); await go('speak'); await wait(800); shot('speak'); return r ? '有' : '這台模擬器沒有' }, false)
await test('返回鍵:先回上一頁,在首頁才離開', async () => { await js(`location.hash=''`); await wait(600); await go('songs'); sh('input', 'keyevent', '4'); await wait(1500); assert(await js('location.hash.length<=1'), '沒有回首頁'); sh('input', 'keyevent', '4'); await wait(2000); assert(!top().includes(PKG), '沒有離開') })
await test('關掉、清除瀏覽器資料、蓋過安裝後,紀錄都還在', async () => {
  await start(); const before = await js(`localStorage['mama-nihongo']`); assert(before?.includes('測試歌'), '一開始就沒有紀錄')
  await wait(3000); sh('am', 'force-stop', PKG); try { sh('pm', 'clear', 'com.android.chrome') } catch { log('  這台沒有 Chrome 可以清') }
  adb('install', '-r', apk); await start(); const now = JSON.parse(await js(`localStorage['mama-nihongo']`)), old = JSON.parse(before), diff = Object.keys(old).filter(k => k !== 'mins' && JSON.stringify(old[k]) !== JSON.stringify(now[k])); assert(!diff.length, '紀錄不一樣了 ' + diff); await go('songs'); assert((await text()).includes('測試歌'), '歌不見了')
})
// 同一段程式也在一般的 Chrome 跑,分得出是 App 的問題還是這台電腦被 YouTube 擋
const YT = v => `(async()=>{if(!window.YT?.Player)await new Promise((ok,no)=>{window.onYouTubeIframeAPIReady=ok;const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.onerror=()=>no(new Error('連不上'));document.head.append(s)});return new Promise(ok=>{const d=document.createElement('div');document.body.prepend(d);const p=new YT.Player(d,{videoId:'${v}',width:300,height:200,playerVars:{playsinline:1},events:{onReady:()=>{p.mute();p.playVideo()},onStateChange:e=>e.data===1&&ok('播放中'),onError:e=>ok('錯誤 '+e.data)}});setTimeout(()=>ok('等太久'),20000)})})()`
sh('cmd', 'connectivity', 'airplane-mode', 'disable'); await wait(6000)
log('  App 網址 ' + await js('location.origin'))
await test('手機把字型和螢幕放大,版面跟著變', async () => {
  const size = () => js('parseFloat(getComputedStyle(document.documentElement).fontSize)'), before = await size()
  sh('settings', 'put', 'system', 'font_scale', '1.5'); sh('wm', 'density', '540'); await wait(4000); await start(); await wait(1500)
  try {
    assert(await size() > before, '字沒有變大'); assert(await js(`document.documentElement.hasAttribute('data-tight')`), '沒有換排法')
    for (const h of ['', 'songs', 'kana', 'set']) { await go(h); shot('zoom-' + (h || 'home')); assert(await js('document.documentElement.scrollWidth<=innerWidth+1'), h + ' 橫向超出') }
    // 系統沒有再另外放大一次:版面用的字級和實際畫出來的要一樣
    const k = await js(`(()=>{const s=document.createElement('span');s.style.cssText='font-size:100px;position:absolute';s.textContent='字';document.body.append(s);const w=s.getBoundingClientRect().width;s.remove();return w})()`)
    assert(k < 115, '系統又放大了一次 ' + k); return before + ' → ' + await size()
  } finally { sh('settings', 'put', 'system', 'font_scale', '1.0'); sh('wm', 'density', 'reset'); await wait(4000); await start() }
})
await test('YouTube 登入畫面:打得開、關得掉,沒登入就說沒登入', async () => {
  const P = 'window.Capacitor.Plugins.YouTubeLogin'
  assert(await js(P + '.status().then(r=>r.signedIn)') === false, '還沒登入卻說登入了')
  await js(`void ${P}.open().then(r=>{window.__yt=r})`); await wait(9000); shot('yt-login')
  assert(await tap(/text="完成"/), '沒有「完成」按鈕'); await until(() => js('!!window.__yt'), '關不掉')
  assert(await js('window.__yt.signedIn') === false, '沒登入卻說登入了')
  assert(await js(P + '.logout().then(r=>r.signedIn)') === false, '登出不對'); assert((await js(`localStorage['mama-nihongo']`)).includes('測試歌'), '登出把紀錄清掉了')
})
for (const v of ['M7lc1UVf-VE', 'jNQXAC9IVRw']) await test('YouTube ' + v, async () => { const r = await js(YT(v)); shot('youtube'); assert(r === '播放中', r) }, false)
await test('對照:一般 Chrome 的 YouTube', async () => {
  const { default: puppeteer } = await import('puppeteer-core'), { createServer } = await import('node:http')
  const srv = createServer((_, r) => r.end('<!doctype html><body></body>')).listen(4199)
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
  const p = await b.newPage(); await p.goto('http://localhost:4199/')
  const r = [await p.evaluate(YT('M7lc1UVf-VE')), await p.evaluate(YT('jNQXAC9IVRw'))].join('、')
  await b.close(); srv.close(); return r
}, false)
try { const c = adb('logcat', '-d', '-b', 'crash'); if (c.includes(PKG)) { bad++; log('✗ 有當機紀錄\n' + c.slice(0, 1500)) } } catch { /* 沒有當機紀錄 */ }
log(bad ? `有 ${bad} 項沒過` : '全部通過')
process.exit(bad ? 1 : 0)
