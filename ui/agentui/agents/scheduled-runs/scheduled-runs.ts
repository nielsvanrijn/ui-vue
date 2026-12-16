export interface Slot {
  day: number
  session: number
}

export interface TaskStat {
  /** Iconify name */
  icon: string
  value: string | number
  /** Read to screen readers after the value, e.g. "files changed" */
  label: string
}

export interface ScheduledTask {
  id: string
  title: string
  /** What it takes out of one session's limit, in percent; over the limit it's split across sessions */
  usage: number
  agent?: string
  detail?: string
  /** Iconify name of the tool it works in */
  logo?: string
  /** Colour for a mono logo */
  logoColor?: string
  /** Small counts under the detail – files, tests, pull requests */
  stats?: TaskStat[]
  /** Booked by hand */
  at?: Slot
}

export interface ScheduledPart {
  task: ScheduledTask
  day: number
  session: number
  usage: number
  part: number
  parts: number
}

export interface Piece extends Slot {
  usage: number
}

export interface PlanOptions {
  days: number
  sessions: number
  now: Slot
  limit: number
  minPiece: number
}

/** A usage of 0 or less counts as 1%; NaN can't be scheduled */
export const normUsage = (u: number) => (Number.isFinite(u) ? Math.max(1, u) : Number.NaN)

export const MAX_CARDS = 2

export class Week {
  pieces = new Map<string, Piece[]>()
  constructor(public o: PlanOptions) {}

  clone() {
    const w = new Week(this.o)
    this.pieces.forEach((p, id) => w.pieces.set(id, p.map(x => ({ ...x }))))
    return w
  }

  index(s: Slot) { return s.day * this.o.sessions + s.session }
  slot(i: number): Slot { return { day: Math.floor(i / this.o.sessions), session: i % this.o.sessions } }
  get total() { return this.o.days * this.o.sessions }
  get nowIndex() { return Math.max(0, this.index(this.o.now)) }
  isPast(s: Slot) { return this.index(s) < this.nowIndex }

  at(s: Slot, except?: string) {
    const out: { id: string, usage: number }[] = []
    this.pieces.forEach((list, id) => {
      if (id === except) return
      for (const p of list) if (p.day === s.day && p.session === s.session) out.push({ id, usage: p.usage })
    })
    return out
  }
  used(s: Slot, except?: string) { return this.at(s, except).reduce((n, p) => n + p.usage, 0) }
  room(s: Slot, except?: string) { return this.o.limit - this.used(s, except) }
  cards(s: Slot, except?: string) { return this.at(s, except).length }

  /** Why a session can't take a task right now, or null when it can */
  blocked(s: Slot, id?: string): 'past' | 'full' | 'room' | null {
    if (this.isPast(s)) return 'past'
    const mine = id ? (this.pieces.get(id) ?? []).some(p => p.day === s.day && p.session === s.session) : false
    if (!mine && this.cards(s, id) >= MAX_CARDS) return 'full'
    if (this.room(s, id) < Math.min(this.o.minPiece, this.o.limit)) return 'room'
    return null
  }

  /** Auto: a task that fits one session waits for a session with room for all of it; a big one is split from now on */
  autoFit(id: string, usage: number): Piece[] | null {
    const { limit, minPiece } = this.o
    if (!Number.isFinite(usage)) return null
    if (usage <= limit) {
      for (let i = this.nowIndex; i < this.total; i++) {
        const s = this.slot(i)
        if (this.cards(s, id) < MAX_CARDS && this.room(s, id) >= usage) return [{ ...s, usage }]
      }
      return null
    }
    return this.fill(id, usage, Array.from({ length: this.total - this.nowIndex }, (_, k) => this.nowIndex + k), minPiece)
  }

  /** By hand: from the drop on, the rest runs into the next sessions with room, then the earliest free one from now */
  handFit(id: string, usage: number, from: Slot): Piece[] | null {
    if (!Number.isFinite(usage)) return null
    const start = this.index(from)
    const order = [
      ...Array.from({ length: this.total - start }, (_, k) => start + k),
      ...Array.from({ length: Math.max(0, start - this.nowIndex) }, (_, k) => this.nowIndex + k),
    ]
    return this.fill(id, usage, order, this.o.minPiece)
  }

  private fill(id: string, usage: number, order: number[], minPiece: number): Piece[] | null {
    let rest = usage
    const out: Piece[] = []
    for (const i of order) {
      if (rest <= 0) break
      const s = this.slot(i)
      if (this.isPast(s) || this.cards(s, id) >= MAX_CARDS) continue
      const room = this.room(s, id)
      if (room < Math.min(minPiece, rest)) continue
      let take = Math.min(room, rest)
      if (rest - take > 0 && rest - take < minPiece) take = rest - minPiece
      if (take < Math.min(minPiece, rest)) continue
      out.push({ ...s, usage: take })
      rest -= take
    }
    if (rest > 0) return null
    return out.sort((a, b) => this.index(a) - this.index(b))
  }

  set(id: string, pieces: Piece[]) {
    // Pieces of one task in the same session merge
    const merged: Piece[] = []
    for (const p of pieces) {
      const same = merged.find(m => m.day === p.day && m.session === p.session)
      if (same) same.usage += p.usage
      else merged.push({ ...p })
    }
    this.pieces.set(id, merged.sort((a, b) => this.index(a) - this.index(b)))
  }
}

/** The same plan the component shows: booked tasks first, then the rest sorted in, in order */
export function planWeek(tasks: ScheduledTask[], o: PlanOptions): { parts: ScheduledPart[], unplaced: string[] } {
  const w = new Week(o)
  const unplaced: string[] = []
  for (const t of tasks) {
    if (!t.at || t.at.day >= o.days || t.at.session >= o.sessions || t.at.day < 0 || t.at.session < 0) continue
    w.set(t.id, [{ ...t.at, usage: Math.min(normUsage(t.usage), o.limit) }])
  }
  for (const t of tasks) {
    if (t.at) continue
    const fit = w.autoFit(t.id, normUsage(t.usage))
    if (fit) w.set(t.id, fit)
    else unplaced.push(t.id)
  }
  return { parts: partsOf(w, tasks), unplaced }
}

export function partsOf(w: Week, tasks: ScheduledTask[]): ScheduledPart[] {
  const out: ScheduledPart[] = []
  for (const t of tasks) {
    const list = w.pieces.get(t.id)
    list?.forEach((p, i) => out.push({ task: t, day: p.day, session: p.session, usage: p.usage, part: i + 1, parts: list.length }))
  }
  return out
}
