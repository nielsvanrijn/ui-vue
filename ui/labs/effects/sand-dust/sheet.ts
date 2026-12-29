const BAND = 6
/** Rows a grain can stick out below the band it is in */
const OVER = 3
const VALUES = 8
const BATCH = 2048

/** A colour under `light`, packed the way ImageData has it */
function lit(r: number, g: number, b: number, light: number) {
  const R = Math.imul(r, light) >> 8
  const G = Math.imul(g, light) >> 8
  const B = Math.imul(b, light) >> 8
  return (B > 255 ? 255 : B) << 16 | (G > 255 ? 255 : G) << 8 | (R > 255 ? 255 : R)
}

/** The canvas as plain pixels. Keeps track of where there is sand, so only that is wiped and sent to the canvas */
export function createSheet() {
  let image = new ImageData(1, 1)
  let px = new Int32Array(image.data.buffer)
  let stride = 1
  let w = 0
  let h = 0
  let scale = 1
  /** First and last column with sand per band of rows */
  let from = new Int32Array(0)
  let to = new Int32Array(0)
  /** Grains that wait to be drawn: x, y, their speed, colour, light, alpha, and 1 for a big one */
  const dots = new Float32Array(BATCH * VALUES)
  let n = 0
  let depths: { scale: number, fades: Float32Array, skins: Float32Array } | undefined
  let dark = true
  let coarse = false

  function open(width: number, height: number, density: number) {
    if (width > stride || height > image.height) {
      // It only grows, so an element that changes size does not ask for new memory in every frame
      image = new ImageData(Math.max(width, stride), Math.max(height, image.height))
      px = new Int32Array(image.data.buffer)
      stride = image.width
      from = new Int32Array((image.height >> BAND) + 2)
      to = new Int32Array(from.length)
    }
    else {
      for (let b = 0; b < from.length; b++) {
        if (to[b]! < from[b]!) continue
        const end = Math.min(image.height, ((b + 1) << BAND) + OVER)
        for (let y = b << BAND; y < end; y++) px.fill(0, y * stride + from[b]!, y * stride + to[b]! + 1)
      }
    }
    from.fill(1 << 30)
    to.fill(-1)
    w = width
    h = height
    scale = density
    n = 0
  }

  /** Notes sand in a rectangle of pixels, the last ones included */
  function mark(l: number, t: number, r: number, b: number) {
    for (let k = t >> BAND; k <= b >> BAND; k++) {
      if (l < from[k]!) from[k] = l
      if (r > to[k]!) to[k] = r
    }
  }

  function dot(x: number, y: number, vx: number, vy: number, colour: number, light: number, alpha: number, big: number) {
    const k = n * VALUES
    dots[k] = x
    dots[k + 1] = y
    dots[k + 2] = vx
    dots[k + 3] = vy
    dots[k + 4] = colour
    dots[k + 5] = light
    dots[k + 6] = alpha
    dots[k + 7] = big
    if (++n === BATCH) paint()
  }

  /** Lit grains: a bright corner towards the light, a dark one away from it, drawn out along their path when fast */
  function paint() {
    const up = dark ? 1.22 : 1.12
    const down = dark ? 0.62 : 0.8
    const fine = (scale > 1.4 ? 2 : 1) + (coarse ? 1 : 0)
    const trail = 0.011 * scale
    const wide = coarse ? 3 : 2
    const right = w - 1 - wide
    const bottom = h - 1 - wide
    for (let k = 0, end = n * VALUES; k < end; k += VALUES) {
      let dx = dots[k + 2]! * trail
      let dy = dots[k + 3]! * trail
      const reach = dx * dx + dy * dy
      let steps = 1
      let a = dots[k + 6]!
      if (reach >= 2.56) {
        steps = Math.min(6, Math.sqrt(reach) + 0.5 | 0)
        a *= 1.25 / (1 + 0.28 * steps)
        dx /= steps
        dy /= steps
      }
      a = (a > 1 ? 1 : a) * 255 | 0
      if (a < 6) continue
      // Whole numbers from here on: light in steps of 1/256
      const colour = dots[k + 4]! | 0
      const light = dots[k + 5]! * 256
      const r = colour >> 16
      const g = colour >> 8 & 255
      const b = colour & 255
      const full = a << 24
      const hi = full | lit(r, g, b, light * up | 0)
      const md = full | lit(r, g, b, light | 0)
      const lo = full | lit(r, g, b, light * down | 0)
      const side = fine + dots[k + 7]!
      let fx = dots[k]! * scale
      let fy = dots[k + 1]! * scale
      for (let s = 0; s < steps; s++, fx -= dx, fy -= dy) {
        const ix = fx | 0
        const iy = fy | 0
        if (ix < 0 || iy < 0 || ix >= right || iy >= bottom) continue
        const band = iy >> BAND
        if (ix < from[band]!) from[band] = ix
        if (ix + wide > to[band]!) to[band] = ix + wide
        let at = iy * stride + ix
        if (side === 2) {
          if ((px[at]! >>> 24) <= a) px[at] = hi
          if ((px[at + 1]! >>> 24) <= a) px[at + 1] = md
          at += stride
          if ((px[at]! >>> 24) <= a) px[at] = md
          if ((px[at + 1]! >>> 24) <= a) px[at + 1] = lo
          continue
        }
        for (let v = 0; v < side; v++, at += stride) {
          for (let u = 0; u < side; u++) {
            if ((px[at + u]! >>> 24) <= a) px[at + u] = side === 1 ? md : u + v === 0 ? hi : u + v >= side ? lo : md
          }
        }
      }
    }
    n = 0
  }

  return {
    /** Grains a pixel wider, for when there are fewer of them */
    set coarse(on: boolean) {
      coarse = on
    },
    get px() {
      return px
    },
    get stride() {
      return stride
    },
    set dark(on: boolean) {
      if (on !== dark && n) paint()
      dark = on
    },
    open,
    mark,
    dot,
    /** How light sand is at each pixel below the surface of a pile, and the bright skin on top */
    depths(density: number) {
      if (depths?.scale !== density) {
        const at = (f: (deep: number) => number) => Float32Array.from({ length: 512 }, (_, i) => f(i / density))
        depths = { scale: density, fades: at(d => 0.72 + 0.28 * Math.exp(-d * 0.05)), skins: at(d => 0.24 * Math.exp(-d * 0.5)) }
      }
      return depths
    },
    /** Draws what waits and puts the sand on the canvas, over whatever is there */
    print(ctx: CanvasRenderingContext2D) {
      paint()
      for (let b = 0; b < from.length; b++) {
        if (to[b]! < from[b]!) continue
        // Bands go together as long as that adds little empty space: every call has a price of its own
        const first = b
        let l = from[b]!
        let r = to[b]!
        let full = r - l + 1
        while (b + 1 < from.length && to[b + 1]! >= from[b + 1]!) {
          const nl = Math.min(l, from[b + 1]!)
          const nr = Math.max(r, to[b + 1]!)
          const sum = full + to[b + 1]! - from[b + 1]! + 1
          if ((nr - nl + 1) * (b + 2 - first) > sum * 1.4) break
          b++
          l = nl
          r = nr
          full = sum
        }
        ctx.putImageData(image, 0, 0, l, first << BAND, r - l + 1, ((b + 1 - first) << BAND) + OVER)
      }
    },
  }
}

export type Sheet = ReturnType<typeof createSheet>
