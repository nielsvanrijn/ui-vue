import type { InjectionKey, Ref } from 'vue'

export interface PanelConfig { min: number, max: number, collapsible: boolean, collapsed: number, initial?: number }

export interface ResizableGroup {
  direction: Ref<'horizontal' | 'vertical'>
  sizes: Ref<Record<string, number>>
  configs: Map<string, PanelConfig>
  step: Ref<number>
  register: () => () => void
  /** The panes' sizes in order, right now */
  read: () => number[]
  /** Changes the sizes around a handle – change gets them in order, the panes' limits and the index of the pane before it */
  resize: (handle: HTMLElement, change: (sizes: number[], cfg: PanelConfig[], at: number) => number[] | null, animate?: boolean) => void
  dragging: (on: boolean) => void
}

export const GROUP: InjectionKey<ResizableGroup> = Symbol('resizable-group')
export const EPS = 0.01
export const PANEL = 'data-rsz-panel'

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** The pane right before / after a handle, by its id */
export function prevPanel(el: Element) {
  let n = el.previousElementSibling
  while (n && !n.hasAttribute(PANEL)) n = n.previousElementSibling
  return n?.getAttribute(PANEL) ?? null
}
export function nextPanel(el: Element) {
  let n = el.nextElementSibling
  while (n && !n.hasAttribute(PANEL)) n = n.nextElementSibling
  return n?.getAttribute(PANEL) ?? null
}

/**
 * Moves the handle after pane `at` by `delta` % (positive: toward the end). The pane it moves away from grows up to its
 * max; the panes on the other side give way in turn, each down to its min – the one next to the handle snaps shut when
 * it is collapsible and pushed past half its min. A folded pane opens straight to its min once pulled past half of it.
 */
export function shift(start: number[], cfg: PanelConfig[], at: number, delta: number, keyboard = false): number[] {
  const next = start.slice()
  if (Math.abs(delta) < EPS) return next
  const grow = delta > 0 ? at : at + 1
  const order: number[] = []
  if (delta > 0) for (let i = at + 1; i < start.length; i++) order.push(i)
  else for (let i = at; i >= 0; i--) order.push(i)
  const g = cfg[grow]!
  let want = Math.abs(delta)
  const opening = g.collapsible && start[grow]! <= g.collapsed + EPS && g.min > g.collapsed
  if (opening) {
    if (!keyboard && want < (g.min - g.collapsed) / 2) return next
    want = Math.max(want, g.min - g.collapsed)
  }
  want = Math.min(want, g.max - start[grow]!)
  if (want <= EPS) return next
  let taken = 0
  for (const i of order) {
    const c = cfg[i]!
    const need = want - taken
    if (need <= EPS) break
    const room = Math.max(0, start[i]! - c.min)
    const open = !(c.collapsible && start[i]! <= c.collapsed + EPS)
    // Next to the handle and pushed well past its min: it folds and hands over all of its room at once
    if (i === order[0] && c.collapsible && open && need > room + (c.min - c.collapsed) / 2 && start[grow]! + (start[i]! - c.collapsed) <= g.max + EPS) {
      taken += start[i]! - c.collapsed
      next[i] = c.collapsed
      break
    }
    if (!open) continue
    const take = Math.min(room, need)
    next[i] = start[i]! - take
    taken += take
  }
  if (opening && taken < g.min - g.collapsed - EPS) return start.slice()
  next[grow] = start[grow]! + taken
  return next
}
