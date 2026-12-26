import { defineAsyncComponent, type Component } from 'vue'
import type { CollectionMeta, ComponentMeta } from '../../ui/types'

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
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))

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
  return loaded.sort((a, b) => Number(a.name === 'demo.vue') - Number(b.name === 'demo.vue') || a.name.localeCompare(b.name, 'en'))
}


export const REPO_URL = 'https://github.com/nielsvanrijn/ui-vue'

export interface Collection extends CollectionMeta {
  /** Folder name under ui/, also the route */
  id: string
  /** Link to the licence file on GitHub, when there is one */
  licenseUrl?: string
}

const collectionMetas = import.meta.glob<CollectionMeta>('../../ui/*/collection.ts', { eager: true, import: 'default' })

export const collections: Collection[] = Object.entries(collectionMetas)
  .map(([file, meta]): Collection => {
    const id = file.split('/')[3]!
    const licenseUrl = meta.license?.file ? `${REPO_URL}/blob/main/ui/${id}/${meta.license.file}` : undefined
    return { ...meta, id, licenseUrl }
  })
  // Folders with components but no collection.ts still show up
  .concat([...new Set(catalog.map(e => e.collection))]
    .filter(id => !collectionMetas[`../../ui/${id}/collection.ts`])
    .map((id): Collection => ({ id, name: id, description: '' })))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))

export function findCollection(id: string) {
  return collections.find(c => c.id === id)
}

export interface CategoryGroup {
  name: string
  entries: CatalogEntry[]
}

export interface CategoryTree {
  name: string
  /** Items without a group */
  entries: CatalogEntry[]
  groups: CategoryGroup[]
  count: number
}

/** Categories (in the collection's order) with their groups and items, all sorted the same on server and client */
export function treeOf(collection: string): CategoryTree[] {
  const order = findCollection(collection)?.categoryOrder ?? []
  const rank = (name: string) => (order.includes(name) ? order.indexOf(name) : order.length)
  const byCategory = new Map<string, CatalogEntry[]>()
  for (const entry of catalog) {
    if (entry.collection === collection) byCategory.set(entry.category, [...(byCategory.get(entry.category) ?? []), entry])
  }
  return [...byCategory.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, 'en'))
    .map(([name, entries]) => {
      const groups = new Map<string, CatalogEntry[]>()
      for (const e of entries) if (e.group) groups.set(e.group, [...(groups.get(e.group) ?? []), e])
      return {
        name,
        entries: entries.filter(e => !e.group),
        groups: [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([g, list]) => ({ name: g, entries: list })),
        count: entries.length,
      }
    })
}

/** The collection's items in sidebar order, for previous and next links */
export function orderOf(collection: string): CatalogEntry[] {
  return treeOf(collection).flatMap(cat => [...cat.groups.flatMap(g => g.entries), ...cat.entries])
}

export const categoryAnchor = (name: string) => name.toLowerCase().replace(/\W+/g, '-')
