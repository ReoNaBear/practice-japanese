/** 學習時間累計:有在看、有在操作才算;離開 5 分鐘以上就當作休息過了 */
export type Timer = { sec: number; last: number }
export const IDLE = 120, BREAK = 300
export function tick(t: Timer, now: number, active: boolean): Timer {
  const gap = (now - t.last) / 1000
  if (gap >= BREAK) return { sec: 0, last: active ? now : t.last }
  if (!active) return t
  return { sec: t.sec + Math.min(Math.max(gap, 0), IDLE), last: now }
}
