/** Most a photo can be enlarged past the size that just covers the circle */
export const MAX_ZOOM = 4

/** Place of the photo: the offset of its centre in circle widths, and its zoom */
export interface View { x: number, y: number, zoom: number }
/** The photo at zoom 1 in circle widths: the short side is 1 */
export interface Cover { w: number, h: number }

export const coverOf = (width: number, height: number): Cover => ({ w: Math.max(1, width / height), h: Math.max(1, height / width) })

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const clampZoom = (zoom: number) => clamp(zoom, 1, MAX_ZOOM)

/** Room to move on either side before an edge of the photo shows */
const roomOf = (side: number, zoom: number) => Math.max(0, (side * zoom - 1) / 2)

/** Keeps the circle filled */
export function hold(view: View, cover: Cover): View {
  const rx = roomOf(cover.w, view.zoom)
  const ry = roomOf(cover.h, view.zoom)
  return { x: clamp(view.x, -rx, rx), y: clamp(view.y, -ry, ry), zoom: view.zoom }
}

/** As `hold`, but lets the photo follow past an edge, ever less and never more than a quarter of the circle */
export function stretch(view: View, cover: Cover): View {
  const inside = hold(view, cover)
  const give = (over: number) => (over * 0.25) / (Math.abs(over) + 0.25)
  return { ...inside, x: inside.x + give(view.x - inside.x), y: inside.y + give(view.y - inside.y) }
}

/** Zooms around a point, given in circle widths from the centre, that keeps its place */
export function zoomAt(view: View, zoom: number, x = 0, y = 0): View {
  const next = clampZoom(zoom)
  const by = next / view.zoom
  return { x: x + (view.x - x) * by, y: y + (view.y - y) * by, zoom: next }
}

/** Draws the square around the circle at `size` px. PNG keeps its transparency, the rest becomes JPEG */
export function cropImage(image: HTMLImageElement, view: View, size: number, type: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const png = type === 'image/png'
  if (ctx) {
    const cover = coverOf(image.naturalWidth, image.naturalHeight)
    const side = Math.min(image.naturalWidth, image.naturalHeight) / view.zoom
    if (!png) {
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, size, size)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(
      image,
      ((cover.w * view.zoom) / 2 - view.x - 0.5) * side,
      ((cover.h * view.zoom) / 2 - view.y - 0.5) * side,
      side, side, 0, 0, size, size,
    )
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The photo could not be cropped.')), png ? 'image/png' : 'image/jpeg', 0.92)
  })
}

const NAMES: Record<string, string> = { 'image/png': 'PNG', 'image/jpeg': 'JPG', 'image/webp': 'WebP', 'image/gif': 'GIF', 'image/avif': 'AVIF', 'image/heic': 'HEIC', 'image/svg+xml': 'SVG' }
export const typeName = (type: string) => NAMES[type] ?? (type.split('/').pop() || 'image').toUpperCase()

/** "PNG, JPG or WebP" */
export function listTypes(types: string[]) {
  const names = types.map(typeName)
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0] ?? 'image'
}

/** "12.4 MB", "5 MB", "800 KB" */
export function formatSize(bytes: number) {
  const mb = bytes / 1048576
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${Number(mb.toFixed(1))} MB`
}

export function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return [words[0], words.length > 1 ? words.at(-1) : undefined].map(w => [...w ?? ''][0] ?? '').join('').toUpperCase()
}
