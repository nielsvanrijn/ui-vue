export interface TaintParticipant {
  id: string
  name: string
  kind?: 'person' | 'agent' | 'tool' | 'source'
  /** Content from here can't be trusted – the taint starts here */
  untrusted?: boolean
  /** Iconify name instead of the pixel mark */
  logo?: string
  /** Its 3×3 mark, row by row (1 = on); seeded by the id when left out */
  mark?: number[]
  color?: string
}

export interface TaintMessage {
  id: string
  from: string
  to: string
  label: string
  kind?: 'call' | 'reply'
  /** The call this reply answers – it ends the receiver's bar */
  replyTo?: string
  /** Force the message tainted even if nothing upstream is */
  tainted?: boolean
  /** Why a guardrail stopped it – a blocked message doesn't land */
  blocked?: string
  detail?: string
}

export const TAINT_PALETTE = ['var(--tnf-blue)', '#8b5cf6', '#0d9488', '#db2777', '#ea580c', '#16a34a', '#ca8a04']

export interface TaintRow {
  m: TaintMessage
  step: number
  /** Step the taint it carries came in at */
  origin: number | null
}

export interface TaintTrace {
  rows: TaintRow[]
  /** Agent id → the step it read the taint at */
  agentStep: Map<string, number>
  /** Step where the first taint came in */
  first: number | null
}

/** Walks the run in order: untrusted sources start a taint, agents carry it on, tools and people don't */
export function traceTaint(people: Map<string, Required<Pick<TaintParticipant, 'kind'>> & TaintParticipant>, messages: TaintMessage[]): TaintTrace {
  const agentStep = new Map<string, number>()
  const agentOrigin = new Map<string, number>()
  let first: number | null = null
  const rows = messages.map((m, i) => {
    const step = i + 1
    const from = people.get(m.from)!
    const to = people.get(m.to)!
    let origin: number | null = null
    if (from.kind === 'agent' && agentOrigin.has(from.id)) origin = agentOrigin.get(from.id)!
    else if (from.untrusted || m.tainted) origin = step
    if (origin !== null) first ??= origin
    if (origin !== null && !m.blocked && to.kind === 'agent' && !agentStep.has(to.id)) {
      agentStep.set(to.id, step)
      agentOrigin.set(to.id, origin)
    }
    return { m, step, origin }
  })
  return { rows, agentStep, first }
}
