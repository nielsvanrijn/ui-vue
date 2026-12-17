export interface AwlAgent {
  id: string
  name: string
  /** Colour of its mark */
  color?: string
  /** How many runs it may have at once */
  limit: number
  /** Today's load per half hour from 00:00 up to the half hour running now, 0–1 of the limit */
  load: number[]
  /** What to expect for the half hours still ahead, 0–1 */
  forecast?: number[]
  /** Runs started in each half hour */
  runs?: number[]
  /** Longest wait in seconds in each half hour */
  waits?: number[]
}

export const SLOTS = 48

type Profile = { id: string, name: string, color: string, limit: number, peaks: [hour: number, height: number, width: number][], base: number, runs: number }

// `runs` is the day's count up to 18:45
const PROFILES: Profile[] = [
  { id: 'support', name: 'Support agent', color: '#0190fe', limit: 12, peaks: [[13, 1.3, 3.8]], base: 0.08, runs: 1391 },
  { id: 'research', name: 'Research agent', color: '#8b5cf6', limit: 4, peaks: [[2, 0.78, 1.6], [16, 0.3, 2]], base: 0.08, runs: 327 },
  { id: 'review', name: 'Code reviewer', color: '#22c55e', limit: 6, peaks: [[15, 0.8, 2.6], [10, 0.35, 1.5]], base: 0.04, runs: 318 },
  { id: 'triage', name: 'Triage agent', color: '#f5a524', limit: 8, peaks: [[8, 0.55, 1.4], [14, 0.35, 3.5]], base: 0.3, runs: 799 },
  { id: 'billing', name: 'Billing agent', color: '#ee3e9e', limit: 4, peaks: [[0, 0.8, 1.2], [18, 0.3, 1]], base: 0.05, runs: 105 },
  { id: 'reports', name: 'Report writer', color: '#22b5a6', limit: 3, peaks: [[7, 0.8, 1.3], [17, 0.55, 1.3]], base: 0.04, runs: 66 },
]

// A small fixed wobble so the map doesn't look drawn with a ruler
function noise(i: number, seed: number) {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453
  return x - Math.floor(x)
}

/** The sample for a day where `slot` (0–47) is the half hour running now */
export function sampleAgents(slot: number): AwlAgent[] {
  return PROFILES.map((p, a) => {
    const at = (i: number) => {
      const h = i / 2
      let v = p.base
      for (const [ph, height, width] of p.peaks) v += height * Math.exp(-((h - ph) ** 2) / (2 * width ** 2))
      return Math.max(0, Math.min(1, v + (noise(i, a + 1) - 0.5) * 0.1))
    }
    const all = Array.from({ length: SLOTS }, (_, i) => at(i))
    const load = all.slice(0, slot + 1)
    // Runs follow the load, scaled so the day up to 18:45 adds up to `runs`
    const total = all.slice(0, 38).reduce((n, v) => n + v, 0) || 1
    return {
      id: p.id,
      name: p.name,
      color: p.color,
      limit: p.limit,
      load,
      forecast: all.slice(slot + 1).map(v => Math.max(0, v - 0.05)),
      runs: load.map(v => Math.round((v / total) * p.runs)),
      waits: load.map((v, i) => (v >= 0.98 ? Math.round(60 + noise(i, a + 4) * 180) : 0)),
    }
  })
}

/** "4m 04s" */
export function wait(sec: number) {
  const m = Math.floor(sec / 60)
  return m ? `${m}m ${String(Math.round(sec % 60)).padStart(2, '0')}s` : `${Math.round(sec)}s`
}

/** "12:00" for half hour 24 */
export function slotTime(i: number) {
  const m = i * 30
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** 0–4 for the map's shade; 4 is at the limit */
export function level(v: number) {
  if (v >= 0.98) return 4
  if (v >= 0.6) return 3
  if (v >= 0.3) return 2
  if (v > 0.02) return 1
  return 0
}
