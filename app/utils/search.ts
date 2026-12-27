/** Lower case without accents, and hyphens as spaces, so "fan out" finds "Fan-out Grid" */
export const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036F]/g, '').toLowerCase().replace(/[-_/]+/g, ' ')

export const queryWords = (query: string) => normalize(query).split(/\s+/).filter(Boolean)

export interface SearchDoc {
  name: string
  /** Collection, category and group */
  place: string
  description: string
}

export function searchDoc(name: string, place: string, description: string): SearchDoc {
  return { name: normalize(name), place: normalize(place), description: normalize(description) }
}

/** 0 when a word is found nowhere; higher is better. Names count most, then the place, then the description. */
export function scoreDoc(doc: SearchDoc, words: string[]): number {
  let score = 0
  for (const w of words) {
    const inWord = (text: string, start: number, middle: number) => {
      const at = text.indexOf(w)
      if (at < 0) return 0
      return at === 0 || ` ${text}`.includes(` ${w}`) ? start : middle
    }
    const best = inWord(doc.name, 30, 16) || inWord(doc.place, 10, 6) || inWord(doc.description, 4, 2)
    if (!best) return 0
    score += best
  }
  const phrase = words.join(' ')
  if (doc.name === phrase) score += 100
  else if (doc.name.startsWith(phrase)) score += 40
  else if (doc.name.replaceAll(' ', '').startsWith(phrase.replaceAll(' ', ''))) score += 20
  return score
}
