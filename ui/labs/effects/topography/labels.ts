import { clamp, smooth, type Land, type Spot } from './land'
import type { Frame } from './stage'

/** Every fifth line is an index line; a level is worth this many metres */
export const INDEX = 5
/** Level of the first index line; off the middle, so more than one of them shows */
export const FIRST = 2
const STEP = 20
const BASE = 1460
const FONT = 10

export const metres = (level: number) => (BASE + level * STEP).toLocaleString('en-US')

interface Label { level: number, x: number, y: number, angle: number, seen: number, going: boolean, text: string, wide: number }

const spot: Spot = { h: 0, gx: 0, gy: 0 }

/** Elevation figures that sit in a gap of an index line and ride along with it, and the height of a new peak */
export function createLabels() {
  const labels: Label[] = []
  let wait = 0
  let family = ''

  /** Slides a point straight up or down the slope onto its line; false where the line is gone or unfit */
  function settle(o: Label, land: Land, levels: number, steps: number) {
    for (let n = 0; n < steps; n++) {
      land.sample(o.x, o.y, spot)
      const g = Math.hypot(spot.gx, spot.gy) * levels
      if (g < 0.006) return false
      const by = clamp((o.level - (spot.h - 0.5) * levels) / g, -9, 9)
      o.x += spot.gx * levels / g * by
      o.y += spot.gy * levels / g * by
    }
    land.sample(o.x, o.y, spot)
    const g = Math.hypot(spot.gx, spot.gy) * levels
    // Too steep and the figure would cover its neighbours
    return Math.abs((spot.h - 0.5) * levels - o.level) < g * 1.5 && g > 0.008 && g < 0.1
  }

  function angleAt(o: Label) {
    let angle = Math.atan2(spot.gy, spot.gx) + Math.PI / 2
    // Always readable from below
    if (Math.cos(angle) < 0) angle += Math.PI
    return angle
  }

  /** Straight enough for a figure: the line hardly leaves its tangent over the width of the text */
  function straight(o: Label, land: Land, levels: number, slack: number) {
    const reach = o.wide / 2 + 3
    for (const side of [-1, 1]) {
      land.sample(o.x + Math.cos(o.angle) * reach * side, o.y + Math.sin(o.angle) * reach * side, spot)
      const g = Math.hypot(spot.gx, spot.gy) * levels
      if (Math.abs((spot.h - 0.5) * levels - o.level) > g * slack) return false
    }
    return true
  }

  const free = (o: Label, f: Frame, room: number) => {
    const { land } = f
    const edge = o.wide / 2 + 8
    return o.x > edge && o.x < land.w - edge && o.y > 14 && o.y < land.h - 14
      && land.calmAt(o.x, o.y) < 0.3
      && labels.every(other => other === o || Math.hypot(other.x - o.x, (other.y - o.y) * 1.4) > (other.level === o.level ? room * 1.5 : room))
      && land.peaks.every(p => p.up < 0.05 || Math.abs(o.x - p.x) > p.hw * 1.9 + 26 || Math.abs(o.y - p.y) > p.hh * 1.9 + 16)
  }

  function add(f: Frame) {
    const { ctx, land, levels } = f
    const o: Label = { level: 0, x: land.random() * land.w, y: land.random() * land.h, angle: 0, seen: 0, going: false, text: '', wide: 26 }
    land.sample(o.x, o.y, spot)
    o.level = Math.round(((spot.h - 0.5) * levels - FIRST) / INDEX) * INDEX + FIRST
    if (!settle(o, land, levels, 6)) return
    o.angle = angleAt(o)
    if (Math.abs(o.angle) > 1.45 && Math.abs(o.angle) < 1.7) return
    o.text = metres(o.level)
    ctx.font = `500 ${FONT}px ${family}`
    o.wide = ctx.measureText(o.text).width
    if (free(o, f, 130) && straight(o, land, levels, 1.4)) labels.push(o)
  }

  return {
    advance(f: Frame) {
      const { land, levels, dt, reduced } = f
      family ||= getComputedStyle(f.ctx.canvas).fontFamily
      let moving = false
      for (let n = labels.length - 1; n >= 0; n--) {
        const o = labels[n]!
        const fits = settle(o, land, levels, 2)
        if (fits) {
          let turn = angleAt(o) - o.angle
          turn -= Math.round(turn / Math.PI) * Math.PI
          o.angle += turn
          // Past upright it would read upside down; it makes way for a new one
          if (Math.abs(o.angle) > 1.75) o.going = true
        }
        if (!fits || !straight(o, land, levels, 2.6) || !free(o, f, 84)) o.going = true
        o.seen = reduced ? (o.going ? 0 : 1) : clamp(o.seen + (o.going ? -dt * 5 : dt * 2.2))
        if (o.seen < 1) moving = true
        if (!fits || (o.going && !o.seen)) labels.splice(n, 1)
      }
      const most = clamp(Math.round(land.w * land.h / 42_000), 2, 14)
      wait -= dt
      if (labels.length < most && (reduced || wait <= 0)) {
        // A few guesses per frame are enough, and cost next to nothing
        for (let n = 0; n < (reduced ? 400 : 6) && labels.length < most; n++) add(f)
        if (reduced) for (const o of labels) o.seen = 1
        wait = labels.length < most / 2 ? 0 : 0.1
      }
      return moving ? 'slow' as const : undefined
    },

    draw({ ctx, land, levels, ink, dpr }: Frame) {
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.font = `500 ${FONT}px ${family}`
      for (const o of labels) {
        const seen = smooth(0, 1, o.seen)
        ctx.save()
        ctx.translate(o.x, o.y)
        ctx.rotate(o.angle)
        // The line opens from the middle, then the figure appears in the gap
        const half = (o.wide / 2 + 4) * smooth(0, 0.6, o.seen)
        ctx.globalCompositeOperation = 'destination-out'
        ctx.beginPath()
        ctx.roundRect(-half, -FONT * 0.55, half * 2, FONT * 1.1, 3)
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = (ink.dark ? 0.9 : 0.85) * smooth(0.45, 1, seen)
        ctx.fillText(o.text, 0, FONT * 0.36)
        ctx.restore()
      }
      for (const p of land.peaks) {
        land.sample(p.x, p.y, spot)
        const text = `${metres(Math.round((spot.h - 0.5) * levels * 10) / 10)} m`
        const seen = smooth(0.25, 0.8, p.up)
        if (!seen) continue
        ctx.font = `600 ${FONT + 1}px ${family}`
        const wide = ctx.measureText(text).width
        // Just under the target, on whole device pixels so the counting figures stay sharp
        const x = Math.round(p.x * dpr) / dpr
        const y = Math.round((p.y + p.under + 17) * dpr) / dpr
        ctx.save()
        ctx.globalAlpha = seen
        ctx.globalCompositeOperation = 'destination-out'
        ctx.beginPath()
        ctx.roundRect(x - wide / 2 - 12, y - 11, wide + 20, 16, 8)
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
        ctx.beginPath()
        ctx.moveTo(x - wide / 2 - 4.5, y - 8)
        ctx.lineTo(x - wide / 2 - 0.5, y - 1)
        ctx.lineTo(x - wide / 2 - 8.5, y - 1)
        ctx.fill()
        ctx.fillText(text, x + 5, y)
        ctx.restore()
      }
    },
  }
}
