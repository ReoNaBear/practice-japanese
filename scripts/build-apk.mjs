// 打包 APK:node scripts/build-apk.mjs <簽章資料夾>   完成後在 release/
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
const key = path.resolve(process.argv[2] ?? '../mama-nihongo-key', 'key.properties')
if (!fs.existsSync(key)) throw new Error('找不到簽章鑰匙:' + key)
const d = new Date(), z = n => String(n).padStart(2, '0')
// 版本號碼用時間產生,新的一定比舊的大,才能直接蓋過去安裝
const code = `${d.getFullYear() % 100}${z(d.getMonth() + 1)}${z(d.getDate())}${z(d.getHours())}`, name = `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
const env = { ...process.env, APK: '1', MAMA_KEY: key, MAMA_CODE: code, MAMA_NAME: name, ANDROID_HOME: process.env.ANDROID_HOME ?? path.join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk') }
const run = (c, cwd = '.') => execSync(c, { cwd, env, stdio: 'inherit' })
// 裝過的手機,紀錄是跟著這個網址存的;改了就會讀不到舊紀錄
if (JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8')).server?.hostname !== 'reonabear.github.io') throw new Error('App 的內部網址不可以改,不然大家的學習紀錄會不見')
run('npx tsc --noEmit'); run('npx vite build')
// 給家人的歌只在自己的電腦有,不進 GitHub;雲端打包的版本沒有這個檔案
if (fs.existsSync('歌詞/給媽媽的歌.json') && !process.env.MAMA_TEST) { fs.copyFileSync('歌詞/給媽媽的歌.json', 'dist-app/family-songs.json'); console.log('附上給家人的歌。這個 APK 只給家人,不要公開分享') }
run('npx cap sync android')
// 只有測試用的版本才打開,讓測試程式能連進去看;給家人的版本不會開
if (process.env.MAMA_TEST) {
  const f = 'android/app/src/main/assets/capacitor.config.json', c = JSON.parse(fs.readFileSync(f, 'utf8'))
  c.android.webContentsDebuggingEnabled = true
  fs.writeFileSync(f, JSON.stringify(c))
}
run(process.platform === 'win32' ? '.\\gradlew.bat assembleRelease --console=plain -q' : './gradlew assembleRelease -q', 'android')
if (process.platform === 'win32') run('.\\gradlew.bat --stop -q', 'android') // 不要留在背景佔記憶體
fs.mkdirSync('release', { recursive: true })
const out = `release/mama-nihongo-${name}.apk`
fs.copyFileSync('android/app/build/outputs/apk/release/app-release.apk', out)
console.log(out, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB', '版本', code)
