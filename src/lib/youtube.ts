/** 從各種 YouTube 網址取出影片編號 */
export function videoId(s: string): string | null {
  const m = s.trim().match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|embed\/|live\/))([\w-]{11})(?![\w-])/)
  return m?.[1] ?? null
}
export type Player = { getCurrentTime(): number; seekTo(s: number, a: boolean): void; playVideo(): void; pauseVideo(): void; setPlaybackRate(r: number): void; destroy(): void }
let api: Promise<any> | null = null
export function loadYT(): Promise<any> {
  const w = window as any
  if (w.YT?.Player) return Promise.resolve(w.YT)
  return (api ??= new Promise((ok, no) => {
    w.onYouTubeIframeAPIReady = () => ok(w.YT)
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.onerror = () => { api = null; s.remove(); no(new Error('YouTube 沒有連上')) }
    document.head.append(s)
  }))
}
/** 現在唱到第幾句:最後一個已經開始的 */
export function lineAt(t: (number | null)[], now: number): number {
  let r = -1
  t.forEach((x, i) => { if (x !== null && x <= now) r = i })
  return r
}
