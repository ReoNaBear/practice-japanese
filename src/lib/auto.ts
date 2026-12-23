import { backupFile, native, reminder } from './native'
import { get, today, type State } from './store'

const KEY = 'mama-backup'
export type Last = { day: string; ok: boolean }
export const lastBackup = (): Last | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }
const ymd = () => new Date().toLocaleDateString('sv')
/** 什麼都還沒學時不要存,免得新裝的空白紀錄混進備份 */
export const worthSaving = (s: State) => Object.keys(s.done).length + Object.keys(s.cards).length > 0
const mark = (l: Last) => { localStorage.setItem(KEY, JSON.stringify(l)); dispatchEvent(new Event(KEY)) }
/** 設定頁開著時,備份好了要馬上更新日期 */
export const onBackup = (f: () => void) => { addEventListener(KEY, f); return () => removeEventListener(KEY, f) }
let saved: State | null = null
/** 自動備份:一天一個檔案,同一天會更新同一個 */
export async function autoBackup(force = false) {
  const s = get()
  if (!native || (!force && (s.set.noBackup || s === saved)) || !worthSaving(s)) return
  try {
    await backupFile.save({ name: `日文時光-${ymd()}.json`, text: JSON.stringify(s) })
    saved = s; mark({ day: ymd(), ok: true })
  } catch { mark({ day: lastBackup()?.day ?? '', ok: false }) }
}
export const studied = (s: State, day = today()) => day in s.daily || Object.values(s.done).includes(day)
/** 打開 App 和離開 App 時各存一次;今天學過就不用再提醒 */
export function startAuto() {
  if (!native) return
  autoBackup()
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { autoBackup(); if (studied(get())) reminder.done({ day: ymd() }).catch(() => {}) } })
}
