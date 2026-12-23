export type DiffSegment =
  | { type: 'equal', text: string }
  | { type: 'change', remove: string, insert: string }

/** Words, numbers with their decimals and currency ("$4.3M", "1.8"), single punctuation marks and runs of whitespace */
function tokens(text: string) {
  return text.match(/\s+|[$€£¥]?\p{N}+(?:[.,]\p{N}+)*[\p{L}\p{N}'’_-]*|[\p{L}\p{N}'’_-]+|[^\s\p{L}\p{N}]/gu) ?? []
}

const isSpace = (t: string) => /^\s+$/.test(t)

/**
 * Diffs two texts word by word and groups adjacent removals and insertions into one change –
 * changes split only by a space become one. A change that only removes or only adds words takes
 * the space after it along, so the text closes up when it is decided.
 */
export function diffWords(original: string, suggested: string): DiffSegment[] {
  const a = tokens(original)
  const b = tokens(suggested)
  const dp = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!)
    }
  }
  const out: DiffSegment[] = []
  const pushEqual = (t: string) => {
    const last = out[out.length - 1]
    if (last?.type === 'equal') last.text += t
    else out.push({ type: 'equal', text: t })
  }
  const pushChange = (remove: string, insert: string) => {
    const last = out[out.length - 1]
    const prev = out[out.length - 2]
    // A lone space between two changes joins them
    if (last?.type === 'equal' && isSpace(last.text) && prev?.type === 'change') {
      out.pop()
      prev.remove += last.text + remove
      prev.insert += last.text + insert
      return
    }
    if (last?.type === 'change') {
      last.remove += remove
      last.insert += insert
    }
    else out.push({ type: 'change', remove, insert })
  }
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      pushEqual(b[j]!)
      i++
      j++
    }
    else if (j < b.length && (i >= a.length || dp[i]![j + 1]! >= dp[i + 1]![j]!)) pushChange('', b[j++]!)
    else pushChange(a[i++]!, '')
  }
  for (let k = 0; k < out.length; k++) {
    const s = out[k]!
    if (s.type !== 'change') continue
    // Spaces at a change's edges belong to the text around it
    const lead = (s.remove || s.insert).match(/^\s*/)![0]
    const trail = (s.remove || s.insert).match(/\s*$/)![0]
    s.remove = s.remove.trim()
    s.insert = s.insert.trim()
    if (lead) {
      const prev = out[k - 1]
      if (prev?.type === 'equal') prev.text += lead
      else { out.splice(k, 0, { type: 'equal', text: lead }); k++ }
    }
    const next = out[k + 1]
    if (trail) {
      if (next?.type === 'equal') next.text = trail + next.text
      else out.splice(k + 1, 0, { type: 'equal', text: trail })
    }
    // One-sided: take the following space in, so nothing doubles up once decided
    const after = out[k + 1]
    const prevText = out[k - 1]?.type === 'equal' ? (out[k - 1] as { text: string }).text : ''
    if ((!s.remove || !s.insert) && after?.type === 'equal' && /^\s/.test(after.text) && (!prevText || /\s$/.test(prevText))) {
      const ws = after.text.match(/^\s+/)![0]
      if (s.remove) s.remove += ws
      else s.insert += ws
      after.text = after.text.slice(ws.length)
    }
  }
  return out.filter(s => (s.type === 'change' ? s.remove || s.insert : s.text))
}
