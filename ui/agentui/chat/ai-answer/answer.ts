export interface AnswerSource {
  title: string
  /** Short label on the citation chip, e.g. "Notion" */
  name: string
  href?: string
  /** Iconify name, e.g. "i-lucide-book-open" */
  icon?: string
  snippet?: string
}

/** A word (with the space after it) or a citation chip – one step while streaming */
export type AnswerUnit =
  | { i: number, type: 'word', text: string, bold: boolean }
  | { i: number, type: 'cite', refs: number[] }

export type AnswerBlock =
  | { type: 'p', units: AnswerUnit[] }
  | { type: 'ul', items: AnswerUnit[][] }

const TOKEN = /\*\*|\[\d+(?:\s*,\s*\d+)*\]|\s+|[^\s*[]+|\*|\[/g

/** Blank lines: paragraphs · "- ": list · **bold** · [1] or [1,3]: citations (1-based) */
export function parseAnswer(text: string, sourceCount: number) {
  let i = 0
  const line = (src: string) => {
    const units: AnswerUnit[] = []
    let bold = false
    for (const tok of src.match(TOKEN) ?? []) {
      if (tok === '**') {
        bold = !bold
        continue
      }
      if (/^\s+$/.test(tok)) {
        const last = units[units.length - 1]
        if (last?.type === 'word') last.text += ' '
        continue
      }
      if (tok.startsWith('[') && tok.length > 2) {
        const refs = tok.slice(1, -1).split(',').map(n => Number(n.trim()) - 1).filter(n => n >= 0 && n < sourceCount)
        if (refs.length) {
          units.push({ i: i++, type: 'cite', refs })
          continue
        }
      }
      const last = units[units.length - 1]
      // Punctuation right after a word stays in the same step
      if (last?.type === 'word' && last.bold === bold && !last.text.endsWith(' ')) last.text += tok
      else units.push({ i: i++, type: 'word', text: tok, bold })
    }
    return units
  }

  const blocks: AnswerBlock[] = []
  for (const chunk of text.split(/\n\s*\n/)) {
    const lines = chunk.split('\n').map(l => l.trim()).filter(Boolean)
    if (!lines.length) continue
    if (lines.every(l => l.startsWith('- '))) blocks.push({ type: 'ul', items: lines.map(l => line(l.slice(2))) })
    else blocks.push({ type: 'p', units: line(lines.join(' ')) })
  }
  return { blocks, total: i }
}

/** The answer without markup, plus a numbered source list */
export function plainAnswer(text: string, sources: AnswerSource[]) {
  const body = text
    .replace(/\*\*/g, '')
    .replace(/\s*\[(\d+(?:\s*,\s*\d+)*)\]/g, (_, refs: string) => ` [${refs.replace(/\s/g, '')}]`)
    .replace(/^- /gm, '• ')
    .trim()
  const list = sources.map((s, n) => `[${n + 1}] ${s.title}${s.href ? ` – ${s.href}` : ''}`).join('\n')
  return list ? `${body}\n\nSources\n${list}` : body
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  }
  catch {
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
