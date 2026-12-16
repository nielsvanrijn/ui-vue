/** 16 × 16 glyphs of the clean style – solid ones are filled, the rest are drawn as 1.1px strokes */
export const ICONS = {
  copy: 'M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z',
  check: 'M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z',
  tick: 'M3.5 8.5 6.5 11.5 12.5 4.5',
  redo: 'M13 8a5 5 0 1 1-1.46-3.54M13 2.5v2.5h-2.5',
  thumb: 'M4.5 7v6.5H3a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h1.5Zm1 6.5h5.95a1.5 1.5 0 0 0 1.47-1.2l.86-4.3A1.5 1.5 0 0 0 12.31 6.2H9.5l.42-2.08A1.4 1.4 0 0 0 7.3 3.1L5.5 6.8v6.7Z',
  next: 'M10.85 7.65a.5.5 0 0 1 0 .7L7.2 12a.5.5 0 0 1-.7-.7L9.79 8 6.5 4.7a.5.5 0 1 1 .7-.7l3.65 3.65Z',
  close: 'm4.5 4.5 7 7m0-7-7 7',
  speakerBody: 'M7.4 3.2a.6.6 0 0 1 1 .46v8.68a.6.6 0 0 1-1 .46L4.6 10.5H3A1.5 1.5 0 0 1 1.5 9V7A1.5 1.5 0 0 1 3 5.5h1.6l2.8-2.3Z',
  speakerWaves: 'M10.6 6.2a2.6 2.6 0 0 1 0 3.6M12.4 4.4a5.2 5.2 0 0 1 0 7.2',
}

export type MessageActionKey = 'copy' | 'regenerate' | 'feedback' | 'speak'
export type FeedbackKind = 'up' | 'down'

export const DEFAULT_ACTIONS: MessageActionKey[] = ['copy', 'regenerate', 'feedback', 'speak']
export const DEFAULT_REASONS = ['Not accurate', 'Too long', 'Didn\'t follow instructions', 'Other']

/** Known actions only, each once – an unknown key or a repeat would render a stray or doubled button */
export function cleanActions(list: unknown): MessageActionKey[] {
  return Array.isArray(list) ? [...new Set(list)].filter((k): k is MessageActionKey => DEFAULT_ACTIONS.includes(k)) : DEFAULT_ACTIONS
}

/** A whole, finite number or the fallback */
export const whole = (n: unknown, fallback: number) => (typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : fallback)
export const fmt = (n: number) => n.toLocaleString('en-US')
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
