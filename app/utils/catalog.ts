import { defineAsyncComponent, type Component } from 'vue'
import type { ComponentMeta } from '../../ui/types'

export interface CatalogEntry extends ComponentMeta {
  collection: string
  slug: string
  dir: string
}

export interface SourceFile {
  name: string
  code: string
}

// Layout: ui/<collection>/<category>/<slug>/{meta.ts, demo.vue, ...sources}
const metas = import.meta.glob<ComponentMeta>('../../ui/*/*/*/meta.ts', { eager: true, import: 'default' })
const demos = import.meta.glob<Component>('../../ui/*/*/*/demo.vue', { import: 'default' })
const sources = import.meta.glob<string>('../../ui/*/*/*/*.{vue,ts}', { query: '?ui-source', import: 'default' })

export const catalog: CatalogEntry[] = Object.entries(metas)
  .filter(([, meta]) => !meta.hidden)
  .map(([file, meta]) => {
    const parts = file.split('/')
    return { ...meta, collection: parts[3]!, slug: parts[5]!, dir: parts.slice(0, -1).join('/') }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

export function findEntry(collection: string, slug: string) {
  return catalog.find(e => e.collection === collection && e.slug === slug)
}

export function demoFor(entry: CatalogEntry) {
  const load = demos[`${entry.dir}/demo.vue`]
  return load ? defineAsyncComponent(load) : undefined
}

export async function sourcesFor(entry: CatalogEntry): Promise<SourceFile[]> {
  const files = Object.keys(sources).filter(f => f.startsWith(`${entry.dir}/`) && !f.endsWith('/meta.ts'))
  const loaded = await Promise.all(files.map(async f => ({ name: f.split('/').pop()!, code: await sources[f]!() })))
  // Components first, the demo last
  return loaded.sort((a, b) => Number(a.name === 'demo.vue') - Number(b.name === 'demo.vue') || a.name.localeCompare(b.name))
}

export function categoriesOf(collection?: string) {
  const map = new Map<string, CatalogEntry[]>()
  for (const entry of catalog) {
    if (collection && entry.collection !== collection) continue
    const key = `${entry.collection}/${entry.category}`
    map.set(key, [...(map.get(key) ?? []), entry])
  }
  return [...map.entries()].map(([key, entries]) => ({ key, collection: entries[0]!.collection, category: entries[0]!.category, entries }))
}
