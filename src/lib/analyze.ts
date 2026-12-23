import { align, hasKanji, reading, surface, toHira } from './kana'
import { ver, wordIndex } from './course'

export type Tok = { surface_form: string; pos: string; pos_detail_1: string; conjugated_form: string; basic_form: string; reading?: string; pronunciation?: string }
/** 歌詞裡的一個詞:ruby 是標好唸法的寫法,base 是字典形 */
export type Piece = { sf: string; ruby: string; base: string; zh?: string; notes: string[]; word: boolean; card?: string; say?: string; tail?: boolean }
/** 要唸出來的文字:唸法有訂正過就用假名,不然語音會照漢字唸 */
export const spoken = (ps: Piece[]) => ps.map(p => p.say ?? p.sf).join('')

const own = new Map<string, { j: string; z: string }>()
const clash = new Set<string>(['何時', '分', '家', '辛い', '来る', '来た', '何'])
for (const w of wordIndex.values()) {
  const s = surface(w.j), o = own.get(s)
  if (o && reading(o.j) !== reading(w.j)) clash.add(s)
  if (!o) own.set(s, w)
}
const PART: Record<string, string> = {
  は: '點出主題「說到…」', が: '指出主詞「是誰、是什麼」；放句尾或句中也可以是「可是」', を: '動作的對象', に: '時間、地點或對象', へ: '往…的方向', で: '在…、用…', と: '和…；或引用說的話', も: '也', の: '的', から: '從…；因為', まで: '到…為止', より: '比…', ね: '…對吧', よ: '…喔', な: '感嘆或叮嚀的語氣', か: '…嗎', だけ: '只有', しか: '只（後面接否定）', ばかり: '淨是、剛剛', さえ: '連…都', ほど: '…的程度', くらい: '大約、…的程度', ぐらい: '大約、…的程度', けど: '可是', けれど: '可是', のに: '明明…卻', ので: '因為', って: '說是…、所謂的', て: '然後（連接動作）', ば: '如果', ても: '就算…也', でも: '可是；就算', ながら: '一邊…一邊', や: '…啦…啦（列舉）', さ: '…啦（輕鬆語氣）', わ: '…呀（柔和語氣）', ぞ: '…喔（強調）', ぜ: '…喔（豪邁）', など: '等等', し: '又…又…', たり: '有時…有時…', つつ: '一邊…',
}
const END: Record<string, string> = {
  ない: '不…、沒有…', ぬ: '不…（古早說法）', ん: '不…', ず: '不…（古早說法）', た: '…了（過去）', だ: '是…（口語）', です: '是…（禮貌）', ます: '禮貌說法', たい: '想要…', う: '…吧、打算…', よう: '…吧、打算…', れる: '被…或能夠…', られる: '被…或能夠…', せる: '讓…', させる: '讓…', そう: '看起來好像…', らしい: '好像、聽說…', まい: '不會…、不想…', てる: '正在…、一直…', でる: '正在…、一直…', いる: '正在…、一直…', ちゃう: '…掉了、不小心就…', じゃう: '…掉了、不小心就…', しまう: '…掉了、不小心就…', くれる: '為我…', あげる: '為你…', もらう: '請人…', いく: '…下去、漸漸…', くる: '…起來、…過來', みる: '試試看…', おく: '先…好', ゆく: '…下去、漸漸…', ほしい: '希望你…', ください: '請…', て: '然後、請…', で: '然後、請…', ば: '如果…', ながら: '一邊…一邊…', ても: '就算…也', でも: '就算…也', なら: '如果是…', たら: '如果…、…之後',
}

let tokenizer: { tokenize(s: string): Tok[] } | null = null
let dict: Record<string, string> = {}
export function useTokenizer(t: typeof tokenizer, d: Record<string, string>) { tokenizer = t; dict = d }

let loading: Promise<void> | null = null
export function loadAnalyzer(): Promise<void> {
  if (tokenizer) return Promise.resolve()
  return (loading ??= (async () => {
    const [{ default: Loader }, { default: Tokenizer }, res] = await Promise.all([import('kuromoji/src/loader/DictionaryLoader.js'), import('kuromoji/src/Tokenizer.js'), fetch(`./data/zhdict.json?v=${ver}`)])
    if (!res.ok) throw new Error('字典下載失敗')
    dict = await res.json()
    const loader = new Loader('dict')
    loader.loadArrayBuffer = async (f: string, cb: (e: unknown, b: ArrayBuffer | null) => void) => {
      let buf: ArrayBuffer
      try {
        const r = await fetch('./' + f.replace('.dat.gz', '.bin'))
        if (!r.ok || !r.body) throw new Error('字典下載失敗')
        buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
      } catch (e) { return cb(e, null) }
      cb(null, buf)
    }
    const dic = await new Promise<unknown>((ok, no) => loader.load((e: unknown, d: unknown) => (e ? no(e) : ok(d))))
    tokenizer = new Tokenizer(dic)
  })().catch(e => { loading = null; throw e }))
}

/** 結尾的「は、へ」是不是唸 wa、e:字典的發音欄會寫成 ワ、エ */
const tail = (t: Tok) => (/は$/.test(t.surface_form) && /ワ$/.test(t.pronunciation ?? '')) || (/へ$/.test(t.surface_form) && /エ$/.test(t.pronunciation ?? ''))
const hira = (t: Tok) => toHira(t.reading ?? t.surface_form)
/** 用我們核對過的唸法修正常見誤判,例如「側」是 そば、「過ぎる」是 すぎる */
function rubyOf(sf: string, base: string, read: string, prevNum: boolean): string {
  if (!hasKanji(sf)) return sf
  if (!prevNum) for (const key of [sf, base]) {
    const o = own.get(key)
    if (!o || clash.has(key)) continue
    if (key === sf) return o.j.replace(/ /g, '')
    const m = o.j.match(/^([一-龯々]+)\[([^\]]+)\]/)
    if (m && sf.startsWith(m[1]) && !hasKanji(sf.slice(m[1].length))) return `${m[1]}[${m[2]}]${sf.slice(m[1].length)}`
  }
  return align(sf, read)
}
/** 字典的第一個解釋不是歌裡的意思,換成常用的 */
const BETTER: Record<string, string> = { 頃: '時候、那陣子', 身: '身體、自己', 重荷: '重擔、負擔', いたい: '想待在、想要一直…', すべて: '全部、一切', かまう: '介意、理會', 引き際: '該退場的時候', 命ずる: '命令' }
const look = (s: string) => own.get(s)?.z ?? BETTER[s] ?? dict[s]

export function analyzeLine(line: string, fix: Record<string, string> = {}): Piece[] {
  // 歌詞常寫成「運命(さだめ)」,括號裡的唸法直接採用
  const local: Record<string, string> = { ...fix }
  const clean = line.replace(/([一-龯々]+)[（(]([ぁ-ゖー]+)[）)]/g, (_, k, r) => ((local[k] = r), k))
  const ts = tokenizer!.tokenize(clean)
  const out: Piece[] = []
  let i = 0
  while (i < ts.length) {
    const t = ts[i], prevNum = i > 0 && ts[i - 1].pos_detail_1 === '数'
    // 名詞類:往後找字典裡最長的組合(一+人、夜+空)
    if (['名詞', '接頭詞', '連体詞', '副詞', '形容動詞'].includes(t.pos)) {
      let n = 1
      for (let k = Math.min(4, ts.length - i); k > 1; k--) {
        const g = ts.slice(i, i + k), s = g.map(x => x.surface_form).join('')
        if (g.every(x => ['名詞', '接頭詞'].includes(x.pos)) && (own.has(s) || local[s] || (hasKanji(s) && dict[s]))) { n = k; break }
      }
      const g = ts.slice(i, i + n), sf = g.map(x => x.surface_form).join('')
      let read = g.map(hira).join('')
      if (sf === '何' && /^(です|でし|だ|の|と|で|て)/.test(ts[i + 1]?.surface_form ?? '')) read = 'なん'
      const text = /[ぁ-ゖァ-ヶ一-龯]/.test(sf)
      const base = n === 1 && t.basic_form !== '*' ? t.basic_form : sf
      out.push({ sf, base, ruby: local[sf] && !local[sf].includes('[') ? `${sf}[${local[sf]}]` : rubyOf(sf, sf, read, prevNum), zh: text ? look(sf) : undefined, notes: [], word: text && t.pos_detail_1 !== '数', tail: tail(g[n - 1]) })
      i += n
      continue
    }
    if ((t.pos === '動詞' || t.pos === '形容詞') && t.basic_form !== '*') {
      const g = [t]; let j = i + 1
      const notes: string[] = []
      for (; j < ts.length; j++) {
        const x = ts[j]
        const link = x.pos === '助動詞' || (x.pos === '助詞' && /^(て|で|ば|ながら|ても|でも|ちゃ|じゃ)$/.test(x.surface_form) && x.pos_detail_1 === '接続助詞') || (/動詞|形容詞/.test(x.pos) && /非自立|接尾/.test(x.pos_detail_1))
        if (!link || (x.basic_form === 'だ' && x.surface_form !== 'だ') || x.basic_form === 'です') break
        g.push(x)
        const note = /^(たら|だら)$/.test(x.surface_form) ? END['たら'] : END[x.basic_form] ?? END[x.surface_form]
        if (note && !notes.includes(note)) notes.push(note)
      }
      const sf = g.map(x => x.surface_form).join(''), base = t.basic_form
      const head = local[t.surface_form] && !local[t.surface_form].includes('[') ? `${t.surface_form}[${local[t.surface_form]}]` : local[base] && !local[base].includes('[') ? align(t.surface_form, local[base]) : rubyOf(t.surface_form, base, hira(t), prevNum)
      out.push({ sf, base, ruby: head + g.slice(1).map(x => align(x.surface_form, hira(x))).join(''), zh: look(base), notes, word: true })
      i = j
      continue
    }
    const sf = t.surface_form, grammar = t.pos === '助詞' || t.pos === '助動詞'
    const zh = t.pos === '助詞' ? PART[sf] : t.pos === '助動詞' ? END[t.basic_form] ?? END[sf] : t.pos === '記号' ? undefined : look(sf)
    out.push({ sf, base: t.basic_form === '*' ? sf : t.basic_form, ruby: grammar || t.pos === '記号' ? sf : rubyOf(sf, sf, hira(t), prevNum), zh, notes: [], word: !grammar && t.pos !== '記号' && /[ぁ-ゖァ-ヶ一-龯]/.test(sf), tail: tail(t) })
    i++
  }
  // 訂正也可以直接寫整個詞的標法,例如「飛[と]び出[だ]そう」
  for (const p of out) if (local[p.sf]?.includes('[')) p.ruby = local[p.sf]
  const fixed = Object.keys(local)
  for (const p of out) if (p.ruby.includes('[') && fixed.some(k => p.sf.includes(k))) p.say = reading(p.ruby)
  for (const p of out) if (p.word) p.card = own.get(p.base)?.j ?? own.get(p.sf)?.j ?? baseRuby(p)
  return out
}
/** 複習卡用字典形:從這個詞的唸法推回字典形的唸法 */
function baseRuby(p: Piece): string {
  if (p.base === p.sf || !hasKanji(p.base)) return p.base === p.sf ? p.ruby : p.base
  const t = tokenizer!.tokenize(p.base)
  return align(p.base, t.map(hira).join(''))
}
export const isKnown = (p: Piece, cards: Record<string, unknown>) => !!p.card && ('w:' + p.card in cards)
