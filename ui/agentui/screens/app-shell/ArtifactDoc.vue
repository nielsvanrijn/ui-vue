<script lang="ts">
import type { ShellArtifact } from './shell'

type Doc = NonNullable<ShellArtifact['doc']>

const ALLOWED = new Set(['h1', 'h2', 'h3', 'p', 'br', 'ul', 'ol', 'li', 'blockquote', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'code', 'a', 'div', 'span'])
const DROP_WITH_CONTENT = /<(script|style|template|iframe|object|embed|noscript|svg|math|textarea|title|head)\b[\s\S]*?<\/\1\s*>/gi
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: '\u00A0' }

function decode(s: string) {
  return s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? Number.parseInt(e.slice(2), 16) : Number.parseInt(e.slice(1), 10)
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}
// Serialized like the browser's innerHTML, so the server render hydrates without a mismatch
const escText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00A0/g, '&nbsp;')
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/\u00A0/g, '&nbsp;')

export function safeHref(raw: string) {
  const v = raw.trim()
  if (!v) return ''
  const url = /^[a-z][\w+.-]*:/i.test(v) || v.startsWith('/') || v.startsWith('#') ? v : `https://${v}`
  return /^(https?:|mailto:|\/|#)/i.test(url) ? url : ''
}

/** Keeps only the document's own tags and attributes (no styles, scripts or handlers) */
export function sanitize(html: string) {
  let out = ''
  const src = html.replace(DROP_WITH_CONTENT, '').replace(/<!--[\s\S]*?-->/g, '')
  const re = /<(\/?)([a-z][\w-]*)\b([^>]*)>/gi
  let last = 0
  for (let m = re.exec(src); m; m = re.exec(src)) {
    out += escText(decode(src.slice(last, m.index)))
    last = re.lastIndex
    const tag = m[2]!.toLowerCase()
    if (!ALLOWED.has(tag) || tag === 'span') continue
    if (m[1]) {
      if (tag !== 'br') out += `</${tag}>`
      continue
    }
    let attrs = ''
    const attr = (n: string) => new RegExp(`(?:^|\\s)${n}(?:\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+)))?`, 'i').exec(m[3]!)
    if (tag === 'a') {
      const a = attr('href')
      const href = a ? safeHref(decode(a[2] ?? a[3] ?? a[4] ?? '')) : ''
      if (href) attrs = ` href="${escAttr(href)}"`
    }
    if (tag === 'ul' && attr('data-check')) attrs = ' data-check=""'
    if (tag === 'li' && attr('data-done')) attrs = ' data-done=""'
    out += `<${tag}${attrs}>`
  }
  return out + escText(decode(src.slice(last)))
}

const CHECK = /^\[( |x)\] /i

/** The start content: the edited body, or one built from title, paragraphs and bullets */
export function docHtml(doc: Doc) {
  if (doc.html != null) return sanitize(doc.html)
  let html = `<h1>${escText(doc.title)}</h1>`
  for (const p of doc.paragraphs ?? []) html += `<p>${escText(p)}</p>`
  let open = ''
  for (const b of doc.bullets ?? []) {
    const m = CHECK.exec(b)
    const list = m ? '<ul data-check="">' : '<ul>'
    if (open !== list) html += `${open ? '</ul>' : ''}${list}`
    open = list
    html += m ? `<li${m[1] === ' ' ? '' : ' data-done=""'}>${escText(b.slice(4))}</li>` : `<li>${escText(b)}</li>`
  }
  return open ? `${html}</ul>` : html
}

/** Words and characters per block, the way the original counts them */
export function countText(html: string) {
  const blocks = html
    .replace(/<\/(h1|h2|h3|p|li|blockquote|div)>|<br>|<(ul|ol)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .split('\n')
    .map(decode)
  return {
    words: blocks.reduce((n, b) => n + (b.trim() ? b.trim().split(/\s+/).length : 0), 0),
    chars: blocks.reduce((n, b) => n + b.length, 0),
  }
}
</script>

<script setup lang="ts">
import type { ContextMenuItem, DropdownMenuItem } from '@nuxt/ui'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'

const props = defineProps<{
  name: string
  artifact: ShellArtifact
}>()

const emit = defineEmits<{
  change: [artifact: ShellArtifact]
}>()

type Block = 'p' | 'h1' | 'h2' | 'h3' | 'blockquote'
type Sel = { a: number[], ao: number, f: number[], fo: number } | null

const ed = useTemplateRef<HTMLElement>('ed')
const seed = ref(docHtml(props.artifact.doc!))
const html = ref(seed.value)
const edited = ref(props.artifact.doc?.html != null)
const counts = computed(() => countText(html.value))
const status = ref('')
const marks = ref({ bold: false, italic: false, underline: false, link: false })
const block = ref<Block>('p')

// History of our own, so formatting, ticks and markdown shortcuts undo like typing
const history = ref<{ html: string, sel: Sel }[]>([{ html: seed.value, sel: null }])
const at = ref(0)
let typing: ReturnType<typeof setTimeout> | undefined
let saved: Range | null = null

function announce(msg: string) {
  status.value = ''
  setTimeout(() => { status.value = msg }, 40)
}

function pathTo(node: Node): number[] | null {
  const path: number[] = []
  for (let n: Node | null = node; n !== ed.value; n = n.parentNode) {
    if (!n?.parentNode) return null
    path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n))
  }
  return path
}
function nodeAt(path: number[]) {
  let n: Node | undefined = ed.value!
  for (const i of path) n = n?.childNodes[i]
  return n
}
function readSel(): Sel {
  const s = getSelection()
  if (!s?.anchorNode || !s.focusNode) return null
  const a = pathTo(s.anchorNode)
  const f = pathTo(s.focusNode)
  return a && f ? { a, ao: s.anchorOffset, f, fo: s.focusOffset } : null
}
function writeSel(sel: Sel) {
  const s = getSelection()
  const a = sel && nodeAt(sel.a)
  const f = sel && nodeAt(sel.f)
  if (!s) return
  if (sel && a && f) {
    try { s.setBaseAndExtent(a, sel.ao, f, sel.fo); return } catch {}
  }
  const r = document.createRange()
  r.selectNodeContents(ed.value!)
  r.collapse(false)
  s.removeAllRanges()
  s.addRange(r)
}

function record() {
  clearTimeout(typing)
  typing = undefined
  const h = ed.value!.innerHTML
  if (h === history.value[at.value]!.html) return
  history.value = [...history.value.slice(Math.max(0, at.value - 99), at.value + 1), { html: h, sel: readSel() }]
  at.value = history.value.length - 1
}

/** Chrome leaves spans, and lists inside a <p> when it makes one from a line; tidy them, keeping the caret */
function hoistBlocks(el: HTMLElement) {
  const s = getSelection()
  const keep = s?.anchorNode ? [s.anchorNode, s.anchorOffset, s.focusNode!, s.focusOffset] as const : null
  let moved = false
  for (const span of el.querySelectorAll('span, font')) {
    span.replaceWith(...span.childNodes)
    moved = true
  }
  for (let bad = el.querySelector('p > :is(ul, ol, p, h1, h2, h3, blockquote, div)'); bad; bad = el.querySelector('p > :is(ul, ol, p, h1, h2, h3, blockquote, div)')) {
    const p = bad.parentElement!
    const rest: Node[] = []
    for (let n: Node | null = bad; n; n = n.nextSibling) rest.push(n)
    p.after(...rest)
    if (!p.textContent && !p.querySelector('img')) p.remove()
    moved = true
  }
  if (moved && keep && keep[0].isConnected && keep[2].isConnected) s!.setBaseAndExtent(keep[0], keep[1], keep[2], keep[3])
}

/** After any edit: tidy the live DOM, emit the body and keep the history */
function changed(kind: 'type' | 'format' = 'format') {
  const el = ed.value
  if (!el) return
  // Chrome adds inline colours when it merges blocks; the theme gives the colours
  for (const n of el.querySelectorAll('[style], font')) n.removeAttribute('style')
  hoistBlocks(el)
  const clean = sanitize(el.innerHTML)
  if (clean === html.value) return readState()
  html.value = clean
  edited.value = true
  emit('change', { ...props.artifact, doc: { ...props.artifact.doc!, html: clean } })
  if (kind === 'type') {
    clearTimeout(typing)
    typing = setTimeout(record, 500)
  } else {
    record()
  }
  readState()
}

function travel(step: -1 | 1) {
  if (typing) record()
  const to = at.value + step
  const entry = history.value[to]
  if (!entry) return
  at.value = to
  ed.value!.innerHTML = entry.html
  ed.value!.focus()
  writeSel(entry.sel)
  html.value = sanitize(entry.html)
  emit('change', { ...props.artifact, doc: { ...props.artifact.doc!, html: html.value } })
  announce(step < 0 ? 'Undone' : 'Redone')
  readState()
}

// --- Selection state for the toolbar
function inEditor(n: Node | null | undefined) {
  return !!n && !!ed.value?.contains(n)
}
function caretEl(): HTMLElement | null {
  const n = getSelection()?.anchorNode
  if (!inEditor(n)) return null
  return (n!.nodeType === 1 ? n : n!.parentNode) as HTMLElement
}
function closest<K extends string>(sel: K) {
  const el = caretEl()?.closest(sel)
  return el && inEditor(el) && el !== ed.value ? el as HTMLElement : null
}
function readState() {
  const s = getSelection()
  if (!s?.rangeCount || !inEditor(s.anchorNode)) return
  saved = s.getRangeAt(0).cloneRange()
  marks.value = {
    bold: document.queryCommandState('bold'),
    italic: document.queryCommandState('italic'),
    underline: document.queryCommandState('underline'),
    link: !!closest('a'),
  }
  block.value = (closest('h1,h2,h3,blockquote')?.tagName.toLowerCase() as Block | undefined) ?? 'p'
}

/** Runs a command on the editor with its last selection back in place */
function run(fn: () => void) {
  const el = ed.value
  if (!el) return
  if (document.activeElement !== el) {
    // Focusing moves the caret (and our saved range with it), so keep the range first
    const range = saved
    el.focus({ preventScroll: true })
    if (range) {
      const s = getSelection()!
      s.removeAllRanges()
      s.addRange(range)
      saved = range
    }
  }
  if (typing) record()
  fn()
  changed()
}
const exec = (cmd: string, value?: string) => document.execCommand(cmd, false, value)

const MARK_LABEL: Record<string, string> = { bold: 'Bold', italic: 'Italic', underline: 'Underline', strikeThrough: 'Strikethrough' }
function mark(cmd: 'bold' | 'italic' | 'underline' | 'strikeThrough') {
  run(() => exec(cmd))
  announce(`${MARK_LABEL[cmd]} ${document.queryCommandState(cmd) ? 'on' : 'off'}`)
}

function inlineCode() {
  const code = closest('code')
  const s = getSelection()
  if (!code && (!s?.rangeCount || s.isCollapsed)) return announce('Select some text first')
  run(() => {
    if (code) {
      code.replaceWith(...code.childNodes)
      return
    }
    const r = getSelection()!.getRangeAt(0)
    const frag = r.extractContents()
    for (const c of frag.querySelectorAll('code')) c.replaceWith(...c.childNodes)
    const el = document.createElement('code')
    el.append(frag)
    r.insertNode(el)
    r.selectNodeContents(el)
    getSelection()!.removeAllRanges()
    getSelection()!.addRange(r)
  })
  announce(code ? 'Inline code off' : 'Inline code')
}

const BLOCK_LABEL: Record<Block, string> = { p: 'Text', h1: 'Heading 1', h2: 'Heading 2', h3: 'Heading 3', blockquote: 'Quote' }
function setBlock(tag: Block) {
  run(() => {
    if (closest('li')) exec(closest('ol') ? 'insertOrderedList' : 'insertUnorderedList')
    exec('formatBlock', tag === block.value && tag !== 'p' ? 'p' : tag)
  })
  announce(BLOCK_LABEL[block.value])
}

function list(kind: 'ul' | 'ol' | 'check') {
  run(() => {
    const ul = closest('ul')
    const ol = closest('ol')
    if (kind === 'ol') return void exec('insertOrderedList')
    if (kind === 'ul') {
      if (ul?.hasAttribute('data-check')) ul.removeAttribute('data-check')
      else exec('insertUnorderedList')
      return
    }
    if (ul?.hasAttribute('data-check')) return void exec('insertUnorderedList')
    if (!ul || ol) exec('insertUnorderedList')
    closest('ul')?.setAttribute('data-check', '')
  })
  const now = closest('ul')?.hasAttribute('data-check') ? 'Checklist' : closest('ol') ? 'Numbered list' : closest('ul') ? 'Bulleted list' : 'Text'
  announce(now)
}

function tick(li: HTMLElement, moveCaret = false) {
  run(() => {
    li.toggleAttribute('data-done')
    if (!moveCaret) return
    const r = document.createRange()
    r.selectNodeContents(li)
    r.collapse(false)
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(r)
  })
  announce(li.hasAttribute('data-done') ? 'Checked' : 'Unchecked')
}
function checkItem() {
  const li = closest('li')
  if (li?.closest('ul[data-check]')) tick(li)
}

// --- Link popover
const linkOpen = ref(false)
const linkUrl = ref('')
const linkInput = useTemplateRef<HTMLInputElement>('linkInput')
const linkPop = useTemplateRef<HTMLElement>('linkPop')
function openLink() {
  const a = closest('a')
  const s = getSelection()
  if (!a && (!inEditor(s?.anchorNode) || s!.isCollapsed)) return announce('Select some text first')
  if (a && s?.isCollapsed) {
    const r = document.createRange()
    r.selectNodeContents(a)
    s.removeAllRanges()
    s.addRange(r)
  }
  readState()
  linkUrl.value = a?.getAttribute('href') ?? ''
  linkOpen.value = true
  nextTick(() => linkInput.value?.focus())
}
function closeLink(refocus = true) {
  linkOpen.value = false
  if (refocus) run(() => {})
}
function applyLink() {
  const href = safeHref(linkUrl.value)
  linkOpen.value = false
  run(() => exec(href ? 'createLink' : 'unlink', href || undefined))
  announce(href ? 'Link added' : 'Link removed')
}
function onOutside(e: PointerEvent) {
  if (linkOpen.value && !linkPop.value?.contains(e.target as Node)) closeLink(false)
}

// --- Keyboard
const MD: [RegExp, () => void][] = [
  [/^#$/, () => exec('formatBlock', 'h1')],
  [/^##$/, () => exec('formatBlock', 'h2')],
  [/^###$/, () => exec('formatBlock', 'h3')],
  [/^>$/, () => exec('formatBlock', 'blockquote')],
  [/^[-*]$/, () => exec('insertUnorderedList')],
  [/^1\.$/, () => exec('insertOrderedList')],
  [/^\[ ?\]$/, () => { exec('insertUnorderedList'); closest('ul')?.setAttribute('data-check', '') }],
  [/^\[x\]$/i, () => { exec('insertUnorderedList'); closest('ul')?.setAttribute('data-check', ''); closest('li')?.setAttribute('data-done', '') }],
]
function markdown() {
  const s = getSelection()
  const host = closest('p,div,h1,h2,h3,blockquote,li')
  if (!s?.isCollapsed || !host || host.tagName !== 'P' && host.tagName !== 'DIV') return false
  const r = document.createRange()
  r.setStart(host, 0)
  r.setEnd(s.anchorNode!, s.anchorOffset)
  const typed = r.toString().replace(/\u00A0/g, ' ').replace(/ $/, '')
  const hit = MD.find(([re]) => re.test(typed))
  if (!hit) return false
  r.deleteContents()
  if (!host.textContent) host.innerHTML = '<br>'
  const c = document.createRange()
  c.setStart(host, 0)
  s.removeAllRanges()
  s.addRange(c)
  hit[1]()
  return true
}

function onInput(e: Event) {
  const ie = e as InputEvent
  if (ie.inputType === 'insertText' && ie.data === ' ' && markdown()) return changed()
  if (ie.inputType === 'insertParagraph') {
    // A new item after a ticked one starts unticked
    const li = closest('li')
    if (li?.hasAttribute('data-done') && !li.textContent) li.removeAttribute('data-done')
  }
  changed(ie.inputType?.startsWith('insert') || ie.inputType?.startsWith('delete') ? 'type' : 'format')
}

function onBeforeInput(e: InputEvent) {
  if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') {
    e.preventDefault()
    travel(e.inputType === 'historyUndo' ? -1 : 1)
  }
}

function onKey(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey
  const k = e.key.toLowerCase()
  const act = (fn: () => void) => {
    e.preventDefault()
    // The shell's own ⌘K (search) must not fire while writing
    e.stopPropagation()
    fn()
  }
  if (mod && !e.altKey) {
    if (k === 'z') return act(() => travel(e.shiftKey ? 1 : -1))
    if (k === 'y' && !e.shiftKey) return act(() => travel(1))
    if (!e.shiftKey && k === 'b') return act(() => mark('bold'))
    if (!e.shiftKey && k === 'i') return act(() => mark('italic'))
    if (!e.shiftKey && k === 'u') return act(() => mark('underline'))
    if (e.shiftKey && k === 'x') return act(() => mark('strikeThrough'))
    if (!e.shiftKey && k === 'e') return act(inlineCode)
    if (!e.shiftKey && k === 'k') return act(openLink)
    if (e.shiftKey && e.code === 'Digit7') return act(() => list('ol'))
    if (e.shiftKey && e.code === 'Digit8') return act(() => list('ul'))
    if (e.shiftKey && e.code === 'Digit9') return act(() => list('check'))
    if (k === 'enter') return act(checkItem)
  }
  // Enter on an empty quote or heading line goes back to plain text
  const quote = e.key === 'Enter' && !e.shiftKey && !mod ? closest('blockquote,h2,h3') : null
  if (quote && !quote.textContent) return act(() => run(() => exec('formatBlock', 'p')))
  if (e.key === 'Tab' && !mod && !e.altKey && closest('li')) return act(() => run(() => exec(e.shiftKey ? 'outdent' : 'indent')))
  if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') return act(openContext)
}

// A click on a checklist box ticks it
function onPointerDown(e: PointerEvent) {
  const li = (e.target as HTMLElement).closest?.('li')
  if (!li || !li.parentElement?.closest('ul[data-check]') || !inEditor(li)) return
  if (e.clientX - li.getBoundingClientRect().left > 20 || e.button !== 0) return
  e.preventDefault()
  tick(li as HTMLElement, !inEditor(getSelection()?.anchorNode))
}

function onPaste(e: ClipboardEvent) {
  e.preventDefault()
  const text = e.clipboardData?.getData('text/plain')
  if (text) exec('insertText', text)
}
function onDrop(e: DragEvent) {
  e.preventDefault()
  const text = e.dataTransfer?.getData('text/plain')
  const at = (document as Document & { caretRangeFromPoint?: (x: number, y: number) => Range | null }).caretRangeFromPoint?.(e.clientX, e.clientY)
  if (!text) return
  if (at) {
    getSelection()?.removeAllRanges()
    getSelection()?.addRange(at)
  }
  exec('insertText', text)
}

// --- Context menu (right click, Shift F10 or the context menu key)
function openContext() {
  const s = getSelection()
  const rect = s?.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null
  const box = ed.value!.getBoundingClientRect()
  const x = rect && rect.height ? rect.left : box.left + 16
  const y = rect && rect.height ? rect.bottom : box.top + 16
  ed.value!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }))
}
function onContextOpen(open: boolean) {
  if (!open) setTimeout(() => {
    if (document.activeElement === document.body || !document.activeElement) run(() => {})
  }, 0)
}

// After a menu pick the caret goes back to the page, not to the menu's button
let picked = false
const pick = (fn: () => void) => () => {
  picked = true
  fn()
}
function onCloseAutoFocus(e: Event) {
  if (!picked) return
  picked = false
  e.preventDefault()
  run(() => {})
}
const menuContent = { align: 'start' as const, onCloseAutoFocus }

const sub = { content: 'as-vars as-menu-sub' }
const kbd = (shortcut: string) => ({ slot: 'kbd' as const, shortcut })
const contextItems = computed<ContextMenuItem[][]>(() => [
  [
    { label: 'Cut', icon: 'i-hugeicons-scissor-01', ...kbd('⌘X'), onSelect: pick(() => run(() => exec('cut'))) },
    { label: 'Copy', icon: 'i-hugeicons-copy-01', ...kbd('⌘C'), onSelect: pick(() => run(() => exec('copy'))) },
    { label: 'Paste', icon: 'i-hugeicons-clipboard-paste', ...kbd('⌘V'), onSelect: pick(paste) },
  ],
  [
    {
      label: 'Format',
      icon: 'i-hugeicons-text-font',
      ui: sub,
      children: [
        { label: 'Bold', icon: 'i-hugeicons-text-bold', ...kbd('⌘B'), onSelect: pick(() => mark('bold')) },
        { label: 'Italic', icon: 'i-hugeicons-text-italic', ...kbd('⌘I'), onSelect: pick(() => mark('italic')) },
        { label: 'Underline', icon: 'i-hugeicons-text-underline', ...kbd('⌘U'), onSelect: pick(() => mark('underline')) },
        { label: 'Strikethrough', icon: 'i-hugeicons-text-strikethrough', ...kbd('⇧⌘X'), onSelect: pick(() => mark('strikeThrough')) },
        { label: 'Inline code', icon: 'i-hugeicons-source-code', ...kbd('⌘E'), onSelect: pick(inlineCode) },
        { label: 'Clear formatting', icon: 'i-hugeicons-text-clear', onSelect: pick(clearFormat) },
      ],
    },
    {
      label: 'Turn into',
      icon: 'i-hugeicons-text-indent',
      ui: sub,
      children: [
        ...blockItems.value.map(i => ({ ...i, type: undefined, checked: undefined })),
        ...listItems.map(i => ({ ...i, slot: undefined })),
      ],
    },
  ],
  [
    { label: 'Link…', icon: 'i-hugeicons-link-04', ...kbd('⌘K'), onSelect: pick(() => setTimeout(() => run(openLink), 0)) },
    { label: 'Select all', icon: 'i-hugeicons-text-select', ...kbd('⌘A'), onSelect: pick(() => run(() => exec('selectAll'))) },
  ],
])
async function paste() {
  const text = await navigator.clipboard?.readText?.().catch(() => '')
  if (text) run(() => exec('insertText', text))
}
function clearFormat() {
  run(() => {
    exec('removeFormat')
    exec('unlink')
  })
  announce('Formatting cleared')
}

// --- Toolbar
const BLOCK_ICON: Record<Block, string> = { p: 'i-hugeicons-text', h1: 'i-hugeicons-heading-01', h2: 'i-hugeicons-heading-02', h3: 'i-hugeicons-heading-03', blockquote: 'i-hugeicons-quote-down' }
const blockItems = computed<DropdownMenuItem[]>(() => (Object.keys(BLOCK_LABEL) as Block[]).map(b => ({
  label: BLOCK_LABEL[b],
  icon: BLOCK_ICON[b],
  type: 'checkbox' as const,
  checked: block.value === b,
  onSelect: pick(() => setBlock(b)),
})))
const listItems: DropdownMenuItem[] = [
  { label: 'Bulleted list', icon: 'i-hugeicons-left-to-right-list-bullet', ...kbd('⇧⌘8'), onSelect: pick(() => list('ul')) },
  { label: 'Numbered list', icon: 'i-hugeicons-left-to-right-list-number', ...kbd('⇧⌘7'), onSelect: pick(() => list('ol')) },
  { label: 'Checklist', icon: 'i-hugeicons-check-list', ...kbd('⇧⌘9'), onSelect: pick(() => list('check')) },
]
const moreItems: DropdownMenuItem[][] = [
  listItems,
  [
    { label: 'Strikethrough', icon: 'i-hugeicons-text-strikethrough', ...kbd('⇧⌘X'), onSelect: pick(() => mark('strikeThrough')) },
    { label: 'Inline code', icon: 'i-hugeicons-source-code', ...kbd('⌘E'), onSelect: pick(inlineCode) },
  ],
  [{ label: 'Clear formatting', icon: 'i-hugeicons-text-clear', onSelect: pick(clearFormat) }],
]

const toolbar = useTemplateRef<HTMLElement>('toolbar')
const stop = ref(0)
function onToolbarKey(e: KeyboardEvent) {
  const tools = [...toolbar.value!.querySelectorAll<HTMLElement>('[data-tool]')]
  const i = tools.indexOf(e.target as HTMLElement)
  if (i < 0) return
  const to = e.key === 'ArrowRight' ? (i + 1) % tools.length
    : e.key === 'ArrowLeft' ? (i - 1 + tools.length) % tools.length
      : e.key === 'Home' ? 0
        : e.key === 'End' ? tools.length - 1
          : -1
  if (to < 0) return
  e.preventDefault()
  stop.value = to
  tools[to]!.focus()
}
const tab = (i: number) => (stop.value === i ? 0 : -1)
const tipSide = { side: 'bottom' as const, sideOffset: 4 }

// --- Outside changes (another artifact, or the stored copy) replace the body
watch(() => props.artifact.doc, (doc) => {
  if (!doc) return
  const next = docHtml(doc)
  if (next === html.value) return
  seed.value = next
  html.value = next
  edited.value = doc.html != null
  if (ed.value) ed.value.innerHTML = next
  history.value = [{ html: ed.value?.innerHTML ?? next, sel: null }]
  at.value = 0
})

const onSelection = () => readState()
onMounted(() => {
  document.execCommand('defaultParagraphSeparator', false, 'p')
  history.value = [{ html: ed.value!.innerHTML, sel: null }]
  document.addEventListener('selectionchange', onSelection)
  document.addEventListener('pointerdown', onOutside, true)
})
onBeforeUnmount(() => {
  clearTimeout(typing)
  document.removeEventListener('selectionchange', onSelection)
  document.removeEventListener('pointerdown', onOutside, true)
})

const tools = computed(() => [
  { label: 'Bold', icon: 'i-hugeicons-text-bold', shortcut: '⌘B', on: marks.value.bold, act: () => mark('bold') },
  { label: 'Italic', icon: 'i-hugeicons-text-italic', shortcut: '⌘I', on: marks.value.italic, act: () => mark('italic') },
  { label: 'Underline', icon: 'i-hugeicons-text-underline', shortcut: '⌘U', on: marks.value.underline, act: () => mark('underline') },
])
</script>

<!-- An artifact's document: a page you write in like Word -->
<template>
  <div class="asd text-[13px]/5">
    <div
      ref="toolbar"
      class="asd-bar sticky -top-4 z-[4] -mx-[18px] flex h-10 items-start gap-2 bg-(--as-card) px-3 pt-1 pb-2"
      role="toolbar"
      aria-label="Formatting"
      @keydown="onToolbarKey"
    >
      <span class="flex gap-0.5">
        <UTooltip text="Undo" :content="tipSide">
          <template #content>Undo <span class="asd-kbd">⌘Z</span></template>
          <button type="button" class="asd-tool" data-tool aria-label="Undo" :aria-disabled="at === 0 && !typing ? true : undefined" :tabindex="tab(0)" @mousedown.prevent @click="travel(-1)" @focus="stop = 0">
            <UIcon name="i-hugeicons-undo-02" class="size-4" />
          </button>
        </UTooltip>
        <UTooltip text="Redo" :content="tipSide">
          <template #content>Redo <span class="asd-kbd">⇧⌘Z</span></template>
          <button type="button" class="asd-tool" data-tool aria-label="Redo" :aria-disabled="at >= history.length - 1 ? true : undefined" :tabindex="tab(1)" @mousedown.prevent @click="travel(1)" @focus="stop = 1">
            <UIcon name="i-hugeicons-redo-02" class="size-4" />
          </button>
        </UTooltip>
      </span>
      <UDropdownMenu :items="blockItems" :content="menuContent" :ui="{ content: 'as-vars as-menu min-w-40' }">
        <button type="button" class="asd-tool asd-menu" data-tool aria-label="Block style" :tabindex="tab(2)" @mousedown.prevent @focus="stop = 2">
          <UIcon :name="BLOCK_ICON[block]" class="size-4" />
          <UIcon name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-faint)" />
        </button>
        <template #kbd-trailing="{ item }">
          <kbd class="asd-kbd">{{ (item as { shortcut?: string }).shortcut }}</kbd>
        </template>
      </UDropdownMenu>
      <span class="flex gap-0.5">
        <UTooltip v-for="(t, i) in tools" :key="t.label" :text="t.label" :content="tipSide">
          <template #content>{{ t.label }} <span class="asd-kbd">{{ t.shortcut }}</span></template>
          <button type="button" class="asd-tool" data-tool :aria-label="t.label" :aria-pressed="t.on" :tabindex="tab(3 + i)" @mousedown.prevent @click="t.act" @focus="stop = 3 + i">
            <UIcon :name="t.icon" class="size-4" />
          </button>
        </UTooltip>
        <span>
          <UTooltip text="Link" :content="tipSide" :disabled="linkOpen">
            <template #content>Link <span class="asd-kbd">⌘K</span></template>
            <button type="button" class="asd-tool" data-tool aria-label="Link" :aria-pressed="marks.link || linkOpen" :aria-expanded="linkOpen" :tabindex="tab(6)" @mousedown.prevent @click="linkOpen ? closeLink() : run(openLink)" @focus="stop = 6">
              <UIcon name="i-hugeicons-link-04" class="size-4" />
            </button>
          </UTooltip>
          <div v-if="linkOpen" ref="linkPop" class="asd-pop absolute top-[calc(100%-2px)] right-3 z-10 w-[280px] rounded-[10px] bg-(--as-card) p-1.5" role="dialog" aria-label="Link">
            <form class="flex items-center gap-1.5" @submit.prevent="applyLink">
              <input
                ref="linkInput"
                v-model="linkUrl"
                type="text"
                name="url"
                inputmode="url"
                spellcheck="false"
                placeholder="Paste or type a link"
                aria-label="Link address"
                class="h-7 min-w-0 flex-1 rounded-md px-2 text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-faint)"
                @keydown.esc.prevent="closeLink()"
              >
              <button type="submit" class="h-7 shrink-0 rounded-md bg-(--as-chip) px-2.5 text-[13px] font-medium text-(--as-ink) hover:bg-(--as-chip-hover)">
                Apply
              </button>
            </form>
          </div>
        </span>
      </span>
      <UDropdownMenu :items="moreItems" :content="menuContent" :ui="{ content: 'as-vars as-menu min-w-50' }">
        <button type="button" class="asd-tool asd-menu" data-tool aria-label="More formatting" :tabindex="tab(7)" @mousedown.prevent @focus="stop = 7">
          <UIcon name="i-hugeicons-more-horizontal" class="size-4" />
          <UIcon name="i-hugeicons-arrow-down-01" class="size-3 text-(--as-faint)" />
        </button>
        <template #kbd-trailing="{ item }">
          <kbd class="asd-kbd">{{ (item as { shortcut?: string }).shortcut }}</kbd>
        </template>
      </UDropdownMenu>
    </div>

    <UContextMenu :items="contextItems" :content="{ onCloseAutoFocus }" :ui="{ content: 'as-vars as-menu min-w-48' }" @update:open="onContextOpen">
      <div
        ref="ed"
        class="asd-ed pt-4 pb-3 text-(--as-text) outline-none"
        contenteditable="true"
        role="textbox"
        aria-multiline="true"
        :aria-label="`${name}, document`"
        aria-keyshortcuts="Meta+B Meta+I Meta+U Shift+Meta+X Meta+E Meta+K Shift+Meta+7 Shift+Meta+8 Shift+Meta+9 Meta+Enter"
        spellcheck="true"
        @input="onInput"
        @beforeinput="onBeforeInput"
        @keydown="onKey"
        @pointerdown="onPointerDown"
        @paste="onPaste"
        @drop="onDrop"
        @focus="readState"
        v-html="seed"
      />
      <template #kbd-trailing="{ item }">
        <kbd class="asd-kbd">{{ (item as { shortcut?: string }).shortcut }}</kbd>
      </template>
    </UContextMenu>

    <p class="asd-foot -mx-[18px] px-[18px] pt-2 text-xs/4 text-(--as-faint) tabular-nums">
      {{ counts.words }} {{ counts.words === 1 ? 'word' : 'words' }}<i aria-hidden="true" class="not-italic"> · </i>{{ counts.chars }} {{ counts.chars === 1 ? 'character' : 'characters' }}<template v-if="edited">
        <i aria-hidden="true" class="not-italic"> · </i>Edited
      </template>
    </p>
    <span class="sr-only" role="status" aria-live="polite">{{ status }}</span>
  </div>
</template>

<style>
.asd-bar {
  box-shadow: inset 0 -0.5px 0 0 var(--as-line);
}
.asd-tool {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-muted);
  transition: background-color 0.12s, color 0.12s;
}
.asd-tool.asd-menu {
  width: 40px;
  padding: 0 4px 0 6px;
}
.asd-tool:hover,
.asd-tool[aria-expanded="true"],
.asd-tool[data-state="open"] {
  background: var(--as-hover);
  color: var(--as-ink);
}
.asd-tool[aria-pressed="true"] {
  background: var(--as-chip);
  color: var(--as-ink);
}
.asd-tool:focus-visible {
  outline: 2px solid var(--as-focus);
  outline-offset: -1px;
}
.asd-pop {
  box-shadow: var(--as-shadow-card), 0 8px 24px -8px rgba(0, 0, 0, 0.2);
  animation: asd-pop-in 0.2s var(--as-ease);
}
.asd-pop input {
  box-shadow: var(--as-shadow-field);
}
.asd-kbd {
  font-family: inherit;
  font-size: 12px;
  color: var(--as-faint);
}
.asd .asd-ed:focus,
.asd .asd-ed:focus-visible {
  outline: none;
}
.asd-foot {
  box-shadow: inset 0 0.5px 0 0 var(--as-line);
}

.asd-ed {
  overflow-wrap: anywhere;
  caret-color: var(--as-ink);
}
.asd-ed h1 {
  margin: 0 0 8px;
  font-size: 18px;
  line-height: 26px;
  font-weight: 500;
  color: var(--as-ink);
}
.asd-ed h2 {
  margin: 18px 0 6px;
  font-size: 15px;
  line-height: 22px;
  font-weight: 500;
  color: var(--as-ink);
}
.asd-ed h3 {
  margin: 14px 0 4px;
  font-weight: 500;
  color: var(--as-ink);
}
.asd-ed :is(h1, h2, h3):first-child {
  margin-top: 0;
}
.asd-ed :is(p, div, blockquote, ul, ol) {
  margin: 0 0 10px;
}
.asd-ed blockquote {
  padding-left: 12px;
  box-shadow: inset 2px 0 0 0 var(--as-line-strong);
  color: var(--as-muted);
}
.asd-ed :is(ul, ol) {
  padding-left: 20px;
  list-style: disc;
}
.asd-ed ol {
  list-style: decimal;
}
.asd-ed :is(ul, ol) :is(ul, ol) {
  margin: 2px 0 0;
}
.asd-ed li {
  margin: 2px 0;
  padding-left: 2px;
}
.asd-ed li::marker {
  color: var(--as-faint);
}
.asd-ed :is(b, strong) {
  font-weight: 600;
  color: var(--as-ink);
}
.asd-ed a {
  color: var(--as-ink);
  text-decoration: underline;
  text-decoration-color: var(--as-line-strong);
  text-underline-offset: 2px;
}
.asd-ed code {
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--as-chip);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: var(--as-ink);
}

/* Checklist: a 14px box drawn before each item; ticked items fade and strike through */
.asd-ed ul[data-check],
.asd-ed ul[data-check] ul {
  padding-left: 0;
  list-style: none;
}
.asd-ed [data-check] li {
  position: relative;
  padding-left: 24px;
}
.asd-ed [data-check] li::before {
  content: "";
  position: absolute;
  left: 1px;
  top: 3px;
  width: 14px;
  height: 14px;
  border-radius: 4px;
  background: var(--as-card);
  box-shadow: inset 0 0 0 1px var(--as-line-strong), 0 0.5px 1px 0 rgba(0, 0, 0, 0.06);
  transition: background-color 0.12s, box-shadow 0.12s;
}
.asd-ed [data-check] li[data-done] {
  color: var(--as-muted);
  text-decoration: line-through;
  text-decoration-color: var(--as-faint);
}
.asd-ed [data-check] li[data-done]::before {
  background: var(--as-ink);
  box-shadow: none;
}
.asd-ed [data-check] li[data-done]::after {
  content: "";
  position: absolute;
  left: 6px;
  top: 6px;
  width: 3.5px;
  height: 6.5px;
  border: solid var(--as-card);
  border-width: 0 1px 1px 0;
  transform: rotate(45deg);
  box-sizing: content-box;
}
@keyframes asd-pop-in {
  from { opacity: 0; transform: translateY(-4px) scale(0.98); }
}
@media (prefers-reduced-motion: reduce) {
  .asd-pop { animation: none; }
  .asd-ed [data-check] li::before { transition: none; }
}
</style>
