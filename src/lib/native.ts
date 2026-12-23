import { TextToSpeech } from '@capacitor-community/text-to-speech'
import { App } from '@capacitor/app'
import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** 是不是裝成 APK 在執行 */
export const native = Capacitor.isNativePlatform()

/** APK 裡不能直接下載檔案,改成叫出手機的分享,可以存到雲端硬碟或傳給家人 */
export async function shareFile(name: string, text: string) {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  await Share.share({ title: name, files: [uri], dialogTitle: '把備份存到哪裡' })
}
/** 存檔:APK 用分享,網頁用下載。回傳要顯示的話 */
export async function saveFile(name: string, text: string): Promise<string> {
  if (native) { try { await shareFile(name, text); return '檔案準備好了，記得確認有存到或傳出去。' } catch { return '這次沒有存出去，需要時再按一次就好。' } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  return '存好了，檔案在「下載」裡。'
}
/** APK 的網頁元件沒有內建語音,改用 Android 系統的 */
export const voice = {
  ja: true,
  busy: false,
  check: () => TextToSpeech.isLanguageSupported({ lang: 'ja-JP' }).then(r => { voice.ja = r.supported }, () => { voice.ja = false }),
  speak: async (text: string, rate: number) => { voice.busy = true; try { await TextToSpeech.speak({ text, lang: 'ja-JP', rate }); voice.ja = true } finally { voice.busy = false } },
  stop: () => { if (voice.busy) TextToSpeech.stop().catch(() => {}) },
  install: () => TextToSpeech.openInstall().catch(() => {}),
}
if (native) voice.check()
type YtState = { signedIn: boolean; rejected?: boolean }
/** 在 App 裡登入 YouTube,付費會員的影片才不會有廣告。只拿得到「有沒有登入」 */
export const ytLogin = registerPlugin<{ status(): Promise<YtState>; open(): Promise<YtState>; logout(): Promise<YtState> }>('YouTubeLogin')
/** 每天提醒:hour 是幾點,-1 是不提醒 */
type Remind = { hour: number; allowed: boolean }
export const reminder = registerPlugin<{ get(): Promise<Remind>; set(o: { hour: number }): Promise<Remind>; done(o: { day: string }): Promise<void>; show(): Promise<void> }>('Reminder')
export const backupFile = registerPlugin<{ save(o: { name: string; text: string }): Promise<{ folder: string }> }>('Backup')
export const ear = registerPlugin<{ available(): Promise<{ ok: boolean }>; start(): Promise<{ texts: string[] }>; stop(): Promise<void>; cancel(): Promise<void> }>('Hear')
/** 手機的返回鍵:回上一頁,在首頁就收到背景 */
export function backKey() {
  if (native) App.addListener('backButton', () => { const show = document.querySelector<HTMLElement>('[data-show] .head .btn'); if (show) show.click(); else if (location.hash.length > 1) history.back(); else App.minimizeApp() })
}
