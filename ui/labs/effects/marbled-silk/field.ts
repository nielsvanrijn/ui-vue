/** Distance between grid points, in units of the pattern. The shader smooths between them */
const STEP = 0.5
const MOST = 256

export interface Field { data: Float32Array, cols: number, rows: number, left: number, bottom: number, step: number }

/** A direction per grid point that turns at its own pace, as x and y */
function lean(x: number, y: number, seed: number, time: number): [number, number] {
  let h = Math.imul(Math.imul(x, 1597334673) ^ Math.imul(y, 3812015801) ^ Math.imul(Math.round(seed * 64), 2798796415), 1597334673)
  h ^= h >>> 15
  h = Math.imul(h, 2246822519)
  h ^= h >>> 13
  const angle = ((h & 65535) / 65536) * Math.PI * 2 + time * ((h >>> 16) / 65536 - 0.5) * 1.1
  return [Math.cos(angle), Math.sin(angle)]
}

const smooth = (f: number) => f * f * f * (f * (f * 6 - 15) + 10)

/** Gradient noise over a region, about -1 to 1. Unlike a sum of waves it never comes back */
function createNoise(frequency: number, shift: number, region: { left: number, bottom: number, right: number, top: number }, seed: number, time: number) {
  const x0 = Math.floor(region.left * frequency + shift)
  const y0 = Math.floor(region.bottom * frequency + shift)
  const cols = Math.floor(region.right * frequency + shift) - x0 + 2
  const rows = Math.floor(region.top * frequency + shift) - y0 + 2
  const grid = new Float32Array(cols * rows * 2)
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) grid.set(lean(x + x0, y + y0, seed, time), (y * cols + x) * 2)
  }
  return (px: number, py: number) => {
    const x = px * frequency + shift - x0
    const y = py * frequency + shift - y0
    const i = Math.floor(x), j = Math.floor(y)
    const fx = x - i, fy = y - j
    const at = (j * cols + i) * 2
    const up = at + cols * 2
    const u = smooth(fx)
    const low = grid[at]! * fx + grid[at + 1]! * fy
    const lowRight = grid[at + 2]! * (fx - 1) + grid[at + 3]! * fy
    const high = grid[up]! * fx + grid[up + 1]! * (fy - 1)
    const highRight = grid[up + 2]! * (fx - 1) + grid[up + 3]! * (fy - 1)
    const a = low + (lowRight - low) * u
    return 1.5 * (a + (high + (highRight - high) * u - a) * smooth(fy))
  }
}

/** The flow's angle and the colour for every grid point within `reach` of a view of `width` by `height` */
export function createField(width: number, height: number, reach: number, seed: number, time: number): Field {
  const wide = width + reach * 2
  const tall = height + reach * 2
  const step = Math.max(STEP, Math.max(wide, tall) / (MOST - 5))
  const cols = Math.ceil(wide / step) + 5
  const rows = Math.ceil(tall / step) + 5
  const left = (-(cols - 1) / 2) * step
  const bottom = (-(rows - 1) / 2) * step
  const region = { left, bottom, right: -left, top: -bottom }
  const bends = createNoise(0.3, 0, region, seed, time)
  const drift = createNoise(0.13, 40, region, seed, time)
  const tint = createNoise(0.17, -20, region, seed, time)

  const data = new Float32Array(cols * rows * 2)
  for (let row = 0, at = 0; row < rows; row++) {
    const y = bottom + row * step
    for (let col = 0; col < cols; col++) {
      const x = left + col * step
      const turn = 1.9 * bends(x, y) + 1.1 * drift(x, y)
      // Less than a full circle in all, so the flow bends but cannot curl up into a spiral
      data[at++] = 0.6 + (2.6 * turn) / Math.sqrt(1 + turn * turn)
      // Uneven bands: wide fields next to narrow ones, and the colours run both ways
      data[at++] = 1.7 * tint(x, y)
    }
  }
  return { data, cols, rows, left, bottom, step }
}
