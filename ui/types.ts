import type { Support } from './device'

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
  /** Docs preview stage from sm up, as set per item on the original */
  stage?: StageMeta
  /** What it needs of a browser and device, for the notice under the preview */
  support?: Support
}

export interface StageMeta {
  /** Height in px; the stage still grows when the demo needs more. Default 520 */
  height?: number
  /** CSS padding. Default 45px (0 for blocks); demos that bleed to the stage edge assume the default */
  padding?: string
  /** Top-align the demo instead of centring it */
  align?: 'start'
  /** Hold the height and clip the demo, as the original does where its demo overflows */
  clip?: boolean
  /** The original's block preview: no padding (unless set) and full width, growing from 520px with the demo */
  block?: boolean
  /** Viewports 641–760px, as the original sets per item. Defaults to the desktop values */
  tablet?: StageSize
  /** Viewports up to 640px. Default 52px 16px padding and 400px (blocks: as tablet) */
  phone?: StageSize
}

export interface StageSize {
  height?: number
  padding?: string
}

/** ui/<collection>/collection.ts: how the docs site presents a collection */
export interface CollectionMeta {
  /** Shown on the site, e.g. "agentui" */
  name: string
  description: string
  /** Where the components come from; `repo` is linked in the credit */
  source?: { name: string, url: string, author?: string, repo?: string }
  /** Licence of the ported code, e.g. MIT, with the file in the collection folder */
  license?: { name: string, holder?: string, file?: string }
  /** Credit shown on the collection page and in the site footer */
  notice?: string
  /** Iconify name for the collection */
  icon?: string
  /** CSS colour of the folder on the collection card; without it the folder keeps its own blue */
  accent?: string
  /** Category order in the nav; categories left out follow alphabetically */
  categoryOrder?: string[]
  /** Class that scopes the collection's own theme (its CSS imported in the app) on its pages and stages */
  theme?: string
  /** Stage defaults for the collection's items; an item's own `stage` wins */
  stage?: StageMeta
}
