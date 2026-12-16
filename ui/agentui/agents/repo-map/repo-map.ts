export interface RepoEdit {
  /** Id from `agents` */
  agent: string
  added?: number
  removed?: number
}

export interface RepoFile {
  path: string
  lines: number
  /** Oldest first – the last one's agent tints the file */
  edits?: RepoEdit[]
}

export interface RepoAgent {
  id: string
  name: string
  /** Any CSS color; one from the palette when left out */
  color?: string
  /** Path of the file it is at */
  file?: string
  action?: 'edit' | 'read'
  /** What it works on */
  task?: string
}

export interface Rect { x: number, y: number, w: number, h: number }

export const PALETTE = ['rgb(166 81 240 / 0.85)', 'rgb(20 179 240 / 0.85)', 'rgb(95 200 138 / 0.9)', 'rgb(236 72 153 / 0.85)', 'rgb(245 180 0 / 0.9)', 'rgb(99 102 241 / 0.85)']
export const SOLO = 'rgb(26 124 245 / 0.85)'

/** The folder a path is grouped under, `depth` levels deep; "/" for files at the root */
export function folderOf(path: string, depth: number) {
  const parts = path.split('/').slice(0, -1)
  return parts.length ? parts.slice(0, Math.max(1, depth)).join('/') : '/'
}

/**
 * Ordered binary treemap: splits the list along the longer side, so items keep their order
 * and neighbours stay neighbours when sizes change. `cut` picks where: at the item whose
 * running total is closest to half, or at the first one that reaches half.
 */
export function treemap(values: number[], rect: Rect, cut: 'closest' | 'reach' = 'closest'): Rect[] {
  const vals = values.map(v => Math.max(0, v))
  const out: Rect[] = vals.map(() => ({ ...rect, w: 0, h: 0 }))
  const split = (from: number, to: number, r: Rect) => {
    if (to - from === 1) return void (out[from] = r)
    const total = vals.slice(from, to).reduce((a, b) => a + b, 0)
    let at = from + 1
    let acc = vals[from]!
    for (let i = from + 1, sum = acc; i < to - 1 && (cut === 'reach' ? acc < total / 2 : true); i++) {
      sum += vals[i]!
      if (cut === 'reach' || Math.abs(total / 2 - sum) < Math.abs(total / 2 - acc)) {
        at = i + 1
        acc = sum
      }
    }
    const share = total ? acc / total : 0.5
    if (r.w > r.h) {
      split(from, at, { ...r, w: r.w * share })
      split(at, to, { ...r, x: r.x + r.w * share, w: r.w * (1 - share) })
    }
    else {
      split(from, at, { ...r, h: r.h * share })
      split(at, to, { ...r, y: r.y + r.h * share, h: r.h * (1 - share) })
    }
  }
  if (vals.length) split(0, vals.length, rect)
  return out
}

/** Shrinks a cell by half a gap on every side */
export function inset(r: Rect, d: number): Rect {
  return { x: r.x + d, y: r.y + d, w: Math.max(0, r.w - 2 * d), h: Math.max(0, r.h - 2 * d) }
}
