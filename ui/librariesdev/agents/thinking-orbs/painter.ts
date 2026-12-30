import type { OrbFrame, OrbTint } from './engine/core'

const inks = new Map<number, string>()

/** The engine's ink colour without its alpha, as a number and a kept string */
function ink(w: number, dark: boolean, tint?: OrbTint) {
  const ramp = (c: number) => Math.round(dark ? c * (1 - w) : c + (255 - c) * w)
  const key = tint ? ramp(tint.r) << 16 | ramp(tint.g) << 8 | ramp(tint.b) : Math.round((dark ? 1 - w : w) * 255) * 0x10101
  let css = inks.get(key)
  if (!css) inks.set(key, css = `#${key.toString(16).padStart(6, '0')}`)
  return css
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/**
 * Paints like the engine's `paintFrame`, but with the alpha as `globalAlpha`: a colour string per dot
 * costs more than the dot itself.
 */
export function paintDots(ctx: CanvasRenderingContext2D, { dots, lines }: OrbFrame, dark: boolean, tint?: OrbTint) {
  let last: string | undefined
  for (const l of lines) {
    const css = ink(clamp(l.white), dark, tint)
    if (css !== last) ctx.strokeStyle = last = css
    ctx.globalAlpha = clamp(l.a ?? 1)
    ctx.lineWidth = l.w
    ctx.beginPath()
    ctx.moveTo(l.x1, l.y1)
    ctx.lineTo(l.x2, l.y2)
    ctx.stroke()
  }
  let alpha = ctx.globalAlpha = 1
  last = undefined
  for (const d of dots) {
    const css = ink(clamp(d.white), dark, tint)
    if (css !== last) ctx.fillStyle = last = css
    const a = clamp(d.a ?? 1)
    if (a !== alpha) ctx.globalAlpha = alpha = a
    ctx.beginPath()
    ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}
