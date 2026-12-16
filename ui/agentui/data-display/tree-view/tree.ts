import type { InjectionKey, Ref } from 'vue'

export interface TreeNode {
  /** Unique in the whole tree */
  id: string
  /** The name – one line, long ones end in … with the full name on hover; also what typing jumps to */
  label: string
  /** Iconify name of a 16px glyph before the name, e.g. i-lucide-folder */
  icon?: string
  /** A glyph for while the branch is open, e.g. i-lucide-folder-open – falls back to icon */
  openIcon?: string
  /** Quiet text at the end of the row, e.g. a count or a size */
  meta?: string
  disabled?: boolean
  /** Its children – any list (even an empty one) makes it a branch that opens and closes */
  children?: TreeNode[]
}

/** A node with what the tree works out about it once: its level, parent, place among its siblings */
export interface Entry { node: TreeNode, id: string, n: number, depth: number, parent: string | null, pos: number, size: number, kids: Entry[] | null }

export function normalize(items: TreeNode[]) {
  const byId = new Map<string, Entry>()
  let n = 0
  const walk = (list: unknown, depth: number, parent: string | null): Entry[] => {
    const out: Entry[] = []
    for (const node of Array.isArray(list) ? (list as TreeNode[]) : []) {
      if (!node || node.id == null) continue
      const id = String(node.id)
      if (byId.has(id)) continue
      const e: Entry = { node, id, n: n++, depth, parent, pos: 0, size: 0, kids: null }
      byId.set(id, e)
      out.push(e)
    }
    out.forEach((e, i) => {
      e.pos = i + 1
      e.size = out.length
      e.kids = Array.isArray(e.node.children) ? walk(e.node.children, depth + 1, e.id) : null
    })
    return out
  }
  return { roots: walk(items, 0, null), byId }
}

export interface TreeContext {
  uid: string
  open: Ref<Set<string>>
  selected: Ref<string | null>
  stop: Ref<string | undefined>
  /** Branches that were open once keep their rows, so closing (and opening again) can animate */
  seen: Set<string>
  emptyText: Ref<string>
  setOpen: (id: string, to: boolean) => void
  select: (e: Entry) => void
  focused: (id: string) => void
  register: (id: string, el: HTMLElement | null) => void
}
export const TREE: InjectionKey<TreeContext> = Symbol('tree-view')
