// Written by scripts/previews.mjs: "<collection>/<slug>" → content hash, for items with both images
import manifest from '../assets/previews.json'

const hashes: Record<string, string> = manifest

export interface Preview {
  dark: string
  light: string
}

/** The demo's still images in public/previews, or undefined when the item has none yet */
export function previewOf(entry: CatalogEntry, baseURL: string): Preview | undefined {
  const hash = hashes[`${entry.collection}/${entry.slug}`]
  if (!hash) return
  const file = (theme: string) => `${baseURL}previews/${entry.collection}/${entry.slug}-${theme}.webp?v=${hash}`
  return { dark: file('dark'), light: file('light') }
}
