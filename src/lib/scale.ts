import { registerPlugin } from '@capacitor/core'
import { native } from './native'

const KEY = 'mama-fs', root = document.documentElement
const apply = (s: number) => root.style.setProperty('--fs', String(Math.min(2, Math.max(0.85, s || 1))))
/** 一行放不到 15 個字就改用省空間的排法:留白變小、按鈕變矮,字不縮 */
const fit = () => { root.toggleAttribute('data-tight', innerWidth / parseFloat(getComputedStyle(root).fontSize) < 15) }
/** 換字的大小之後重新看版面夠不夠寬 */
export const setSize = (n: number) => { root.dataset.size = String(n); fit() }
/** 跟著手機的「字型大小」一起放大 */
export function initScale() {
  apply(+(localStorage.getItem(KEY) ?? 1)); fit()
  addEventListener('resize', fit)
  if (native) registerPlugin<{ get(): Promise<{ scale: number }> }>('TextScale').get().then(r => { localStorage.setItem(KEY, String(r.scale)); apply(r.scale); fit() }, () => {})
}
