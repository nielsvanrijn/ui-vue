export type VoiceStatus = 'connecting' | 'listening' | 'thinking' | 'speaking' | 'ended'
export type VoiceSpeaker = 'person' | 'agent'
export type LatencyPart = 'endpoint' | 'transcribe' | 'model' | 'voice' | 'network'

export interface VoiceLatency {
  endpoint?: number
  transcribe?: number
  model?: number
  voice?: number
  network?: number
}

export interface VoiceTurn {
  id: string
  speaker: VoiceSpeaker
  text: string
  /** Words spoken so far – the rest shows faint; leave out once the turn is over */
  spoken?: number
  interrupted?: boolean
  /** Voice to voice for an agent turn, in ms */
  responseMs?: number
  latency?: VoiceLatency
}

export interface VoiceAgent { id: string, name: string, color?: string }
export interface VoiceLevels { person?: number, agent?: number }

export interface VoiceSettingsItem {
  id: string
  label: string
  icon?: string
  /** A check item – it keeps the menu open */
  checked?: boolean
  onSelect?: () => void
}
export interface VoiceSettingsSection { title?: string, items: VoiceSettingsItem[] }

export const PARTS: { key: LatencyPart, label: string, icon: string }[] = [
  { key: 'endpoint', label: 'Endpoint', icon: 'i-lucide-circle-stop' },
  { key: 'transcribe', label: 'Transcribe', icon: 'i-lucide-text' },
  { key: 'model', label: 'Model', icon: 'i-lucide-cpu' },
  { key: 'voice', label: 'Voice', icon: 'i-lucide-volume-2' },
  { key: 'network', label: 'Network', icon: 'i-lucide-globe' },
]

export const SAMPLE_MS = 90

export function fmtMs(ms: number) {
  return `${Math.round(ms).toLocaleString('en-US')} ms`
}

export function totalOf(l?: VoiceLatency) {
  return l ? PARTS.reduce((s, p) => s + (l[p.key] ?? 0), 0) : 0
}

/** Parts sorted by share, e.g. "Model 34%, Endpoint 29%" */
export function shares(l: VoiceLatency) {
  const total = totalOf(l) || 1
  return PARTS.filter(p => (l[p.key] ?? 0) > 0)
    .map(p => ({ ...p, ms: l[p.key]!, pct: Math.round(((l[p.key] ?? 0) / total) * 100) }))
    .sort((a, b) => b.ms - a.ms)
}

export function median(xs: number[]) {
  if (!xs.length) return undefined
  const s = [...xs].sort((a, b) => a - b)
  // Nearest rank: always one of the measured turns
  return s[(s.length - 1) >> 1]!
}

/** CSS colour of a latency part; the tooltip is inverted, so it takes the other theme's colours */
export function partColor(key: LatencyPart, tip = false) {
  return `var(--vsn-${tip ? 'tip' : 'part'}-${key})`
}
