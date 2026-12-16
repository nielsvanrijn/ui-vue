import type { Component } from 'vue'

export interface CaseStage { id: string, label: string }
export interface CaseItem {
  id: string
  label: string
  /** When it comes in, in ms after the case opens */
  at?: number
}
export interface CaseTask {
  id: string
  stage: string
  label: string
  kind: 'agent' | 'person' | 'tool'
  /** Who does it – an agent's name, a person, a tool */
  by: string
  /** Seed of an agent's pixel mark – the id when left out */
  agentId?: string
  color?: string
  photo?: string
  /** A tool's logo: Iconify name or a component */
  logo?: string | Component
  /** Items, tasks and milestones it waits for – all of them */
  entry?: string[]
  /** Discretionary: runs only once planned */
  optional?: boolean
  /** How long it runs, in ms */
  takes?: number
}
export interface CaseMilestone { id: string, stage: string, label: string, entry?: string[] }
export interface CaseFile {
  id: string
  name: string
  detail?: string
  color?: string
  stages: CaseStage[]
  items?: CaseItem[]
  tasks: CaseTask[]
  milestones?: CaseMilestone[]
  planned?: string[]
}

export type TaskState = 'waiting' | 'working' | 'approval' | 'done'
export interface TaskRun { state: TaskState, start?: number, end?: number }

// Geometry of the clean style at its own size, in px – the whole case is zoomed to fit
export const G = {
  /** Tab row above the folder */
  tabs: 48,
  pad: 16,
  stageW: 240,
  stageGap: 60,
  inset: 16,
  /** From a stage's top to its first card */
  head: 46,
  cardW: 208,
  cardH: 84,
  mileH: 34,
  rowGap: 28,
  bottom: 28,
  /** From a card's top to its side connector */
  side: 42,
}

export interface Box { id: string, kind: 'task' | 'milestone', stage: number, x: number, y: number, w: number, h: number }

/** Boxes in folder coordinates */
export function layoutCase(c: CaseFile) {
  const boxes = new Map<string, Box>()
  let maxBottom = 0
  c.stages.forEach((s, si) => {
    const x = G.pad + si * (G.stageW + G.stageGap) + G.inset
    let y = G.pad + G.head
    const rows: Box[] = [
      ...c.tasks.filter(t => t.stage === s.id).map(t => ({ id: t.id, kind: 'task' as const, stage: si, x, y: 0, w: G.cardW, h: G.cardH })),
      ...(c.milestones ?? []).filter(m => m.stage === s.id).map(m => ({ id: m.id, kind: 'milestone' as const, stage: si, x, y: 0, w: G.cardW, h: G.mileH })),
    ]
    for (const b of rows) {
      b.y = y
      y += b.h + G.rowGap
      boxes.set(b.id, b)
    }
    maxBottom = Math.max(maxBottom, y - G.rowGap)
  })
  const stageH = maxBottom - G.pad + G.bottom
  const width = G.pad * 2 + c.stages.length * G.stageW + Math.max(0, c.stages.length - 1) * G.stageGap
  return { boxes, stageH, width, height: stageH + G.pad * 2 }
}

export const PALETTE = ['#0190fe', '#a651f0', '#ee3e9e', '#13b3a0', '#f97316']

export function secs(ms: number) {
  return `${Math.max(0, Math.round(ms / 1000))}s`
}
