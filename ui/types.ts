export interface ComponentMeta {
  name: string
  description: string
  /** Section in the docs nav, e.g. "Agents" */
  category: string
  /** For ports: the original's tier – "pro" items are our own build from the public docs, not the original code */
  tier?: 'free' | 'pro'
  /** Page of the original component */
  source?: string
  /** Kept in the repo but left out of the docs site, e.g. while it is on hold */
  hidden?: boolean
}
