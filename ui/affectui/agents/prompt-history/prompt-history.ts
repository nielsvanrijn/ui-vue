export type PromptTurnStatus = 'writing' | 'done' | 'failed' | 'stopped'

export interface PromptTurn {
  id: string
  prompt: string
  /** The turn it follows – a turn whose parent already has a later one is an edit */
  parent?: string
  status?: PromptTurnStatus
  /** Files the answer wrote or changed – a name ending in "/" is a folder */
  files?: string[]
  cost?: number
}

export interface PromptRow {
  turn: PromptTurn
  index: number
  lane: number
  /** Row of the parent, or -1 */
  parentRow: number
  /** Set on the first turn of every version after the first */
  version?: number
  onPath: boolean
}

export const ROW = 30
export const LANE = 14
export const LANE_X = 22

/** Lanes come from parent links alone: the first child keeps its parent's lane, every later child gets the leftmost free lane */
export function layout(turns: PromptTurn[], headId?: string) {
  const rowOf = new Map<string, number>()
  const children = new Map<string, number>()
  const lastRow: number[] = []
  let versions = 1
  const rows: PromptRow[] = []
  turns.forEach((turn, index) => {
    const parentRow = turn.parent != null ? rowOf.get(turn.parent) ?? -1 : -1
    let lane = 0
    let version: number | undefined
    const siblings = turn.parent != null ? children.get(turn.parent) ?? 0 : 0
    if (parentRow >= 0 && siblings === 0) {
      lane = rows[parentRow]!.lane
    }
    else if (parentRow >= 0 || index > 0) {
      lane = 0
      while ((lastRow[lane] ?? -1) >= Math.max(parentRow, 0) && lane < 64) lane++
      if (parentRow >= 0) version = ++versions
    }
    if (turn.parent != null) children.set(turn.parent, siblings + 1)
    rowOf.set(turn.id, index)
    lastRow[lane] = index
    rows.push({ turn, index, lane, parentRow, version, onPath: false })
  })

  const head = headId != null && rowOf.has(headId) ? rowOf.get(headId)! : rows.length - 1
  for (let i = head; i >= 0; i = rows[i]!.parentRow) rows[i]!.onPath = true

  const lanes = rows.reduce((m, r) => Math.max(m, r.lane + 1), 1)
  return { rows, head, lanes, versions }
}

export function laneX(lane: number) {
  return LANE_X + lane * LANE
}

export function rowY(row: number) {
  return ROW / 2 + row * ROW
}

/** The link from a turn's parent down to it – a curve when it starts a new lane */
export function linkPath(row: PromptRow, parent: PromptRow) {
  const x1 = laneX(parent.lane)
  const y1 = rowY(parent.index)
  const x2 = laneX(row.lane)
  const y2 = rowY(row.index)
  if (x1 === x2) return `M${x1} ${y1}V${y2}`
  return `M${x1} ${y1}C${x1} ${y1 + 15} ${x2} ${y1 + 12} ${x2} ${y1 + 25.5}V${y2}`
}

export type FileKind = 'folder' | 'word' | 'excel' | 'powerpoint' | 'pdf' | 'figma' | 'file'

export function fileKind(name: string): FileKind {
  if (name.endsWith('/')) return 'folder'
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'doc' || ext === 'docx') return 'word'
  if (ext === 'xls' || ext === 'xlsx' || ext === 'csv') return 'excel'
  if (ext === 'ppt' || ext === 'pptx') return 'powerpoint'
  if (ext === 'pdf') return 'pdf'
  if (ext === 'fig') return 'figma'
  return 'file'
}

export const FILE_ICONS: Partial<Record<FileKind, string>> = {
  word: 'i-selfhst-microsoft-word',
  excel: 'i-selfhst-microsoft-excel',
  powerpoint: 'i-selfhst-microsoft-powerpoint',
  pdf: 'i-selfhst-adobe-acrobat',
  figma: 'i-logos-figma',
}

/** "launch-email.docx" → ["launch-email", ".docx"], so the extension stays in view when the name shortens */
export function splitName(name: string): [string, string] {
  if (name.endsWith('/')) return [name.slice(0, -1), '']
  const dot = name.lastIndexOf('.')
  return dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, '']
}
