export type DiffSegment =
  | { type: 'equal', text: string }
  | { type: 'change', remove: string, insert: string }

/** Words, single punctuation marks and runs of whitespace; numbers split at the dot ("$4.2M" is $ 4 . 2M) */
function tokens(text: string) {
  return text.match(/\s+|[\p{L}\p{N}'’_-]+|[^\s\p{L}\p{N}]/gu) ?? []
}

/** The whitespace a change's sides have in common at one edge */
function shared(s: { remove: string, insert: string }, edge: RegExp) {
  const r = s.remove.match(edge)![0]
  const n = s.insert.match(edge)![0]
  if (!s.remove) return n
  if (!s.insert) return r
  return r.length < n.length ? r : n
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
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      dp[i]![j] = a[i - 1] === b[j - 1] ? dp[i - 1]![j - 1]! + 1 : Math.max(dp[i - 1]![j]!, dp[i]![j - 1]!)
    }
  }
  // Walked back from the end; a tie takes the insertion, as the original does ("2.1" → "1.8" keeps the 1)
  const ops: [-1 | 0 | 1, string][] = []
  let i = a.length
  let j = b.length
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) {
      ops.push([0, a[--i]!])
      j--
    }
    else if (j > 0 && (i === 0 || dp[i]![j - 1]! >= dp[i - 1]![j]!)) ops.push([1, b[--j]!])
    else ops.push([-1, a[--i]!])
  }
  ops.reverse()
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
  for (const [op, t] of ops) {
    if (op === 0) pushEqual(t)
    else if (op === 1) pushChange('', t)
    else pushChange(t, '')
  }
  for (let k = 0; k < out.length; k++) {
    const s = out[k]!
    if (s.type !== 'change') continue
    // Spaces both sides share at an edge belong to the text around it
    const lead = shared(s, /^\s*/)
    const trail = shared(s, /\s*$/)
    if (s.remove) s.remove = s.remove.slice(lead.length, s.remove.length - trail.length)
    if (s.insert) s.insert = s.insert.slice(lead.length, s.insert.length - trail.length)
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
