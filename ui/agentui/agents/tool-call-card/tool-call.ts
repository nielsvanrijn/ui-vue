import { onMounted, onScopeDispose, ref, toValue, watch, type InjectionKey, type MaybeRefOrGetter } from 'vue'

export type ToolCallStatus = 'running' | 'success' | 'error'

export type ToolCallSummary = { status: ToolCallStatus, icon?: string, startedAt?: number, duration?: number }

/** Cards inside a ToolCallGroup register here, so the group header can summarise them */
export const toolCallGroupKey: InjectionKey<{
  register: (id: symbol, read: () => ToolCallSummary) => void
  unregister: (id: symbol) => void
}> = Symbol('tool-call-group')

/**
 * Live ms while running, the final value after. accumulate = add up several running stretches.
 * Starts on mount, so nothing ticks during SSR.
 */
export function useStopwatch(running: MaybeRefOrGetter<boolean>, startedAt: MaybeRefOrGetter<number | undefined>, accumulate: boolean) {
  const ms = ref<number | null>(null)
  let start: number | null = null
  let base = 0
  let timer: ReturnType<typeof setInterval> | undefined
  const stop = () => {
    clearInterval(timer)
    timer = undefined
  }

  onMounted(() => {
    watch(
      [() => toValue(running), () => toValue(startedAt)],
      ([isRunning, since]) => {
        stop()
        if (!isRunning) {
          if (start !== null) {
            base += Date.now() - start
            start = null
            ms.value = base
          }
          return
        }
        if (!accumulate) base = 0
        start = since ?? Date.now()
        const tick = () => (ms.value = base + Date.now() - (start ?? Date.now()))
        tick()
        timer = setInterval(tick, 100)
      },
      { immediate: true },
    )
  })
  onScopeDispose(stop)
  return ms
}

/** 0.4s, 12.3s, 2m 05s, 3h 12m, 2d 4h – the live timer always shows tenths below a minute */
export function formatMs(ms: number, live: boolean) {
  if (!live && ms < 1000) return `${Math.max(1, Math.round(ms))}ms`
  if (ms < 60_000) return `${(Math.floor(ms / 100) / 10).toFixed(1)}s`
  const s = Math.floor(ms / 1000)
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(s / 3600)
  if (h < 24) return `${h}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

export function toText(value: unknown): { text: string, json: boolean } {
  if (typeof value === 'string') {
    const t = value.trim()
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        return { text: JSON.stringify(JSON.parse(t), null, 2), json: true }
      }
      catch {
        // Not JSON: shown as plain text
      }
    }
    return { text: value, json: false }
  }
  try {
    const s = JSON.stringify(value, null, 2)
    return s === undefined ? { text: String(value), json: false } : { text: s, json: true }
  }
  catch {
    return { text: String(value), json: false }
  }
}

export type Token = { text: string, kind?: 'key' | 'str' | 'num' | 'lit' }

// Strings (keys when followed by a colon), literals and numbers – everything else stays punctuation
const TOKEN = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g

export function tokenize(text: string): Token[] {
  const out: Token[] = []
  const re = new RegExp(TOKEN.source, 'g')
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) })
    if (m[1] && m[2]) out.push({ text: m[1], kind: 'key' }, { text: m[2] })
    else out.push({ text: m[0], kind: m[1] ? 'str' : /^[tfn]/.test(m[0]) ? 'lit' : 'num' })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ text: text.slice(last) })
  return out
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  }
  catch {
    // Older browsers and non-secure contexts
    const area = document.createElement('textarea')
    area.value = text
    area.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}
