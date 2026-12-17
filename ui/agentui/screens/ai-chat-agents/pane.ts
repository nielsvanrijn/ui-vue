import { onBeforeUnmount, ref, type Ref } from 'vue'
import type { ShellChat } from '../app-shell/shell'
import { CHAT_CHATS } from '../assistant-home/chat'

/** A message of the narrow chat beside a work pane */
export interface PaneMessage {
  id: string
  role: 'user' | 'assistant'
  /** Plain text; **bold** and `code` are styled */
  text?: string
  /** Name of a block the screen renders below the text (the pane's `block` slot) */
  block?: string
  /** Words shown so far while it streams in */
  shown?: number
}

export interface RichPart {
  kind: 'text' | 'b' | 'code'
  text: string
}

/** **bold** and `code` runs */
export function parseRich(text: string): RichPart[] {
  const out: RichPart[] = []
  const re = /\*\*(.+?)\*\*|`(.+?)`/g
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) })
    out.push(m[1] !== undefined ? { kind: 'b', text: m[1] } : { kind: 'code', text: m[2]! })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
  return out
}

export function wordCount(text = '') {
  return text.split(/\s+/).filter(Boolean).length
}

/** The parts cut to the first n words, keeping the spaces */
export function cutRich(parts: RichPart[], n?: number): RichPart[] {
  if (n === undefined) return parts
  const out: RichPart[] = []
  let left = n
  for (const p of parts) {
    if (left <= 0) break
    const tokens = p.text.split(/(\s+)/)
    let text = ''
    for (const t of tokens) {
      if (!t) continue
      if (/^\s+$/.test(t)) {
        text += t
        continue
      }
      if (left <= 0) break
      text += t
      left--
    }
    out.push({ kind: p.kind, text })
  }
  return out
}

/**
 * The pane's thread: say() adds an assistant message whose words arrive a few at a time, ask() adds
 * yours. Timers stop on unmount.
 */
export function usePaneThread(initial: PaneMessage[] = []) {
  const messages: Ref<PaneMessage[]> = ref(initial.map(m => ({ ...m })))
  const streaming = ref(false)
  const queue: { msg: PaneMessage, done?: () => void }[] = []
  let timer: ReturnType<typeof setInterval> | undefined
  let n = 0

  function pump() {
    if (timer || !queue.length) return
    const { msg, done } = queue.shift()!
    messages.value = [...messages.value, msg]
    const total = wordCount(msg.text)
    streaming.value = true
    timer = setInterval(() => {
      const m = messages.value.find(x => x.id === msg.id)
      if (!m) return
      m.shown = Math.min(total, (m.shown ?? 0) + 3)
      if (m.shown >= total) {
        clearInterval(timer)
        timer = undefined
        m.shown = undefined
        streaming.value = !!queue.length
        done?.()
        pump()
      }
    }, 70)
  }

  function say(text: string, block?: string, done?: () => void) {
    queue.push({ msg: { id: `a${++n}`, role: 'assistant', text, block, shown: 0 }, done })
    pump()
  }
  function ask(text: string) {
    messages.value = [...messages.value, { id: `u${++n}`, role: 'user', text }]
  }
  function reset(next: PaneMessage[] = []) {
    clearInterval(timer)
    timer = undefined
    queue.length = 0
    streaming.value = false
    messages.value = next.map(m => ({ ...m }))
  }

  onBeforeUnmount(() => clearInterval(timer))
  return { messages, streaming, say, ask, reset }
}

/** Sample chats for the sidebar, with the open one in Q3 Campaign */
export function paneChats(open: ShellChat): ShellChat[] {
  return [CHAT_CHATS[0]!, open, ...CHAT_CHATS.slice(1)]
}
