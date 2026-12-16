export interface Rect { x: number, y: number, w: number, h: number }

/**
 * Ordered treemap: cuts the list where the running total first reaches half,
 * across the longer side, and recurses – tiles keep their order.
 */
export function treemap<T extends { value: number }>(items: T[], rect: Rect): (T & { rect: Rect })[] {
  const out: (T & { rect: Rect })[] = []
  const place = (part: T[], r: Rect) => {
    if (!part.length) return
    if (part.length === 1) return void out.push({ ...part[0]!, rect: r })
    const total = part.reduce((n, i) => n + Math.max(0, i.value), 0)
    let acc = 0
    let k = part.length - 1
    for (let i = 1; i < part.length; i++) {
      acc += Math.max(0, part[i - 1]!.value)
      if (acc >= total / 2) {
        k = i
        break
      }
    }
    const share = total > 0 ? part.slice(0, k).reduce((n, i) => n + Math.max(0, i.value), 0) / total : 0.5
    if (r.w >= r.h) {
      place(part.slice(0, k), { x: r.x, y: r.y, w: r.w * share, h: r.h })
      place(part.slice(k), { x: r.x + r.w * share, y: r.y, w: r.w * (1 - share), h: r.h })
    }
    else {
      place(part.slice(0, k), { x: r.x, y: r.y, w: r.w, h: r.h * share })
      place(part.slice(k), { x: r.x, y: r.y + r.h * share, w: r.w, h: r.h * (1 - share) })
    }
  }
  place(items, rect)
  return out
}

export function kTokens(n: number) {
  if (n < 1000) return String(Math.max(0, Math.round(n)))
  const k = n / 1000
  return `${k >= 100 ? Math.round(k) : Math.round(k * 10) / 10}k`
}

/** Critically damped spring step, so a moving target never jerks */
export function springStep(x: number, v: number, target: number, dt: number, w = 5.6) {
  const a = w * w * (target - x) - 2 * w * v
  const nv = v + a * dt
  return [x + nv * dt, nv] as const
}

export const easeOutCubic = (p: number) => 1 - (1 - Math.min(1, Math.max(0, p))) ** 3
