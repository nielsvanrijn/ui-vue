export type RunStatus = 'idle' | 'running' | 'stopped' | 'error' | 'done'
export type RunMode = 'chat' | 'act'
export type RunPermission = 'ask' | 'edits' | 'full'

export interface RunAgent { id: string, name: string }
/** A note sent while the agent ran, drawn into the answer at character `at` */
export interface RunSteer { at: number, text: string }
export interface RunQueued { id: string, text: string }

export const PERMISSIONS: { id: RunPermission, label: string, hint: string, icon: string }[] = [
  { id: 'ask', label: 'Ask first', hint: 'Asks before every change', icon: 'i-hugeicons-shield-01' },
  { id: 'edits', label: 'Auto-edit', hint: 'Edits files, asks for the rest', icon: 'i-hugeicons-pencil-edit-02' },
  { id: 'full', label: 'Full access', hint: 'Runs commands without asking', icon: 'i-hugeicons-flash' },
]

/** Words in a text – Intl.Segmenter where there is one, so languages without spaces count right */
export function countWords(text: string) {
  const Seg = (Intl as { Segmenter?: typeof Intl.Segmenter }).Segmenter
  if (Seg) {
    let n = 0
    for (const s of new Seg(undefined, { granularity: 'word' }).segment(text)) if (s.isWordLike) n++
    return n
  }
  return text.split(/\s+/).filter(Boolean).length
}

/** Seconds → "0:14" */
export function clock(sec: number) {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
