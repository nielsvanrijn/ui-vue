/** Pictures for the demo, drawn here */

function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

/** A glazed test tile: pooled colour, runs down the side and iron specks */
export function glazeTile(colors: string[], specks: string, seed: number): string {
  const size = 320
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  if (!c) return ''
  const next = random(seed)
  const base = c.createLinearGradient(0, 0, size * 0.3, size)
  colors.forEach((color, i) => base.addColorStop(i / (colors.length - 1), color))
  c.fillStyle = base
  c.fillRect(0, 0, size, size)
  for (let i = 0; i < 90; i++) {
    const x = next() * size
    const y = next() * size
    const r = 14 + next() * 46
    const pool = c.createRadialGradient(x, y, 0, x, y, r)
    pool.addColorStop(0, colors[Math.floor(next() * colors.length)]!)
    pool.addColorStop(1, 'transparent')
    c.globalAlpha = 0.35
    c.fillStyle = pool
    c.save()
    c.translate(0, y)
    c.scale(1, 1.8)
    c.translate(0, -y)
    c.fillRect(x - r, y - r, r * 2, r * 2)
    c.restore()
  }
  c.fillStyle = specks
  for (let i = 0; i < 160; i++) {
    c.globalAlpha = 0.25 + next() * 0.5
    c.beginPath()
    c.arc(next() * size, next() * size, 0.6 + next() * 1.9, 0, 7)
    c.fill()
  }
  return canvas.toDataURL('image/jpeg', 0.9)
}

/** A simple portrait: hair, face and shirt on a colour */
export function portrait(back: string, skin: string, hair: string, shirt: string, long: boolean): string {
  const locks = long ? `<path d="M22 44c0-34 52-34 52 0v26H22z" fill="${hair}"/>` : ''
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="${back}"/>${locks}<path d="M12 100c0-22 16-30 36-30s36 8 36 30z" fill="${shirt}"/><path d="M40 58h16v14a8 8 0 0 1-16 0z" fill="${skin}"/><ellipse cx="48" cy="45" rx="17" ry="20" fill="${skin}"/><path d="M29 44c-2-28 40-28 38 0-4-10-12-13-19-13s-15 3-19 13z" fill="${hair}"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
