import type { InjectionKey, Ref } from 'vue'

export type AvatarSize = 20 | 24 | 32 | 40

export const SIZES: number[] = [20, 24, 32, 40]
export const STATUS_LABEL: Record<string, string> = { online: 'online', away: 'away', busy: 'busy' }

/** An AvatarGroup sets the size of every Avatar in it */
export const avatarGroupKey: InjectionKey<Ref<AvatarSize>> = Symbol('avatar-group')

export const sizeOf = (size: number | undefined): AvatarSize => (SIZES.includes(size as number) ? size as AvatarSize : 32)

/** One of eight soft colors, always the same for the same name or id */
export function hueOf(key: string) {
  let h = 7
  for (const c of key) h = (h * 31 + c.codePointAt(0)!) >>> 0
  return String(h % 8)
}

type Segmenter = { segment: (text: string) => Iterable<{ segment: string }> }
let segmenter: Segmenter | null | undefined
/** Whole characters – "é", "👩🏽‍💻" and flags stay one – with Intl.Segmenter where it exists */
function graphemes(text: string): string[] {
  if (segmenter === undefined) {
    const S = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: string }) => Segmenter }).Segmenter
    segmenter = S ? new S(undefined, { granularity: 'grapheme' }) : null
  }
  return segmenter ? Array.from(segmenter.segment(text), s => s.segment) : Array.from(text)
}
const LETTER = /[\p{L}\p{N}]/u
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u
/** "III", "Jr." and the like close a name but don't make an initial */
const SUFFIX = /^(jr|sr|ii|iii|iv|vi|phd|md|esq)\.?$/i

/** "Mara Lindqvist" → ML, "Cher" → C, "🦊 Fox Team" → 🦊, "(Ana) Ruiz" → AR, "Christopher Montgomery III" → CM */
export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return ''
  const lead = graphemes(words[0]!)[0]
  if (lead && EMOJI.test(lead) && !LETTER.test(lead)) return lead
  const firsts = words
    .filter((w, i, all) => !(i > 0 && i === all.length - 1 && SUFFIX.test(w)))
    .map(w => graphemes(w).find(g => LETTER.test(g)))
    .filter((g): g is string => !!g)
  if (!firsts.length) return lead ?? ''
  const pair = firsts.length > 1 ? firsts[0]! + firsts[firsts.length - 1]! : firsts[0]!
  return pair.toLocaleUpperCase()
}

/** Twinkle order of the agent's mark – a diagonal wave from the top left */
export const WAVE = [0, 120, 240, 120, 240, 360, 240, 360, 480]

/** An agent's own 3×3 pattern, mirrored left to right, from its id – never fewer than five squares */
export function pattern(id: string) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  for (let k = 0; k < 64; k++) {
    const bits = (h >> (k % 26)) & 63
    const cells = [0, 1, 2].flatMap((r) => {
      const a = (bits >> (r * 2)) & 1
      const b = (bits >> (r * 2 + 1)) & 1
      return [a, b, a]
    })
    if (cells.filter(Boolean).length >= 5) return cells
    h = (h * 1103515245 + 12345) >>> 0
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1]
}
