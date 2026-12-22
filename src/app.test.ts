import { createRequire } from 'node:module'
import fs from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { align, kanaRoma, reading, romaji, surface } from './lib/kana'
import { get, grade, GAP, miss, put, readState, today, weakKeys, type Card } from './lib/store'
import { addPackedSongs, mergeSongs, readSongs } from './lib/songfile'
import { songGuide } from './lib/songguide'
import { lineAt, videoId } from './lib/youtube'
import { priceQs } from './pages/More'
import { allergyLine } from './pages/Trip'
import { tick } from './lib/rest'
import { checkFree, checkStroke, type P } from './lib/strokes'
import { analyzeLine, spoken, useTokenizer } from './lib/analyze'
import { type Lesson, allergens, prices, signs, phrases, kanaAudio, lessons, songs, folk, stages, strokes } from './lib/course'

describe('假名', () => {
  it('羅馬拼音', () => {
    expect(romaji('切[きっ]符[ぷ]')).toBe('kippu')
    expect(romaji('コーヒー')).toBe('koohii')
    expect(romaji('私[わたし]は 日本[にほん]へ 行[い]きます。', true)).toBe('watashi wa nihon e ikimasu')
    expect(romaji('すみません、駅[えき]は どこですか。', true)).toBe('sumimasen eki wa dokodesuka')
    expect(romaji('こんにちは')).toBe('konnichiwa')
    expect(romaji('母[はは]')).toBe('haha')
    expect(romaji('母[はは]は', true)).toBe('haha wa')
    expect(romaji('雑誌[ざっし] マッチ')).toBe('zasshi matchi')
  })
  it('漢字和唸法對齊', () => {
    expect(align('食べ物', 'たべもの')).toBe('食[た]べ物[もの]')
    expect(align('抱きしめ', 'だきしめ')).toBe('抱[だ]きしめ')
    expect(align('夜空', 'よぞら')).toBe('夜空[よぞら]')
  })
})
const sets: Lesson[] = [5, 4, 3].flatMap(n => JSON.parse(fs.readFileSync(`public/data/vocab/n${n}.json`, 'utf8')))
describe('課程內容', () => {
  it('五十音課的例字只用已經教過的假名', () => {
    for (const st of stages.slice(0, 2)) {
      const seen = new Set<string>(st.id === 'k' ? ['ー'] : [])
      for (const l of st.lessons) { for (const k of l.kana!) for (const c of k) seen.add(c); if (l.tip.includes('停一拍')) { seen.add('っ'); seen.add('ッ') } for (const w of l.words) for (const c of reading(w.j)) expect(seen.has(c), `${l.id} ${reading(w.j)} 的 ${c}`).toBe(true) }
    }
  })
  it('每一課都有內容,編號不重複', () => {
    expect(lessons).toHaveLength(160)
    expect(new Set(lessons.map(l => l.id)).size).toBe(160)
    for (const l of lessons) { expect(l.tip.length).toBeGreaterThan(8); expect(l.words.length + (l.talk?.length ?? 0)).toBeGreaterThan(1) }
  })
  it('每個漢字都有標唸法、每段語音都存在', () => {
    for (const w of [...lessons.flatMap(l => [...l.words, ...l.sents]), ...songs.flatMap(s => s.words), ...folk.flatMap(f => f.lines), ...lessons.flatMap(l => l.talk ?? []), ...sets.flatMap(s => s.words), ...signs, ...allergens, ...prices.flat(), ...Object.values(phrases)]) {
      expect(reading(w.j), w.j).not.toMatch(/[一-龯\[\]]/)
      expect(fs.existsSync(`public/audio/${w.a}.mp3`), w.j).toBe(true)
    }
    for (const id of Object.values(kanaAudio)) expect(fs.existsSync(`public/audio/${id}.mp3`)).toBe(true)
  })
  it('單字假名齊全、筆順齊全', () => {
    const one = stages.slice(0, 2).flatMap(s => s.lessons.flatMap(l => l.kana!)).filter(k => k.length === 1)
    for (const k of one) expect(strokes[k]?.length, k).toBeGreaterThan(0)
    expect(strokes['あ']).toHaveLength(3); expect(strokes['き']).toHaveLength(4); expect(strokes['ツ']).toHaveLength(3)
  })
})
describe('複習與休息', () => {
  it('答對延後、答錯隔天再來', () => {
    expect(grade({ b: 1, d: 10 }, true, 10)).toEqual({ b: 2, d: 12 })
    expect(grade({ b: 6, d: 10 }, false, 10)).toEqual({ b: 1, d: 11, m: 1 })
    expect(grade({ b: 8, d: 0 }, true, 0).d).toBe(GAP[8])
  })
  it('換日以當地時間為準', () => { expect(today(new Date(2026, 0, 2, 0, 1)) - today(new Date(2026, 0, 1, 23, 59))).toBe(1) })
  it('不是備份的檔案會被擋下', () => { expect(() => readState('{"a":1}')).toThrow(); expect(readState('{"v":1,"done":{},"cards":{}}').set.rest).toBe(30) })
  it('連續學 30 分鐘才提醒,離開 5 分鐘重新計算', () => {
    let t = { sec: 0, last: 0 }
    for (let s = 1; s <= 1800; s++) t = tick(t, s * 1000, true)
    expect(t.sec).toBeCloseTo(1800)
    expect(tick(t, 1800_000 + 299_000, false).sec).toBeCloseTo(1800)
    expect(tick(t, 1800_000 + 300_000, true).sec).toBe(0)
  })
})
describe('常錯的字', () => {
  it('答錯兩次算常錯,答對會慢慢退出', () => {
    let c: Card = { b: 3, d: 1 }
    c = grade(c, false, 5); c = grade(c, false, 6)
    const s = { ...readState(null), cards: { 'w:x': c, 'w:y': { b: 1, d: 1, m: 1 } } }
    expect(weakKeys(s)).toEqual(['w:x'])
    expect(miss(miss(c, true), true)).toEqual({ b: 1, d: 7 })
  })
  it('舊的紀錄打開後會補上新欄位', () => { expect(readState('{"v":1,"done":{},"cards":{}}').trip.fav).toEqual([]) })
})
describe('旅行和跟唱', () => {
  it('價錢選項各不相同,答案在題目裡', () => { for (const l of [0, 1, 2]) for (const q of priceQs(l)) { expect(q.pool).not.toContain(q.item!.z); expect(new Set(q.pool).size).toBe(5) } })
  it('過敏句子', () => {
    const j = allergens.slice(0, 3).map(a => a.j)
    expect(surface(allergyLine(j.slice(0, 2)).j)).toBe('私は卵と牛乳のアレルギーがあります。これに入っていますか。')
    expect(surface(allergyLine(j).j)).toContain('卵、牛乳、小麦の')
  })
  it('YouTube 連結', () => {
    for (const u of ['https://youtu.be/M7lc1UVf-VE?si=abc', 'https://www.youtube.com/watch?app=desktop&v=M7lc1UVf-VE&t=3', 'https://m.youtube.com/shorts/M7lc1UVf-VE', 'https://music.youtube.com/watch?v=M7lc1UVf-VE']) expect(videoId(u)).toBe('M7lc1UVf-VE')
    expect(videoId('https://example.com/watch')).toBe(null)
  })
  it('依時間找到現在這句', () => { expect(lineAt([1, 5, null, 9], 0)).toBe(-1); expect(lineAt([1, 5, null, 9], 6)).toBe(1); expect(lineAt([1, 5, null, 9], 20)).toBe(3) })
})
describe('傳歌給家人', () => {
  it('每首預設歌曲都能找到對應解說，歌手不同不會誤配', () => {
    for (const song of songs) expect(songGuide(song.title, song.artist)?.about, song.title).toBeTruthy()
    expect(songGuide(songs[0].title, '另一位歌手')).toBeUndefined()
  })
  const a = { id: 'a', title: '歌一', artist: '甲', text: '春が来た', fix: { 春: 'はる' }, yt: 'M7lc1UVf-VE', t: [1] }
  it('只加新歌,同一首更新,原本的都留著', () => {
    const r = mergeSongs([a, { ...a, id: 'b', title: '歌二' }], [{ ...a, id: 'z', text: '花が咲く', t: undefined, fix: { 花: 'はな' } }, { ...a, id: 'c', title: '歌三' }])
    expect([r.added, r.updated, r.songs.length]).toEqual([1, 1, 3])
    expect(r.songs[0]).toMatchObject({ id: 'a', text: '花が咲く', yt: a.yt, fix: { 春: 'はる', 花: 'はな' } })
    expect(r.songs[0].t).toBeUndefined()
  })
  it('自己調過的影片時間,更新歌曲檔時不會被蓋掉', () => {
    const o = { id: 'a', title: '春', artist: '', text: '春', fix: {}, yt: 'aaaaaaaaaaa', t: [5], own: true }, n = { ...o, yt: 'bbbbbbbbbbb', t: [1], own: undefined }
    expect(mergeSongs([o], [n]).songs[0]).toMatchObject({ yt: 'aaaaaaaaaaa', t: [5], own: true })
    expect(mergeSongs([{ ...o, own: undefined }], [n]).songs[0]).toMatchObject({ yt: 'bbbbbbbbbbb', t: [1] })
    expect(mergeSongs([o], [{ ...n, own: true }]).songs[0].t).toEqual([1])
  })
  it('節目版和原本的歌分開,不會互相蓋掉', () => {
    const o = { id: 'a', title: '歌', artist: '歌手', text: '春が来た', fix: {} }, v = { ...o, id: 'show-x', show: '節目', text: '花が咲く' }
    const r = mergeSongs([o], readSongs('x.json', JSON.stringify({ songs: [v, { ...o, id: 'b', title: '歌二', show: 3 }] })))
    expect(r).toMatchObject({ added: 2, updated: 0 }); expect(r.songs[0]).toEqual(o); expect(r.songs[1].show).toBe('節目'); expect(r.songs[2].show).toBeUndefined()
    expect(mergeSongs(r.songs, [v])).toMatchObject({ added: 0, updated: 1 })
  })
  it('APK 附的歌只在有更新時加進去,自己刪掉的不會一直跑回來', async () => {
    const keep = get().songs, ls = new Map<string, string>()
    let body = JSON.stringify({ songs: [{ id: 'show-a', title: '附的歌', artist: '', text: '春が来た', fix: {}, show: '節目' }] })
    vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => { ls.set(k, v) } })
    vi.stubGlobal('fetch', async () => new Response(body))
    try {
      put({ songs: [] }); await addPackedSongs(); expect(get().songs.map(s => s.title)).toEqual(['附的歌'])
      put({ songs: [] }); await addPackedSongs(); expect(get().songs).toEqual([])
      body = body.replace('春が来た', '花が咲く'); await addPackedSongs(); expect(get().songs[0].text).toBe('花が咲く')
      body = '<!doctype html>'; await addPackedSongs(); expect(get().songs).toHaveLength(1)
    } finally { vi.unstubAllGlobals(); put({ songs: keep }) }
  })
  it('解說會一起讀進來,格式不對的就略過', () => {
    const g = { about: '春天的歌', parts: ['第一段', 3], points: [['春[はる]', '春天'], ['x']] }
    expect(readSongs('x.json', JSON.stringify({ songs: [{ ...a, guide: g }] }))[0].guide).toEqual({ about: '春天的歌', parts: ['第一段'], points: [['春[はる]', '春天']] })
    expect(readSongs('x.json', JSON.stringify({ songs: [{ ...a, guide: 5 }] }))[0].guide).toBeUndefined()
  })
  it('讀文字檔和歌曲檔,不對的檔案會擋下來', () => {
    expect(readSongs('ふるさと - 合唱.txt', '\uFEFF春が来た\n')[0]).toMatchObject({ title: 'ふるさと', artist: '合唱', text: '春が来た' })
    expect(readSongs('x.json', JSON.stringify({ v: 1, kind: 'songs', songs: [a, { title: 3 }] }))).toEqual([a])
    expect(() => readSongs('x.txt', 'hello')).toThrow(); expect(() => readSongs('x.json', '{}')).toThrow()
  })
})
describe('手寫判斷', () => {
  const h: P[] = [[20, 50], [90, 50]], v: P[] = [[55, 10], [55, 95]]
  it('描紅', () => {
    expect(checkStroke([[24, 54], [86, 47]], h)).toBe('ok')
    expect(checkStroke([[90, 50], [20, 50]], h)).toBe('reverse')
    expect(checkStroke(v, h)).toBe('off')
  })
  it('自己寫:大小位置不拘,畫數和順序要對', () => {
    const small = [h, v].map(s => s.map(p => [p[0] / 2 + 5, p[1] / 2 + 5] as P))
    expect(checkFree(small, [h, v]).ok).toBe(true)
    expect(checkFree([v, h], [h, v]).ok).toBe(false)
    expect(checkFree([h], [h, v]).msg).toContain('2 畫')
  })
})
describe('歌詞解析', () => {
  beforeAll(async () => {
    const k = createRequire(import.meta.url)('kuromoji')
    const t = await new Promise<any>((ok, no) => k.builder({ dicPath: 'node_modules/kuromoji/dict/' }).build((e: unknown, x: unknown) => (e ? no(e) : ok(x))))
    useTokenizer(t, JSON.parse(fs.readFileSync('public/data/zhdict.json', 'utf8')))
  }, 30000)
  const kn = (s: string, fix = {}) => analyzeLine(s, fix).map(p => reading(p.ruby)).join('')
  it('標音和唸出來的聲音都用訂正過的', () => {
    const ps = analyzeLine('好きな女性が飛び出そう', { 女性: 'ひと', 飛び出そう: '飛[と]び出[だ]そう' })
    expect(ps.map(p => p.ruby).join('')).toBe('好[す]きな女性[ひと]が飛[と]び出[だ]そう')
    expect(spoken(ps)).toBe('好きなひとがとびだそう')
    expect(spoken(analyzeLine('運命(さだめ)を信じる'))).toBe('さだめを信じる')
  })
  it('每個假名上的羅馬拼音', () => {
    const r = (s: string) => { const ps = analyzeLine(s); return ps.map((p, i) => kanaRoma(p.ruby, p.tail, ps[i + 1]?.ruby).flatMap(g => g.c.map(c => c.r)).filter(Boolean).join('-')).filter(Boolean).join(' ') }
    expect(r('私は海へ行った')).toBe('wa-ta-shi wa u-mi e i-t-ta')
    expect(r('母は花を見る')).toBe('ha-ha wa ha-na o mi-ru')
    expect(r('静かだった')).toMatch(/da-?t ?-?ta$/)
    expect(r('はるかへ')).toMatch(/^ha-ru-ka e$/)
    const f = (s: string, t = false) => kanaRoma(s, t).flatMap(g => g.c.map(c => c.k + c.r))
    expect(f('マッチのコーヒー')).toEqual(['マma', 'ッt', 'チchi', 'のno', 'コko', 'ーo', 'ヒhi', 'ーi'])
    expect(f('今日[きょう]は、', true)).toEqual(['きょkyo', 'うu', 'はwa', '、'])
    expect(f('切[きっ]符[ぷ] OK')).toEqual(['きki', 'っp', 'ぷpu', ' OK'])
  })
  it('修正常見的唸法誤判', () => {
    expect(kn('二人の夜')).toBe('ふたりのよる')
    expect(kn('ずっと側にいるよ')).toBe('ずっとそばにいるよ')
    expect(kn('一人で泣いた')).toBe('ひとりでないた')
    expect(kn('時が過ぎても')).toBe('ときがすぎても')
    expect(kn('日本の歌')).toBe('にほんのうた')
    expect(kn('これは何ですか')).toBe('これはなんですか')
    expect(kn('何も言わない')).toBe('なにもいわない')
  })
  it('整句課文的唸法大多正確', () => {
    const all = lessons.flatMap(l => l.sents), bad = all.filter(s => kn(surface(s.j)) !== reading(s.j).replace(/ /g, ''))
    console.log('唸法正確', all.length - bad.length, '/', all.length, bad.map(s => surface(s.j) + '→' + kn(surface(s.j))))
    expect(bad.length / all.length).toBeLessThan(0.06)
  })
  it('動詞變化合成一個詞,找得到原形和意思', () => {
    const p = analyzeLine('君に会いたかった').find(x => x.base === '会う')!
    expect(p.sf).toBe('会いたかった'); expect(p.zh).toContain('見面'); expect(p.notes.join()).toContain('想要')
    expect(analyzeLine('抱きしめて').some(x => x.zh?.includes('擁抱'))).toBe(true)
  })
  it('括號標音、自己改的唸法都會採用', () => {
    expect(kn('二人の運命(さだめ)')).toBe('ふたりのさだめ')
    expect(kn('瞬間を', { 瞬間: 'とき' })).toBe('ときを')
  })
})
