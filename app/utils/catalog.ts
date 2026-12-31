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
const sources = import.meta.glob<string>(['../../ui/*/*/*/**/*.{vue,ts}', '../../ui/*/*/*.{vue,ts}', '../../ui/*/*.ts', '../../ui/*.ts', '!../../ui/*/collection.ts', '!../../ui/types.ts'], { query: '?ui-source', import: 'default' })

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

const IMPORT = /(?:\bfrom|\bimport|\bimport\s*\()\s*['"](\.{1,2}\/[^'"?]+)/g

/** Resolves a relative import against a file to a key of `sources`, if it is one */
function resolveImport(from: string, spec: string) {
  const parts = from.split('/').slice(0, -1)
  for (const seg of spec.split('/')) {
    if (seg === '..') parts.pop()
    else if (seg !== '.') parts.push(seg)
  }
  const base = parts.join('/')
  return [base, `${base}.ts`, `${base}.vue`, `${base}/index.ts`].find(f => sources[f])
}

/** Path of `file` as seen from the entry's folder, e.g. `../space.ts` */
function relativeName(dir: string, file: string) {
  const a = dir.split('/')
  const b = file.split('/')
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  return [...Array(a.length - i).fill('..'), ...b.slice(i)].join('/')
}

// The entry's own files, then every file elsewhere in ui/ they import (followed through), so a copy is complete
export async function sourcesFor(entry: CatalogEntry): Promise<SourceFile[]> {
  const own = Object.keys(sources).filter(f => f.startsWith(`${entry.dir}/`) && !f.includes('/', entry.dir.length + 1) && !f.endsWith('/meta.ts'))
  const code = new Map<string, string>()
  let queue = own
  while (queue.length) {
    const loaded = await Promise.all(queue.map(async f => [f, await sources[f]!()] as const))
    const next = new Set<string>()
    for (const [f, text] of loaded) {
      code.set(f, text)
      if (f.endsWith('/demo.vue') && f !== `${entry.dir}/demo.vue`) continue
      for (const m of text.matchAll(IMPORT)) {
        const dep = resolveImport(f, m[1]!)
        if (dep && !code.has(dep) && !dep.endsWith('/meta.ts')) next.add(dep)
      }
    }
    queue = [...next].filter(f => !code.has(f))
  }
  const files = [...code].map(([f, text]) => ({ name: relativeName(entry.dir, f), code: text }))
  // Own components first, then the demo, then imported files from elsewhere
  const rank = (name: string) => (name.startsWith('../') ? 2 : name === 'demo.vue' ? 1 : 0)
  return files.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, 'en'))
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
