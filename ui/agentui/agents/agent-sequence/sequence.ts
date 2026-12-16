export interface SeqParticipant {
  id: string
  name: string
  kind?: 'person' | 'agent' | 'tool'
  /** Iconify name instead of the pixel mark */
  logo?: string
  color?: string
  /** The pixel mark's nine cells, row by row ("1" on, "0" off); derived from the id when left out */
  mark?: string
  model?: string
  description?: string
}

export interface SeqMessage {
  id: string
  from: string
  to: string
  label: string
  kind?: 'call' | 'reply'
  /** The call this reply answers – it ends the receiver's bar */
  replyTo?: string
  status?: 'failed' | 'waiting'
  /** Ms since the run started */
  at?: number
  /** Neighbouring messages with the same frame share one box – "par", "retry", "loop ×3" */
  frame?: string
  detail?: string
}

export const SEQ_PALETTE = ['var(--sqn-a1)', 'var(--sqn-a2)', 'var(--sqn-a3)', 'var(--sqn-a4)', 'var(--sqn-a5)', 'var(--sqn-a6)', 'var(--sqn-a7)']

// 72_000 → "1:12", 3_725_000 → "1:02:05"
export function mss(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
