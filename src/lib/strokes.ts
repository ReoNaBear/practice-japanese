export type P = [number, number]
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** 依長度平均取點 */
export function resample(p: P[], n = 24): P[] {
  if (p.length < 2) return Array.from({ length: n }, () => p[0] ?? [0, 0])
  const acc = [0]
  for (let i = 1; i < p.length; i++) acc.push(acc[i - 1] + dist(p[i - 1], p[i]))
  const total = acc[acc.length - 1]
  if (!total) return Array.from({ length: n }, () => p[0])
  let j = 1
  return Array.from({ length: n }, (_, k) => {
    const d = (total * k) / (n - 1)
    while (j < p.length - 1 && acc[j] < d) j++
    const f = (d - acc[j - 1]) / (acc[j] - acc[j - 1] || 1)
    return [p[j - 1][0] + (p[j][0] - p[j - 1][0]) * f, p[j - 1][1] + (p[j][1] - p[j - 1][1]) * f] as P
  })
}
export const gap = (a: P[], b: P[]) => a.reduce((s, x, i) => s + dist(x, b[i]), 0) / a.length
export type Verdict = 'ok' | 'reverse' | 'off'
/** 描紅:一筆一筆比對,標準放得很寬(格子寬 109) */
export function checkStroke(user: P[], ref: P[], limit = 17): Verdict {
  const u = resample(user), r = resample(ref)
  const d = gap(u, r)
  if (d > limit * 0.55 && gap([...u].reverse(), r) < d * 0.6) return 'reverse'
  return d <= limit ? 'ok' : 'off'
}
function box(ss: P[][]) {
  const a = ss.flat(), xs = a.map(p => p[0]), ys = a.map(p => p[1])
  const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0
  const k = 80 / Math.max(w, h, 1)
  return ss.map(s => s.map(p => [(p[0] - x0 - w / 2) * k, (p[1] - y0 - h / 2) * k] as P))
}
/** 自己寫:大小和位置不拘,只看筆畫數、順序、方向和形狀 */
export function checkFree(user: P[][], ref: P[][]): { ok: boolean; msg: string } {
  if (user.length !== ref.length) return { ok: false, msg: `這個字是 ${ref.length} 畫，剛剛寫了 ${user.length} 畫。看一次筆順再試試。` }
  const u = box(user), r = box(ref)
  for (let i = 0; i < r.length; i++) {
    const v = checkStroke(u[i], r[i], 19)
    if (v === 'reverse') return { ok: false, msg: `形狀很接近了！第 ${i + 1} 畫的方向反過來寫就對了。` }
    if (v === 'off') return { ok: false, msg: `第 ${i + 1} 畫再調整一下，和淺色的字比比看。` }
  }
  return { ok: true, msg: '寫得很好，看得很清楚！' }
}
