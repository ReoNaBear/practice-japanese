/** 內容寫法:「食[た]べる」= 漢字後面的方括號是唸法;句子裡的空格是斷句 */
export type Seg = { t: string; r?: string }
const RUBY = /([一-龯々ヶ]+)\[([^\]]+)\]/g

export function parseRuby(s: string): Seg[] {
  const out: Seg[] = []
  let i = 0
  for (const m of s.matchAll(RUBY)) {
    if (m.index > i) out.push({ t: s.slice(i, m.index) })
    out.push({ t: m[1], r: m[2] })
    i = m.index + m[0].length
  }
  if (i < s.length) out.push({ t: s.slice(i) })
  return out
}
export const surface = (s: string) => s.replace(RUBY, '$1').replace(/ /g, '')
export const reading = (s: string) => s.replace(RUBY, '$2')
export const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60))
export const toKata = (s: string) => s.replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60))
export const hasKanji = (s: string) => /[一-龯々]/.test(s)

const T: Record<string, string> = {}
const row = (ks: string, rs: string) => ks.split(' ').forEach((k, i) => (T[k] = rs.split(' ')[i]))
row('あ い う え お か き く け こ さ し す せ そ た ち つ て と', 'a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to')
row('な に ぬ ね の は ひ ふ へ ほ ま み む め も や ゆ よ ら り る れ ろ わ を ん', 'na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa o n')
row('が ぎ ぐ げ ご ざ じ ず ぜ ぞ だ ぢ づ で ど ば び ぶ べ ぼ ぱ ぴ ぷ ぺ ぽ', 'ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po')
row('ぁ ぃ ぅ ぇ ぉ ゃ ゅ ょ ゔ', 'a i u e o ya yu yo vu')
for (const [k, r] of Object.entries({ き: 'ky', ぎ: 'gy', に: 'ny', ひ: 'hy', び: 'by', ぴ: 'py', み: 'my', り: 'ry', し: 'sh', ち: 'ch', じ: 'j', ぢ: 'j' }))
  for (const [s, v] of [['ゃ', 'a'], ['ゅ', 'u'], ['ょ', 'o']]) T[k + s] = r + v
row('ふぁ ふぃ ふぇ ふぉ てぃ でぃ うぃ うぇ うぉ ちぇ しぇ じぇ とぅ どぅ ゔぁ ゔぃ ゔぇ ゔぉ', 'fa fi fe fo ti di wi we wo che she je tu du va vi ve vo')

function romaWord(k: string): string {
  let out = ''
  for (let i = 0; i < k.length; i++) {
    const c = k[i]
    if (c === 'っ') {
      const n = T[k.slice(i + 1, i + 3)] ?? T[k[i + 1]]
      out += n ? (n.startsWith('ch') ? 't' : n[0]) : ''
      continue
    }
    if (c === 'ー') { out += out.match(/[aiueo]$/)?.[0] ?? ''; continue }
    const two = T[k.slice(i, i + 2)]
    if (two) { out += two; i++ } else out += T[c] ?? c
  }
  return out
}
/** 羅馬拼音。以空格斷開的每一段,句尾的「は、へ」當助詞唸成 wa、e */
export function romaji(raw: string, sentence = false): string {
  return raw.replace(/([、。？！])(?=[^ ])/g, '$1 ').split(' ').map(ch => {
    const kn = toHira(reading(ch)).replace(/[。、？！「」]/g, '')
    const kanaTail = /[はへ][。、？！]?$/.test(ch)
    if (kanaTail && ((sentence && kn.length > 1) || /^(こんにちは|こんばんは)$/.test(kn))) return romaWord(kn.slice(0, -1)) + (sentence ? ' ' : '') + (kn.endsWith('は') ? 'wa' : 'e')
    if (sentence && kn.length > 1 && kn.endsWith('を')) return romaWord(kn.slice(0, -1)) + ' o'
    return romaWord(kn)
  }).join(' ').trim()
}

/** 逐個假名標羅馬拼音用:t 有值就是漢字,c 是它的唸法;k 是假名、r 是拼音 */
export type RomaSeg = { t?: string; c: { k: string; r: string }[] }
/** tail:最後的「は、へ」是助詞,唸 wa、e;next:後面接的字,「っ」要看下一個音 */
export function kanaRoma(s: string, tail = false, next = ''): RomaSeg[] {
  const segs = parseRuby(s), read = segs.map(g => toHira(g.r ?? g.t))
  const end = read.join('').search(/[はへ][^ぁ-ゖー]*$/)
  let at = 0, prev = ''
  return segs.map((g, n) => {
    const raw = g.r ?? g.t, h = read[n], full = h + read.slice(n + 1).join('') + toHira(reading(next)), c: RomaSeg['c'] = []
    for (let i = 0; i < h.length; i++, at++) {
      const x = h[i]
      if (!/[ぁ-ゖー]/.test(x)) { const l = c.at(-1); if (l && !l.r && !/[ぁ-ゖー]/.test(toHira(l.k))) l.k += raw[i]; else c.push({ k: raw[i], r: '' }); prev = ''; continue }
      const two = i + 1 < h.length ? T[h.slice(i, i + 2)] : undefined
      let r = T[x] ?? ''
      if (x === 'っ') { const m = T[full.slice(i + 1, i + 3)] ?? T[full[i + 1]] ?? ''; r = m.startsWith('ch') ? 't' : /^[^aiueo]/.test(m) ? m[0] : '' }
      else if (x === 'ー') r = prev.match(/[aiueo]$/)?.[0] ?? ''
      else if (two) { c.push({ k: raw.slice(i, i + 2), r: two }); prev = two; i++; at++; continue }
      else if (x === 'を') r = 'o'
      else if (tail && at === end) r = x === 'は' ? 'wa' : 'e'
      c.push({ k: raw[i], r }); prev = r
    }
    return g.r ? { t: g.t, c } : { c }
  })
}
export type Part = { s: string; tail?: boolean }
/** 用空格斷句的句子,切成一段一段,順便找出句尾助詞 */
export const partsOf = (s: string): Part[] => s.split(' ').map(w => ({ s: w, tail: /[はへ][、。？！]?$/.test(w) && reading(w).replace(/[、。？！]/g, '').length > 1 }))

/** 把漢字和讀音對齊,回傳「漢字[かな]」寫法;對不齊就整個標 */
export function align(sf: string, kn: string): string {
  if (!hasKanji(sf)) return sf
  const runs = sf.match(/[一-龯々ヶ]+|[^一-龯々ヶ]+/g)!
  const m = toHira(kn).match(new RegExp('^' + runs.map(r => (hasKanji(r) ? '(.+?)' : toHira(r).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$'))
  if (!m) return /^[一-龯々ヶ]+$/.test(sf) ? `${sf}[${kn}]` : sf
  let g = 1
  return runs.map(r => (hasKanji(r) ? `${r}[${m[g++]}]` : r)).join('')
}

const org = (k: string, o: string) => Object.fromEntries([...k].map((c, i) => [c, [...o][i]]))
/** 五十音的字源:對認識漢字的人最好記 */
export const ORIGIN: Record<string, string> = {
  ...org('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん', '安以宇衣於加幾久計己左之寸世曽太知川天止奈仁奴禰乃波比不部保末美武女毛也由與良利留禮呂和遠无'),
  ...org('アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン', '阿伊宇江於加幾久介己散之須世曽多千川天止奈仁奴禰乃八比不部保末三牟女毛也由與良利流禮呂和乎尓'),
}
