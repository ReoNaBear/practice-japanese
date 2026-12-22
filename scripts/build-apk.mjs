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
run('npx tsc --noEmit'); run('npx vite build'); run('npx cap sync android')
// 只有測試用的版本才打開,讓測試程式能連進去看;給家人的版本不會開
if (process.env.MAMA_TEST) {
  const f = 'android/app/src/main/assets/capacitor.config.json', c = JSON.parse(fs.readFileSync(f, 'utf8'))
  c.android.webContentsDebuggingEnabled = true
  if (process.env.MAMA_HOST) c.server = { ...c.server, hostname: process.env.MAMA_HOST }
  fs.writeFileSync(f, JSON.stringify(c))
}
run(process.platform === 'win32' ? '.\\gradlew.bat assembleRelease --console=plain -q' : './gradlew assembleRelease -q', 'android')
fs.mkdirSync('release', { recursive: true })
const out = `release/mama-nihongo-${name}.apk`
fs.copyFileSync('android/app/build/outputs/apk/release/app-release.apk', out)
console.log(out, (fs.statSync(out).size / 1e6).toFixed(1) + ' MB', '版本', code)
