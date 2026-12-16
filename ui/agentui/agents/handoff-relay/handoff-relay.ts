export interface RelayAgent {
  id: string
  name: string
  role?: string
  model?: string
  /** What the footer says while it holds the baton – defaults to its latest step */
  doing?: string
  /** Any CSS color; defaults by position */
  color?: string
  /** Its pixel mark as nine 0/1 digits, row by row – derived from `id` when left out */
  mark?: string
}

export interface RelayEvent {
  /** Ms from the start of the run */
  at: number
  /** Id of the agent it happened at */
  agent: string
  text: string
  /** Makes it a handoff from `agent` to this agent */
  to?: string
  /** The run ends here */
  end?: 'approved' | 'failed'
  /** Muted text after `text` */
  note?: string
  /** Iconify name of the tool it used – on a small white tile */
  logo?: string
  /** CSS color for the logo */
  logoColor?: string
  /** The logo is a square of its own and fills the tile */
  logoFill?: boolean
  /** CSS background of the logo's tile – shows through a logo's cut-outs */
  logoBg?: string
  /** Logo edge length in px – 12, or 20.7 with `logoFill` */
  logoSize?: number
  /** What this step cost */
  cost?: number
}

export const PALETTE = ['rgb(0 96 226 / 0.78)', '#a651f0', '#f28a2e', '#5fc88a', '#ee3e9e', '#e8b000', '#14b8a6', '#8e8e93']

export const dollars = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`)

export const seconds = (ms: number) => `${(Math.max(0, ms) / 1000).toFixed(1)}s`
