// 產生 App 圖示:node scripts/make-icons.mjs
import puppeteer from 'puppeteer-core'
const b = await puppeteer.launch({ executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
const p = await b.newPage()
for (const s of [192, 512]) {
  await p.setViewport({ width: s, height: s })
  await p.setContent(`<body style="margin:0;background:#3f6b59;display:grid;place-items:center;height:100vh;font:500 ${s * 0.56}px 'Yu Gothic UI',Meiryo;color:#f5f2e9" lang="ja">あ</body>`)
  await p.screenshot({ path: `public/icon-${s}.png` })
}
await b.close()
