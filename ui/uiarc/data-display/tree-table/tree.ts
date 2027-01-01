export interface TreeTableRow<T> {
  id: string
  data: T
  /** Nested rows. Leave it out and set `hasChildren` to load them the first time the row opens */
  children?: TreeTableRow<T>[]
  hasChildren?: boolean
}

export interface TreeTableColumn<T> {
  id: string
  header: string
  /** Text of a cell; the slot `cell-<id>` takes its place for anything richer */
  cell?: (data: T) => string | number
  /** Makes the column sortable. Siblings sort within their parent, so the tree never breaks */
  sortValue?: (data: T) => string | number
  /** A grid track such as `120px`; defaults to `minmax(0, 1fr)` */
  width?: string
  align?: 'start' | 'end'
  /** Hides the column while the table is narrower than this many pixels */
  hideBelow?: number
}

export interface TreeTableSort { columnId: string, direction: 'ascending' | 'descending' }

/** What a cell slot gets; `depth` is 1 for top level rows */
export interface TreeTableCell<T> { data: T, row: TreeTableRow<T>, depth: number, expanded: boolean }

export type Loaded<T> = Record<string, TreeTableRow<T>[]>

export interface RowLine<T> {
  kind: 'row'
  key: string
  row: TreeTableRow<T>
  depth: number
  parentId?: string
  ancestors: string[]
  position: number
  size: number
  expandable: boolean
  expanded: boolean
}
/** Stands under a parent that is fetching its rows or could not */
export interface PendingLine { kind: 'loading' | 'error', key: string, parentId: string, depth: number, ancestors: string[] }

/** Ids of every row with known children, for an expand all from outside */
export function collectExpandableIds<T>(rows: TreeTableRow<T>[], loaded?: Loaded<T>): string[] {
  return rows.flatMap((row) => {
    const kids = row.children ?? loaded?.[row.id]
    return kids?.length ? [row.id, ...collectExpandableIds(kids, loaded)] : []
  })
}

export function compare(a: string | number, b: string | number) {
  return typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'en-US', { numeric: true })
}

export interface TreeIndex { top: string[], parent: Map<string, string | undefined>, children: Map<string, string[]> }

export function indexTree<T>(rows: TreeTableRow<T>[], loaded: Loaded<T>): TreeIndex {
  const index: TreeIndex = { top: rows.map(r => r.id), parent: new Map(), children: new Map() }
  const visit = (list: TreeTableRow<T>[], parentId?: string) => {
    for (const row of list) {
      index.parent.set(row.id, parentId)
      const kids = row.children ?? loaded[row.id]
      if (!kids?.length) continue
      index.children.set(row.id, kids.map(k => k.id))
      visit(kids, row.id)
    }
  }
  visit(rows)
  return index
}

export const descendants = (index: TreeIndex, id: string): string[] =>
  (index.children.get(id) ?? []).flatMap(kid => [kid, ...descendants(index, kid)])

/**
 * Makes a selection whole: a parent is in it when all its known children are. A parent without any selected
 * row under it stands for all of them, as for children that have only just loaded.
 */
export function settle(index: TreeIndex, ids: Iterable<string>) {
  const checked = new Set(ids)
  const mixed = new Set<string>()
  const visit = (id: string): boolean => {
    const kids = index.children.get(id)
    if (!kids) return checked.has(id)
    if (checked.has(id)) {
      const all = descendants(index, id)
      if (!all.some(d => checked.has(d))) for (const d of all) checked.add(d)
    }
    const whole = kids.map(visit).every(Boolean)
    if (whole) checked.add(id)
    else {
      checked.delete(id)
      if (kids.some(k => checked.has(k) || mixed.has(k))) mixed.add(id)
    }
    return whole
  }
  index.top.forEach(visit)
  return { checked, mixed }
}
