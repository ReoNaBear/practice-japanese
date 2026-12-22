import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** 是不是裝成 APK 在執行 */
export const native = Capacitor.isNativePlatform()

/** APK 裡不能直接下載檔案,改成叫出手機的分享,可以存到雲端硬碟或傳給家人 */
export async function shareFile(name: string, text: string) {
  const { uri } = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
  await Share.share({ title: name, files: [uri], dialogTitle: '把備份存到哪裡' })
}
/** 手機的返回鍵:回上一頁,在首頁就收到背景 */
export function backKey() {
  if (native) App.addListener('backButton', () => { if (location.hash.length > 1) history.back(); else App.minimizeApp() })
}
