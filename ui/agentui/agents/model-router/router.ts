export interface RouterModel {
  id: string
  name: string
  /** Shows on hover */
  provider?: string
  /** Iconify name – or use the logo slot */
  logo?: string
  /** Color of the logo icon */
  logoColor?: string
  /** Color of its line and share bar – the palette in order by default */
  color?: string
  /** Latency in seconds */
  p95: number
  /** Dollars per 1K tokens */
  cost: number
}

export interface RouterStrategy {
  id: string
  label: string
  /** Part of the traffic per model id – scaled to add up to 100%, an even split when left out */
  shares?: Record<string, number>
}

export interface RouterPolicy {
  strategy: string
  fallback: { enabled: boolean, from: string, to: string }
}

export const ROUTER_PALETTE = ['#f04438', '#e8b000', '#5fc88a', '#0190fe', '#a855f7', '#f97316']
