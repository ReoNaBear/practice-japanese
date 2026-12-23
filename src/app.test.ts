import { createRequire } from 'node:module'
import fs from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { align, kanaRoma, reading, romaji, surface } from './lib/kana'
import { get, grade, GAP, miss, put, readState, today, weakKeys, type Card } from './lib/store'
import { addPackedSongs, mergeSongs, readSongs } from './lib/songfile'
import { songGuide } from './lib/songguide'
import { lineAt, videoId } from './lib/youtube'
import { canReview, dailyQs, week } from './pages/Learn'
import { kanaPool, kanaTest } from './pages/Kana'
import { priceQs } from './pages/More'
import { judge, kanjiNum } from './lib/speech'
import { allergyLine, foodLine, phonesIn, sickLine } from './pages/Trip'
import { tick } from './lib/rest'
import { checkFree, checkStroke, type P } from './lib/strokes'
import { analyzeLine, spoken, useTokenizer } from './lib/analyze'
import { kanaOf, kanjiWords } from './lib/kanji'
import { allSongs, findSongs } from './lib/find'
import { lookQ, mock, readQ, score, type Pack } from './lib/practice'
import { packQs, shortZh, songQs } from './lib/songquiz'
import { type Lesson, illness, foods, needs, trips, allergens, prices, signs, phrases, kanaAudio, lessons, songs, folk, stages, strokes } from './lib/course'

const mp3 = new Set(fs.readdirSync('public/audio'))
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
const pr = JSON.parse(fs.readFileSync('public/data/practice.json', 'utf8')) as Omit<Pack, 'words'>
const pack: Pack = { ...pr, words: kanjiWords(sets.filter(l => /^v[45]/.test(l.id)).flatMap(l => l.words)) }
describe('N4 練習', () => {
  it('填空和短文的題目完整,漢字都有標唸法,聲音都在', () => {
    const bare = (j: string) => /[一-龯々]/.test(j.replace(/[一-龯々ヶ]+\[[^\]]+\]/g, ''))
    for (const c of pr.cloze) {
      expect(c.q.split('___'), c.q).toHaveLength(2); expect(new Set([c.ans, ...c.no]).size, c.q).toBe(4)
      expect([c.q, c.ans, ...c.no].some(bare), c.q).toBe(false); expect(c.why.length).toBeGreaterThan(4); expect(mp3.has(`${c.a}.mp3`), c.q).toBe(true)
    }
    for (const t of pr.texts) {
      expect(new Set([t.ans, ...t.no].map(x => x.j)).size, t.title).toBe(4); expect([...t.lines, t.q, t.ans, ...t.no].some(x => bare(x.j)), t.title).toBe(false)
      for (const x of [...t.lines, t.q]) expect(mp3.has(`${x.a}.mp3`), x.j).toBe(true)
    }
    expect(new Set(pr.texts.map(t => t.id)).size).toBe(pr.texts.length)
  })
  it('漢字題都有四個選項,錯的唸法不會剛好也是對的', () => {
    const all = new Map<string, Set<string>>()
    for (const w of pack.words) all.set(surface(w.j), (all.get(surface(w.j)) ?? new Set()).add(kanaOf(w.j)))
    for (const w of pack.words) {
      const r = readQ(w, pack.words, pack.alt), l = lookQ(w, pack.words)
      expect(new Set([r.ans, ...r.pool]).size, w.j).toBe(4); expect(new Set([l.ans, ...l.pool]).size, w.j).toBe(4)
      for (const x of r.pool) expect(all.get(surface(w.j))!.has(x) || (pack.alt[surface(w.j)] ?? []).includes(x), w.j + ' ' + x).toBe(false)
    }
  })
  it('模擬考三科的題數和計分', () => {
    const qs = mock(pack), all = score(qs, qs.map(q => q.ans))
    expect(all).toEqual([[20, 20], [17, 17], [6, 6]]); expect(score(qs, [])).toEqual([[0, 20], [0, 17], [0, 6]])
    for (const q of qs) expect(q.opts.filter(o => o === q.ans), q.q.key).toHaveLength(1)
  })
})
describe('五十音小考和每日複習', () => {
  const snd = (r: string) => (r === 'wo' ? 'o' : r)
  it('每題有四個唸法不同的選項,平假名和片假名不混', () => {
    expect(kanaPool('h', 'base')).toHaveLength(46); expect(kanaPool('both', 'voiced')).toHaveLength(50); expect(kanaPool('k', 'mine', { 'k:ア': 1, 'k:あ': 1 })).toEqual(['ア'])
    for (let n = 0; n < 15; n++) for (const s of ['h', 'k'] as const) for (const r of ['base', 'voiced', 'yoon'] as const) for (const q of kanaTest(kanaPool(s, r), 999)) {
      const names = q.type === 'roma' ? q.pool : q.pool.map(x => romaji(x)), me = snd(romaji(q.ch!))
      expect(new Set(names.map(snd).filter(x => x !== me)).size, q.ch + ' ' + q.type + q.pool).toBeGreaterThan(2)
      if (q.type === 'kana') for (const x of q.pool) expect(/[ァ-ヶ]/.test(x), q.ch).toBe(s === 'k')
    }
  })
  it('只從學過的範圍出題,該複習的一定在裡面', () => {
    const day = 100, l = lessons.find(x => x.id === 'li1') ?? lessons.find(x => x.sents.length > 2)!, other = lessons.find(x => x.id === 'gr5')!
    const cards: Record<string, Card> = Object.fromEntries([...[...'あいうえおかきくけこ'].map(c => 'k:' + c), ...l.words.map(w => 'w:' + w.j)].map((k, i) => [k, { b: 3, d: i < 3 ? 99 : 110 }]))
    cards['w:' + other.words[0].j] = { b: 1, d: 101 }
    const s = readState(JSON.stringify({ v: 1, done: { [l.id]: 90, [other.id]: 100 }, cards, daily: { 100: 80, 94: 90, 93: 50 } }))
    for (let n = 0; n < 30; n++) {
      const ks = dailyQs(s, day).map(q => q.key)
      expect(new Set(ks).size).toBe(ks.length); expect(ks.length).toBeLessThanOrEqual(20); for (const k of 'あいう') expect(ks).toContain('k:' + k)
      for (const k of ks) expect(k[0] === 's' ? l.sents.some(x => 's:' + x.j === k) : k in cards && k !== 'w:' + other.words[0].j, k).toBe(true)
    }
    expect(week(s, day)).toBe(2)
    expect(canReview(readState(JSON.stringify({ v: 1, done: {}, cards: { 'k:あ': { b: 1, d: 101 } } })), day)).toBe(false)
  })
})
describe('找歌和聽歌認字', () => {
  const st = readState(JSON.stringify({ v: 1, done: {}, cards: {}, songs: [{ id: 'a', title: '雪の華', artist: '中島美嘉', text: '花びらが舞う', fix: {} }, { id: 'show-b', title: '雪の華', artist: 'SHU', text: '花びらが舞う', fix: {}, show: '節目' }], favs: ['my/a'] }))
  const hit = (q: string) => findSongs(allSongs(st), q)
  it('歌名、假名、台灣漢字、羅馬拼音、歌詞都找得到', () => {
    for (const q of ['雪の華', 'ゆきのはな', 'ユキノ', 'yukinohana', '中島']) expect(hit(q).name.map(x => x.to), q).toContain('my/a')
    expect(hit('雪の華').name.map(x => x.to)).toContain('my/show-b')
    expect(hit('櫻').name.length).toBeGreaterThan(0); expect(hit('櫻').name).toEqual(hit('桜').name)
    expect(hit('花びら').words.map(x => x.to)).toEqual(['my/a', 'my/show-b'])
    expect(hit(' ').name).toEqual([]); expect(hit('找不到這首').name).toEqual([])
  })
  it('更新歌曲檔不會弄丟最愛', () => {
    expect(mergeSongs(st.songs, [{ ...st.songs[0], id: 'pack-x', text: '花びらが舞い散る' }]).songs[0].id).toBe('a'); expect(st.favs).toEqual(['my/a'])
    expect(readState('{"v":1,"done":{},"cards":{}}').favs).toEqual([])
  })
})
describe('課程內容', () => {
  it('五十音課的例字只用已經教過的假名', () => {
    for (const st of stages.slice(0, 2)) {
      const seen = new Set<string>(st.id === 'k' ? ['ー'] : [])
      for (const l of st.lessons) { for (const k of l.kana!) for (const c of k) seen.add(c); if (l.tip.includes('停一拍')) { seen.add('っ'); seen.add('ッ') } for (const w of l.words) for (const c of reading(w.j)) expect(seen.has(c), `${l.id} ${reading(w.j)} 的 ${c}`).toBe(true) }
    }
  })
  it('每一課都有內容,編號不重複', () => {
    expect(lessons).toHaveLength(179)
    expect(new Set(lessons.map(l => l.id)).size).toBe(179)
    for (const l of lessons) { expect(l.tip.length).toBeGreaterThan(8); expect(l.words.length + (l.talk?.length ?? 0)).toBeGreaterThan(1) }
  })
  it('每個漢字都有標唸法、每段語音都存在', () => {
    for (const w of [...lessons.flatMap(l => [...l.words, ...l.sents]), ...songs.flatMap(s => s.words), ...folk.flatMap(f => f.lines), ...lessons.flatMap(l => l.talk ?? []), ...sets.flatMap(s => s.words), ...signs, ...allergens, ...prices.flat(), ...Object.values(phrases)]) {
      expect(reading(w.j), w.j).not.toMatch(/[一-龯\[\]]/)
      expect(mp3.has(`${w.a}.mp3`), w.j).toBe(true)
    }
    for (const id of Object.values(kanaAudio)) expect(mp3.has(`${id}.mp3`)).toBe(true)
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
  it('旅行句子都有標唸法、中文和聲音', () => {
    expect(trips.flatMap(t => t.sents).length).toBeGreaterThan(130); expect(new Set(trips.map(t => t.title)).size).toBe(trips.length)
    for (const s of trips.flatMap(t => t.sents)) { expect(/[一-龯々]/.test(reading(s.j)), s.j).toBe(false); expect(s.z.length).toBeGreaterThan(1); expect(mp3.has(`${s.a}.mp3`), s.j).toBe(true) }
    expect(surface(sickLine(illness.slice(0, 2).map(x => x.j)).j)).toBe('私は高血圧と糖尿病があります。'); expect(sickLine([illness[2].j], true).z).toBe('這個人有心臟病。')
    expect(readState('{"v":1,"done":{},"cards":{},"trip":{"fav":[],"hotel":"舊"}}').trip).toMatchObject({ hotel: '舊', sick: [], pal: { med: '' }, rate: 0.2 })
  })
  it('小抄:找得到電話,選項都有聲音,舊資料補得上', () => {
    expect(phonesIn('王小姐 ０９０-1234-5678\n5 號車 2026-12-30 15:30')).toEqual(['090-1234-5678'])
    expect(phonesIn('女兒 +886 912-345-678\n兒子 0912345678')).toEqual(['+886 912-345-678', '0912345678'])
    expect(phonesIn('團號 1234,房號 1203')).toEqual([])
    for (const x of [...illness, ...foods, ...needs]) { expect(/[一-龯々]/.test(reading(x.j)), x.j).toBe(false); expect(mp3.has(`${x.a}.mp3`), x.j).toBe(true) }
    expect(surface(foodLine(foods.slice(0, 2).map(x => x.j), true).j)).toBe('この人は牛肉と豚肉が食べられません。')
    expect(readState('{"v":1,"done":{},"cards":{},"trip":{"fav":[],"pal":{"med":"藥"}}}').trip).toMatchObject({ tour: '', need: [], pal: { med: '藥', food: [], need: [] } })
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
  it('開口說:比唸法不比漢字,亂說不會過', () => {
    expect([100, 380, 1500, 12000, 7].map(kanjiNum)).toEqual(['百', '三百八十', '千五百', '一万二千', '七'])
    const read = (t: string) => analyzeLine(t.replace(/\d+/g, n => kanjiNum(+n))).map(p => reading(p.ruby)).join(''), go = (j: string, ...t: string[]) => judge(j, t, read)
    expect(go('トイレは どこですか。', 'トイレはどこですか').rate).toBe(1)
    expect(go('水[みず]を ください。', '見ずをください').rate).toBe(1)
    expect(go('これは いくらですか。', '今日はいい天気', 'これはいくらですか').rate).toBe(1)
    expect(go('駅[えき]は どこですか。', 'お腹が空きました').rate).toBeLessThan(0.5)
    const v = go('駅[えき]は どこですか。', '今日はどこですか'); expect(v.rate).toBeLessThan(0.85); expect(v.bits.map(b => b.ok)).toEqual([false, true])
    expect(go('はい', 'はいいろのねこがいます').rate).toBeLessThan(0.5)
    for (const l of lessons.filter(l => l.id.startsWith('li'))) for (const x of l.sents) expect(go(x.j, surface(x.j)).rate, x.j).toBe(1)
  })
  it('聽歌認字:答案只有一個,解釋不會太長', () => {
    expect(shortZh('〈藝〉快動作(用慢速度拍攝)；加速')).toBe('快動作')
    const ls = ['白い花が静かに咲く', '青い空を見る', '海で友達と歌う', '春の風が吹く'].map(l => analyzeLine(l)), seen = new Set<string>()
    for (let i = 0; i < 20; i++) for (const q of songQs(ls, {}, true)) {
      seen.add(q.type); const ans = q.ans ?? (q.type === 'say' ? q.item!.j : q.item!.z)
      expect(q.pool.length).toBeGreaterThan(2); expect(q.pool).not.toContain(ans); if (q.blank) expect(q.blank.replace('___', q.ans!).replace(/\[[^\]]*\]/g, '')).toBe(ls.map(l => l.map(p => p.sf).join('')).find(s => s === surface(q.blank!.replace('___', q.ans!))))
    }
    expect([...seen].sort()).toEqual(['fill', 'hear', 'mean', 'say']); expect(songQs([analyzeLine('花')], {}, true)).toEqual([])
    for (const s of songs) for (const q of packQs(s.words)) expect(new Set(q.pool).size, s.title).toBeGreaterThan(2)
  })
})
