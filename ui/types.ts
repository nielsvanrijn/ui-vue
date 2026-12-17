export interface ComponentMeta {
  name: string
  description: string
  /** Section in the docs nav, e.g. "Agents" */
  category: string
  /** Sub-group within the category, e.g. "Card illustrations" */
  group?: string
  /** For ports: the original's tier – "pro" items are our own build from the public docs, not the original code */
  tier?: 'free' | 'pro'
  /** Kept in the repo but left out of the docs site, e.g. while it is on hold */
  hidden?: boolean
}

/** ui/<collection>/collection.ts: how the docs site presents a collection */
export interface CollectionMeta {
  /** Shown on the site, e.g. "agentui" */
  name: string
  description: string
  /** Where the components come from */
  source?: { name: string, url: string, author?: string }
  /** Licence of the ported code, e.g. MIT, with the file in the collection folder */
  license?: { name: string, holder?: string, file?: string }
  /** Credit shown on the collection page and in the site footer */
  notice?: string
  /** Iconify name for the collection */
  icon?: string
  /** CSS colour that tints the collection card */
  accent?: string
  /** Category order in the nav; categories left out follow alphabetically */
  categoryOrder?: string[]
}
