<script lang="ts">
export type MailTone = 'purple' | 'pink' | 'blue' | 'green' | 'orange' | 'gray'

/** A piece of a line: text, a {variable} pill or a link chip */
export type MailSegment =
  | string
  | { variable: string, tone?: MailTone }
  | { chip: string, icon?: string, href?: string }

export interface MailPerson {
  id: string
  name: string
  email?: string
  avatar?: string
}

export interface MailModel {
  name: string
  /** Iconify name */
  logo?: string
}

export interface MailAgent {
  /** Seeds the pixel mark */
  id: string
  name: string
  color?: string
}

export interface MailDraft {
  subject: string
  text: string
  to: MailPerson[]
  model?: MailModel
  files: File[]
}

type Token = { line: number, seg: number, char?: number } | { line: number, end: true }

const ADD_W = 320
const isVar = (s: MailSegment): s is { variable: string, tone?: MailTone } => typeof s !== 'string' && 'variable' in s
const isChip = (s: MailSegment): s is { chip: string, icon?: string, href?: string } => typeof s !== 'string' && 'chip' in s
const initial = (name: string) => name.trim().charAt(0).toUpperCase()
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import MailPixelMark from './MailPixelMark.vue'

const props = withDefaults(defineProps<{
  /** The message, one array per line; [] is an empty line */
  lines: MailSegment[][]
  subject?: string
  from?: MailPerson
  /** The people it goes to at first */
  to?: MailPerson[]
  /** People to pick from in the Add dialog */
  contacts?: MailPerson[]
  /** While true the agent writes the subject and the lines in; turning it on again starts over */
  writing?: boolean
  /** Milliseconds per letter */
  speed?: number
  agent?: MailAgent
  /** What the agent does while it writes */
  activity?: string
  model?: MailModel
  models?: MailModel[]
  /** Makes Draft with AI ask first: Enter hands over what was typed */
  onPrompt?: (prompt: string) => void
  promptPlaceholder?: string
}>(), {
  subject: '',
  to: () => [],
  contacts: () => [],
  speed: 26,
  agent: () => ({ id: 'writer', name: 'Writer' }),
  activity: 'Writing…',
  promptPlaceholder: 'What should it say?',
})

const emit = defineEmits<{
  'written': []
  'model-change': [model: MailModel]
  'draft': []
  'change': [value: { subject: string, text: string }]
  'recipients-change': [to: MailPerson[]]
  'attach': [files: File[]]
  'send': [mail: MailDraft]
  'discard': []
}>()

const uid = useId()
const root = useTemplateRef<HTMLElement>('root')

// ——— Writing ———
type Phase = 'done' | 'fading' | 'subject' | 'body'
const phase = ref<Phase>(props.writing ? 'subject' : 'done')
const typedSubject = ref(props.writing ? '' : props.subject)
const step = ref(0)
const busy = computed(() => phase.value !== 'done')
const reduced = ref(false)

const tokens = computed(() => {
  const list: Token[] = []
  props.lines.forEach((line, l) => {
    line.forEach((seg, s) => {
      if (typeof seg === 'string') for (let c = 0; c < seg.length; c++) list.push({ line: l, seg: s, char: c + 1 })
      else list.push({ line: l, seg: s })
    })
    list.push({ line: l, end: true })
  })
  return list
})

// What is on each row so far
const rows = computed(() => {
  const out = props.lines.map(() => [] as MailSegment[])
  if (phase.value === 'subject') return out.map(segs => ({ segs, caret: false }))
  const upto = phase.value === 'body' ? step.value : tokens.value.length
  let caret = -1
  for (let k = 0; k < upto; k++) {
    const t = tokens.value[k]!
    caret = t.line + ('end' in t ? 1 : 0)
    if ('end' in t) continue
    const seg = props.lines[t.line]![t.seg]!
    const row = out[t.line]!
    if (typeof seg === 'string') {
      if (t.char === 1) row.push('')
      row[row.length - 1] = seg.slice(0, t.char)
    }
    else row.push(seg)
  }
  return out.map((segs, l) => ({ segs, caret: phase.value === 'body' && l === Math.max(0, Math.min(caret, props.lines.length - 1)) }))
})

let timer: ReturnType<typeof setTimeout> | undefined
// Time-based, so a slow or throttled timer catches up instead of stretching the draft
let due = 0
function advance(): number | null {
  if (phase.value === 'subject') {
    if (typedSubject.value.length < props.subject.length) {
      typedSubject.value = props.subject.slice(0, typedSubject.value.length + 1)
      return props.speed
    }
    phase.value = 'body'
    step.value = 0
    return props.speed * 6
  }
  if (phase.value !== 'body') return null
  if (step.value >= tokens.value.length) {
    finish()
    return null
  }
  const t = tokens.value[step.value]!
  step.value++
  const pill = !('end' in t) && t.char === undefined
  return props.speed + (pill ? 220 : 'end' in t ? 180 : 0)
}
function tick() {
  const now = performance.now()
  while (now >= due) {
    const wait = advance()
    if (wait === null) return
    due += wait
  }
  timer = setTimeout(tick, due - now)
}

function start() {
  clearTimeout(timer)
  if (reduced.value) return finish()
  const wasDone = phase.value === 'done' && (typedSubject.value || editorText())
  const go = () => {
    typedSubject.value = ''
    step.value = 0
    phase.value = 'subject'
    due = performance.now() + props.speed
    timer = setTimeout(tick, props.speed)
  }
  if (wasDone) {
    phase.value = 'fading'
    timer = setTimeout(go, 300)
  }
  else go()
}

function finish() {
  clearTimeout(timer)
  const was = phase.value
  typedSubject.value = props.subject
  phase.value = 'done'
  nextTick(fillEditor)
  if (was !== 'done' || reduced.value) emit('written')
}

watch(() => props.writing, (on) => {
  if (on) start()
  else if (phase.value !== 'done') finish()
})
watch(() => [props.lines, props.subject], () => {
  if (phase.value === 'done') {
    typedSubject.value = props.subject
    fillEditor()
  }
}, { deep: true })

// ——— The editable message, filled by hand so typing in it is never re-rendered away ———
const editor = useTemplateRef<HTMLElement>('editor')
const subjectText = ref(props.subject)
watch(typedSubject, (v) => { subjectText.value = v })

function pill(seg: MailSegment) {
  if (isVar(seg)) {
    const el = document.createElement('span')
    el.className = 'mcp-var'
    el.dataset.tone = seg.tone ?? 'purple'
    el.dataset.text = `{${seg.variable}}`
    el.title = seg.variable
    el.contentEditable = 'false'
    el.innerHTML = '<i aria-hidden="true">{</i><span class="mcp-var-text"></span><i aria-hidden="true">}</i>'
    el.querySelector('.mcp-var-text')!.textContent = seg.variable
    return el
  }
  return null
}

function fillEditor() {
  const ed = editor.value
  if (!ed) return
  ed.textContent = ''
  for (const line of props.lines) {
    const div = document.createElement('div')
    if (!line.length) div.appendChild(document.createElement('br'))
    for (const seg of line) {
      if (typeof seg === 'string') {
        const span = document.createElement('span')
        span.textContent = seg
        div.appendChild(span)
      }
      else if (isVar(seg)) div.appendChild(pill(seg)!)
      else {
        // Link chips are copied from the rendered template chip, so the icon comes along
        const proto = root.value?.querySelector<HTMLElement>(`[data-chip-proto="${CSS.escape(seg.chip)}"]`)
        const el = (proto?.cloneNode(true) as HTMLElement | undefined) ?? document.createElement('span')
        el.removeAttribute('data-chip-proto')
        el.removeAttribute('hidden')
        el.contentEditable = 'false'
        div.appendChild(el)
      }
    }
    ed.appendChild(div)
  }
}

function editorText() {
  const ed = editor.value
  if (!ed) return ''
  const read = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? ''
    if (!(n instanceof HTMLElement)) return ''
    if (n.dataset.text) return n.dataset.text
    if (n.tagName === 'BR') return ''
    return [...n.childNodes].map(read).join('')
  }
  return [...ed.childNodes].map(read).join('\n')
}

function onEdit() {
  emit('change', { subject: subjectText.value, text: editorText() })
}

// ——— People ———
const people = ref<MailPerson[]>([...props.to])
watch(() => props.to, (v) => { people.value = [...v] })
function setPeople(next: MailPerson[]) {
  people.value = next
  emit('recipients-change', next)
}
function remove(p: MailPerson) {
  setPeople(people.value.filter(x => x.id !== p.id))
  if (openCard.value === p.id) openCard.value = null
}

const openCard = ref<string | null>(null)
function toggleCard(id: string) {
  openCard.value = openCard.value === id ? null : id
  addOpen.value = false
  menuOpen.value = false
}
const copied = ref(false)
async function copy(text?: string) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1200)
  }
  catch {}
}

// The To line stays one line: who doesn't fit goes into a "+N" chip
const chipsEl = useTemplateRef<HTMLElement>('chips')
const measureEl = useTemplateRef<HTMLElement>('measure')
const fit = ref(Infinity)
function layout() {
  const box = chipsEl.value
  const m = measureEl.value
  if (!box || !m) return
  const widths = [...m.querySelectorAll<HTMLElement>('[data-w]')].map(e => e.offsetWidth)
  const stack = m.querySelector<HTMLElement>('[data-stack-w]')?.offsetWidth ?? 80
  const add = box.querySelector<HTMLElement>('.mcp-add')?.offsetWidth ?? 60
  const gap = 6
  const avail = box.clientWidth - add - gap
  const total = widths.reduce((a, w) => a + w + gap, 0)
  if (total <= avail) {
    fit.value = Infinity
    return
  }
  let used = stack + gap
  let k = 0
  while (k < widths.length && used + widths[k]! + gap <= avail) used += widths[k++]! + gap
  fit.value = k
}
const shownPeople = computed(() => people.value.slice(0, fit.value))
const hiddenPeople = computed(() => people.value.slice(fit.value))
watch(people, () => nextTick(layout), { deep: true })

// ——— Add dialog ———
const addOpen = ref(false)
const addBtn = useTemplateRef<HTMLElement>('addBtn')
const searchEl = useTemplateRef<HTMLInputElement>('search')
const query = ref('')
const active = ref(0)
const addPos = ref({ top: 0, left: 0, width: ADD_W })
const picks = computed(() => {
  const q = query.value.trim().toLowerCase()
  return props.contacts.filter(c => !q || c.name.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q))
})
const picked = (c: MailPerson) => people.value.some(p => p.id === c.id)

function openAdd() {
  const sec = root.value
  const btn = addBtn.value
  if (!sec || !btn) return
  const s = sec.getBoundingClientRect()
  const b = btn.getBoundingClientRect()
  const width = Math.min(ADD_W, s.width - 24)
  addPos.value = { top: b.bottom - s.top + 8, left: Math.max(12, Math.min(b.left - s.left, s.width - width - 12)), width }
  query.value = ''
  active.value = 0
  openCard.value = null
  menuOpen.value = false
  addOpen.value = true
  nextTick(() => searchEl.value?.focus())
}
function closeAdd(focus = true) {
  addOpen.value = false
  if (focus) nextTick(() => addBtn.value?.focus())
}
function togglePick(c: MailPerson) {
  setPeople(picked(c) ? people.value.filter(p => p.id !== c.id) : [...people.value, c])
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const n = picks.value.length
    if (n) active.value = (active.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    const typed = query.value.split(',').map(s => s.trim()).filter(s => s.includes('@'))
    if (typed.length) {
      const fresh = typed.filter(m => !people.value.some(p => p.email === m || p.id === m)).map(m => ({ id: m, name: m, email: m }))
      if (fresh.length) setPeople([...people.value, ...fresh])
      closeAdd()
    }
    else if (picks.value[active.value]) togglePick(picks.value[active.value]!)
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    closeAdd()
  }
}
watch(query, () => { active.value = 0 })

// ——— Model menu ———
const current = ref<MailModel | undefined>(props.model)
watch(() => props.model, (m) => { current.value = m })
const menuOpen = ref(false)
const modelBtn = useTemplateRef<HTMLElement>('modelBtn')
const menuEl = useTemplateRef<HTMLElement>('menu')
const hasMenu = computed(() => (props.models?.length ?? 0) > 1)
function focusItem(i: number) {
  const items = [...(menuEl.value?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
  items[(i + items.length) % items.length]?.focus()
}
function openMenu() {
  if (!hasMenu.value) return
  if (menuOpen.value) return closeMenu()
  addOpen.value = false
  openCard.value = null
  menuOpen.value = true
  nextTick(() => focusItem(Math.max(0, props.models!.findIndex(m => m.name === current.value?.name))))
}
function closeMenu(focus = true) {
  menuOpen.value = false
  if (focus) nextTick(() => modelBtn.value?.focus())
}
function pickModel(m: MailModel) {
  current.value = m
  emit('model-change', m)
  closeMenu()
}
function onMenuKey(e: KeyboardEvent) {
  const items = [...(menuEl.value?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])]
  const i = items.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') { e.preventDefault(); focusItem(i + 1) }
  else if (e.key === 'ArrowUp') { e.preventDefault(); focusItem(i - 1) }
  else if (e.key === 'Home') { e.preventDefault(); focusItem(0) }
  else if (e.key === 'End') { e.preventDefault(); focusItem(-1) }
  else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu() }
}

// ——— Prompt, files, send ———
const askOpen = ref(false)
const ask = ref('')
const askEl = useTemplateRef<HTMLInputElement>('askInput')
const draftBtn = useTemplateRef<HTMLElement>('draftBtn')
function onDraft() {
  if (props.onPrompt) {
    askOpen.value = !askOpen.value
    if (askOpen.value) nextTick(() => askEl.value?.focus())
    return
  }
  emit('draft')
}
function onAskKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) {
    e.preventDefault()
    const v = ask.value.trim()
    if (!v) return
    props.onPrompt?.(v)
    ask.value = ''
    askOpen.value = false
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    askOpen.value = false
    nextTick(() => draftBtn.value?.focus())
  }
}

const files = ref<File[]>([])
const fileEl = useTemplateRef<HTMLInputElement>('file')
function onFiles(e: Event) {
  const input = e.target as HTMLInputElement
  const list = [...(input.files ?? [])]
  input.value = ''
  if (!list.length) return
  files.value = [...files.value, ...list]
  emit('attach', list)
}

function send() {
  if (busy.value) return
  emit('send', { subject: subjectText.value, text: editorText(), to: people.value, model: current.value, files: files.value })
}
function discard() {
  if (busy.value) return
  subjectText.value = ''
  if (editor.value) editor.value.textContent = ''
  files.value = []
  emit('discard')
  emit('change', { subject: '', text: '' })
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    send()
  }
  else if (e.key === 'Escape' && openCard.value) {
    openCard.value = null
  }
}

// Clicks outside close the floating parts
function onDocDown(e: PointerEvent) {
  const t = e.target as HTMLElement
  if (openCard.value && !t.closest('.mcp-person, .mcp-card')) openCard.value = null
  if (addOpen.value && !t.closest('.mcp-dialog, .mcp-add')) closeAdd(false)
  if (menuOpen.value && !t.closest('.mcp-menu, [data-model]')) closeMenu(false)
}

let ro: ResizeObserver | undefined
let mq: MediaQueryList | undefined
const onMq = () => { reduced.value = !!mq?.matches }
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  document.addEventListener('pointerdown', onDocDown)
  layout()
  ro = new ResizeObserver(layout)
  if (chipsEl.value) ro.observe(chipsEl.value)
  if (props.writing) start()
  else finish()
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  ro?.disconnect()
  mq?.removeEventListener('change', onMq)
  document.removeEventListener('pointerdown', onDocDown)
})

const chipSegs = computed(() => props.lines.flat().filter(isChip))
</script>

<template>
  <section
    ref="root"
    class="mcp"
    aria-label="Compose email"
    :style="agent.color ? { '--mcp-agent': agent.color } : undefined"
    @keydown="onKey"
  >
    <!-- Link chips, rendered once so the editor can copy them -->
    <template v-for="c in chipSegs" :key="c.chip">
      <component :is="c.href ? 'a' : 'span'" :href="c.href" target="_blank" rel="noopener" class="mcp-link" :data-text="c.chip" :title="c.chip" :data-chip-proto="c.chip" hidden>
        <span class="mcp-logo" aria-hidden="true"><UIcon :name="c.icon ?? 'i-hugeicons-link-01'" /></span>
        <span class="mcp-link-text">{{ c.chip }}</span>
      </component>
    </template>

    <div class="mcp-fields">
      <div v-if="from" class="mcp-field">
        <span class="mcp-label">From</span>
        <div class="mcp-chips">
          <span class="mcp-person">
            <button type="button" class="mcp-chip" :aria-expanded="openCard === `from-${from.id}`" aria-haspopup="dialog" :title="from.name" @click="toggleCard(`from-${from.id}`)">
              <span class="mcp-face" aria-hidden="true"><img v-if="from.avatar" :src="from.avatar" alt=""><template v-else>{{ initial(from.name) }}</template></span>
              <span class="mcp-who" dir="auto">{{ from.name }}</span>
            </button>
            <span v-if="openCard === `from-${from.id}`" class="mcp-card" role="dialog" :aria-label="from.name">
              <span class="mcp-face" aria-hidden="true"><img v-if="from.avatar" :src="from.avatar" alt=""><template v-else>{{ initial(from.name) }}</template></span>
              <span class="mcp-card-who">
                <span class="mcp-card-name" dir="auto">{{ from.name }}</span>
                <span v-if="from.email" class="mcp-card-mail">
                  <span class="mcp-who" dir="ltr">{{ from.email }}</span>
                  <button type="button" class="mcp-copy" :aria-label="copied ? 'Copied' : 'Copy email'" :title="copied ? 'Copied' : 'Copy email'" @click="copy(from.email)">
                    <UIcon :name="copied ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" />
                  </button>
                </span>
              </span>
            </span>
          </span>
        </div>
      </div>
      <div class="mcp-field">
        <span :id="`${uid}-to`" class="mcp-label">To</span>
        <div ref="chips" class="mcp-chips" data-one="" role="group" :aria-labelledby="`${uid}-to`">
          <span ref="measure" class="mcp-measure" aria-hidden="true">
            <span v-for="p in people" :key="p.id" class="mcp-chip" data-w="">
              <span class="mcp-face"><img v-if="p.avatar" :src="p.avatar" alt=""><template v-else>{{ initial(p.name) }}</template></span>
              <span class="mcp-who">{{ p.name }}</span>
            </span>
            <span class="mcp-chip" data-stack="" data-stack-w="">
              <span class="mcp-faces"><span class="mcp-face">A</span><span class="mcp-face">B</span><span class="mcp-face">C</span></span>
              <span class="mcp-who">+{{ Math.max(9, people.length) }}</span>
            </span>
          </span>

          <span v-for="p in shownPeople" :key="p.id" class="mcp-person" data-removable="">
            <button type="button" class="mcp-chip" :aria-expanded="openCard === p.id" aria-haspopup="dialog" :title="p.name" @click="toggleCard(p.id)">
              <span class="mcp-face" aria-hidden="true"><img v-if="p.avatar" :src="p.avatar" alt=""><template v-else>{{ initial(p.name) }}</template></span>
              <span class="mcp-who" dir="auto">{{ p.name }}</span>
            </button>
            <button type="button" class="mcp-unchip" :aria-label="`Remove ${p.name}`" @click="remove(p)">
              <UIcon name="i-lucide-x" />
            </button>
            <span v-if="openCard === p.id" class="mcp-card" role="dialog" :aria-label="p.name">
              <span class="mcp-face" aria-hidden="true"><img v-if="p.avatar" :src="p.avatar" alt=""><template v-else>{{ initial(p.name) }}</template></span>
              <span class="mcp-card-who">
                <span class="mcp-card-name" dir="auto">{{ p.name }}</span>
                <span v-if="p.email" class="mcp-card-mail">
                  <span class="mcp-who" dir="ltr">{{ p.email }}</span>
                  <button type="button" class="mcp-copy" :aria-label="copied ? 'Copied' : 'Copy email'" :title="copied ? 'Copied' : 'Copy email'" @click="copy(p.email)">
                    <UIcon :name="copied ? 'i-hugeicons-tick-02' : 'i-hugeicons-copy-01'" />
                  </button>
                </span>
              </span>
            </span>
          </span>

          <span v-if="hiddenPeople.length" class="mcp-person">
            <button
              type="button"
              class="mcp-chip"
              data-stack=""
              :aria-expanded="openCard === '+more'"
              aria-haspopup="dialog"
              :aria-label="`${hiddenPeople.length} more: ${hiddenPeople.map(p => p.name).join(', ')}`"
              @click="toggleCard('+more')"
            >
              <span class="mcp-faces" aria-hidden="true">
                <span v-for="p in hiddenPeople.slice(0, 3)" :key="p.id" class="mcp-face"><img v-if="p.avatar" :src="p.avatar" alt=""><template v-else>{{ initial(p.name) }}</template></span>
              </span>
              <span class="mcp-who">+{{ hiddenPeople.length }}</span>
            </button>
            <span v-if="openCard === '+more'" class="mcp-card mcp-card-list" role="dialog" aria-label="More recipients">
              <span v-for="p in hiddenPeople" :key="p.id" class="mcp-card-row">
                <span class="mcp-face" aria-hidden="true"><img v-if="p.avatar" :src="p.avatar" alt=""><template v-else>{{ initial(p.name) }}</template></span>
                <span class="mcp-card-who">
                  <span class="mcp-card-name" dir="auto">{{ p.name }}</span>
                  <span v-if="p.email" class="mcp-card-mail"><span class="mcp-who" dir="ltr">{{ p.email }}</span></span>
                </span>
                <button type="button" class="mcp-copy" :aria-label="`Remove ${p.name}`" @click="remove(p)"><UIcon name="i-lucide-x" /></button>
              </span>
            </span>
          </span>

          <button ref="addBtn" type="button" class="mcp-add" aria-haspopup="dialog" :aria-expanded="addOpen" @click="addOpen ? closeAdd() : openAdd()">
            <UIcon name="i-hugeicons-user-add-01" class="size-3.5" />Add
          </button>
        </div>
      </div>
    </div>

    <div class="mcp-subject">
      <label class="mcp-label" :for="`${uid}-subject`">Subject</label>
      <div v-if="busy" class="mcp-row" :data-fading="phase === 'fading' || undefined" dir="auto" aria-hidden="true">
        <span>{{ typedSubject }}</span><span v-if="phase === 'subject'" class="mcp-caret" />
      </div>
      <input
        v-else
        :id="`${uid}-subject`"
        v-model="subjectText"
        class="mcp-subject-input"
        dir="auto"
        @input="onEdit"
      >
    </div>

    <div class="mcp-body" :aria-busy="busy || undefined" :style="{ '--mcp-rows': Math.max(lines.length, 1) }">
      <div v-if="busy" role="document" aria-label="Message" :data-fading="phase === 'fading' || undefined" class="mcp-rows">
        <div v-for="(row, l) in rows" :key="l" class="mcp-row">
          <template v-for="(seg, s) in row.segs" :key="s">
            <span v-if="typeof seg === 'string'">{{ seg }}</span>
            <span v-else-if="'variable' in seg" class="mcp-var" :data-tone="seg.tone ?? 'purple'" :title="seg.variable"><i aria-hidden="true">{</i><span class="mcp-var-text">{{ seg.variable }}</span><i aria-hidden="true">}</i></span>
            <span v-else class="mcp-link" :title="seg.chip">
              <span class="mcp-logo" aria-hidden="true"><UIcon :name="seg.icon ?? 'i-hugeicons-link-01'" /></span>
              <span class="mcp-link-text">{{ seg.chip }}</span>
            </span>
          </template><span v-if="row.caret" class="mcp-caret" />
        </div>
      </div>
      <div
        v-show="!busy"
        ref="editor"
        class="mcp-edit"
        contenteditable="true"
        role="textbox"
        aria-multiline="true"
        aria-label="Message"
        spellcheck="true"
        @input="onEdit"
      />
    </div>

    <div v-if="files.length" class="mcp-files">
      <span v-for="(f, i) in files" :key="`${f.name}-${i}`" class="mcp-file">
        <UIcon name="i-hugeicons-file-01" class="size-3.5 shrink-0" />
        <span class="mcp-who">{{ f.name }}</span>
        <button type="button" class="mcp-copy" :aria-label="`Remove ${f.name}`" @click="files = files.filter((_, k) => k !== i)"><UIcon name="i-lucide-x" /></button>
      </span>
    </div>

    <div v-if="askOpen" class="mcp-ask">
      <MailPixelMark :id="agent.id" />
      <input
        ref="askInput"
        v-model="ask"
        class="mcp-ask-input"
        :placeholder="promptPlaceholder"
        :aria-label="promptPlaceholder"
        @keydown="onAskKey"
      >
      <span class="mcp-kbd" aria-hidden="true">↵</span>
    </div>

    <div class="mcp-foot">
      <button type="button" class="mcp-icon" aria-label="Attach a file" @click="fileEl?.click()">
        <UIcon name="i-hugeicons-attachment" class="size-4" />
      </button>
      <input ref="file" type="file" multiple hidden tabindex="-1" @change="onFiles">
      <div class="mcp-group" role="group" aria-label="AI">
        <span v-if="busy" class="mcp-seg" data-busy="" role="status" :title="agent.name" :style="{ '--mcp-c': agent.color }">
          <MailPixelMark :id="agent.id" busy />
          <span class="mcp-activity">{{ activity }}</span>
          <span class="mcp-sr"> – {{ agent.name }}</span>
        </span>
        <button v-else ref="draftBtn" type="button" class="mcp-seg" :title="agent.name" :aria-expanded="onPrompt ? askOpen : undefined" @click="onDraft">
          <MailPixelMark :id="agent.id" />
          <span>Draft with AI</span>
        </button>
        <button
          v-if="current"
          ref="modelBtn"
          type="button"
          class="mcp-seg"
          data-model=""
          :title="current.name"
          :aria-haspopup="hasMenu ? 'menu' : undefined"
          :aria-expanded="hasMenu ? menuOpen : undefined"
          :aria-label="`Model: ${current.name}`"
          @click="openMenu"
        >
          <span class="mcp-logo" aria-hidden="true"><UIcon v-if="current.logo" :name="current.logo" /></span>
          <UIcon v-if="hasMenu" name="i-hugeicons-arrow-down-01" class="mcp-chev" />
        </button>
        <div v-if="menuOpen" ref="menu" class="mcp-menu" role="menu" aria-label="Model" @keydown="onMenuKey">
          <button
            v-for="m in models"
            :key="m.name"
            type="button"
            role="menuitemradio"
            :aria-checked="m.name === current?.name"
            class="mcp-option"
            @click="pickModel(m)"
          >
            <span class="mcp-logo" aria-hidden="true"><UIcon v-if="m.logo" :name="m.logo" /></span>
            <span class="mcp-who">{{ m.name }}</span>
            <UIcon v-if="m.name === current?.name" name="i-hugeicons-tick-02" class="mcp-check" />
          </button>
        </div>
      </div>
      <span class="mcp-gap" />
      <button type="button" class="mcp-ghost" :disabled="busy" @click="discard">Discard</button>
      <button type="button" class="mcp-send" aria-label="Send" :disabled="busy" @click="send">
        <UIcon name="i-lucide-send" class="size-4" />
        <span class="mcp-send-text">Send</span>
      </button>
    </div>

    <div
      v-if="addOpen"
      class="mcp-dialog"
      role="dialog"
      aria-modal="true"
      aria-label="Add people"
      :style="{ top: `${addPos.top}px`, left: `${addPos.left}px`, width: `${addPos.width}px` }"
    >
      <div class="mcp-search">
        <UIcon name="i-hugeicons-user" class="size-3.5 shrink-0" />
        <input
          ref="search"
          v-model="query"
          class="mcp-search-input"
          placeholder="Type emails or search"
          aria-label="Email or name"
          role="combobox"
          aria-expanded="true"
          :aria-controls="`${uid}-people`"
          :aria-activedescendant="picks.length ? `${uid}-p-${active}` : undefined"
          @keydown="onSearchKey"
        >
        <button type="button" class="mcp-x" aria-label="Close" @click="closeAdd()"><UIcon name="i-lucide-x" /></button>
      </div>
      <div :id="`${uid}-people`" class="mcp-picks" role="listbox" aria-label="People" aria-multiselectable="true">
        <div
          v-for="(c, i) in picks"
          :id="`${uid}-p-${i}`"
          :key="c.id"
          role="option"
          :aria-selected="picked(c)"
          class="mcp-pick"
          :data-active="i === active || undefined"
          @pointermove="active = i"
          @click="togglePick(c)"
        >
          <span class="mcp-face" aria-hidden="true"><img v-if="c.avatar" :src="c.avatar" alt=""><template v-else>{{ initial(c.name) }}</template></span>
          <span class="mcp-pick-who">
            <span class="mcp-who" dir="auto">{{ c.name }}</span>
            <span v-if="c.email" class="mcp-pick-sub" dir="ltr">{{ c.email }}</span>
          </span>
          <UIcon v-if="picked(c)" name="i-hugeicons-tick-02" class="mcp-check" />
        </div>
        <p v-if="!picks.length" class="mcp-empty">{{ query.includes('@') ? 'Press Enter to add' : 'No one found' }}</p>
      </div>
      <div class="mcp-dialog-foot">
        <span class="mcp-count">{{ people.length }} {{ people.length === 1 ? 'recipient' : 'recipients' }}</span>
        <button type="button" class="mcp-send" @click="closeAdd()">Done</button>
      </div>
    </div>
  </section>
</template>

<style>
.mcp {
  --mcp-bg: #fff;
  --mcp-fg: rgba(0, 0, 0, 0.88);
  --mcp-strong: #000;
  --mcp-soft: rgba(0, 0, 0, 0.61);
  --mcp-muted: rgba(0, 0, 0, 0.45);
  --mcp-icon: rgba(0, 0, 0, 0.447);
  --mcp-line: rgba(0, 0, 0, 0.06);
  --mcp-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --mcp-chip: #f2f2f2;
  --mcp-chip-hover: #ebebeb;
  --mcp-face: rgba(0, 0, 0, 0.06);
  --mcp-hover: rgba(0, 0, 0, 0.04);
  --mcp-group: #fff;
  --mcp-pop: #fff;
  --mcp-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 2px 4px -2px rgba(0, 0, 0, 0.06), 0 10px 24px -8px rgba(0, 0, 0, 0.14);
  --mcp-pick: rgba(0, 0, 0, 0.03);
  --mcp-send-bg: rgba(0, 0, 0, 0.88);
  --mcp-send-fg: #fcfcfc;
  --mcp-caret: rgba(0, 96, 226, 0.765);
  --mcp-agent: rgba(0, 96, 226, 0.78);
  --mcp-purple: #5e3ee0;
  --mcp-pink: #dd0674;
  --mcp-blue: #0b6fde;
  --mcp-green: #0f8a4a;
  --mcp-orange: #c2560c;
  --mcp-gray: rgba(0, 0, 0, 0.61);
  --mcp-tint: 8%;
  position: relative;
  width: 100%;
  max-width: 560px;
  margin-inline: auto;
  container-type: inline-size;
  border-radius: 10px;
  background: var(--mcp-bg);
  box-shadow: var(--mcp-shadow);
  font-family: Inter, InterVariable, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: var(--mcp-fg);
}
.dark .mcp {
  --mcp-bg: #1c1c1e;
  --mcp-fg: rgba(255, 255, 255, 0.9);
  --mcp-strong: #fff;
  --mcp-soft: rgba(255, 255, 255, 0.62);
  --mcp-muted: rgba(255, 255, 255, 0.46);
  --mcp-icon: rgba(255, 255, 255, 0.5);
  --mcp-line: rgba(255, 255, 255, 0.08);
  --mcp-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --mcp-chip: #2e2e30;
  --mcp-chip-hover: #363639;
  --mcp-face: rgba(255, 255, 255, 0.08);
  --mcp-hover: rgba(255, 255, 255, 0.06);
  --mcp-group: #28282b;
  --mcp-pop: #232326;
  --mcp-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 2px 4px -2px rgba(0, 0, 0, 0.4), 0 10px 24px -8px rgba(0, 0, 0, 0.55);
  --mcp-pick: rgba(255, 255, 255, 0.05);
  --mcp-send-bg: rgba(255, 255, 255, 0.92);
  --mcp-send-fg: #111113;
  --mcp-caret: #6cb6ff;
  --mcp-agent: rgba(77, 141, 255, 0.85);
  --mcp-purple: #a78bfa;
  --mcp-pink: #f472b6;
  --mcp-blue: #60a5fa;
  --mcp-green: #4ade80;
  --mcp-orange: #fb923c;
  --mcp-gray: rgba(255, 255, 255, 0.62);
  --mcp-tint: 14%;
}
.mcp button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; }
.mcp button:focus-visible, .mcp a:focus-visible { outline: 2px solid var(--mcp-caret); outline-offset: 1px; }
.mcp-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.mcp-who { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

/* Fields */
.mcp-fields { display: grid; gap: 6px; padding: 12px 14px 10px 16px; border-bottom: 1px solid var(--mcp-line); }
.mcp-field { display: grid; grid-template-columns: 52px minmax(0, 1fr); column-gap: 6px; align-items: start; }
.mcp-label { line-height: 28px; color: var(--mcp-muted); }
.mcp-chips { position: relative; display: flex; align-items: center; gap: 6px; min-width: 0; }
.mcp-measure { position: absolute; top: 0; left: 0; display: flex; gap: 6px; width: 0; overflow: hidden; visibility: hidden; white-space: nowrap; }
.mcp-person { position: relative; display: flex; min-width: 0; }
.mcp .mcp-chip {
  display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px 0 6px; min-width: 0;
  border-radius: 6px; background: var(--mcp-chip); font-weight: 500; white-space: nowrap;
  transition: background-color 0.14s;
}
.mcp .mcp-chip:hover { background: var(--mcp-chip-hover); }
.mcp-chip[data-stack] { padding-left: 5px; }
.mcp-face {
  display: grid; place-items: center; flex-shrink: 0; width: 18px; height: 18px; overflow: hidden;
  border-radius: 50%; background: var(--mcp-face); color: var(--mcp-soft);
  font-size: 10px; font-weight: 500; line-height: 10px;
}
.mcp-face img { width: 100%; height: 100%; object-fit: cover; }
.mcp-faces { display: flex; }
.mcp-faces .mcp-face { box-shadow: 0 0 0 1.5px var(--mcp-chip); }
.mcp-faces .mcp-face + .mcp-face { margin-left: -6px; }
.mcp .mcp-unchip {
  position: absolute; top: 4px; right: 4px; display: grid; place-items: center; width: 20px; height: 20px;
  border-radius: 5px; color: var(--mcp-icon); background: var(--mcp-chip-hover); opacity: 0;
  transition: opacity 0.14s, background-color 0.14s, color 0.14s;
}
.mcp-unchip .iconify { width: 12px; height: 12px; }
.mcp-person:hover .mcp-unchip, .mcp .mcp-unchip:focus-visible { opacity: 1; }
.mcp .mcp-unchip:hover { color: var(--mcp-fg); }
.mcp .mcp-add {
  display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px 0 6px; flex-shrink: 0;
  border-radius: 6px; color: var(--mcp-soft); transition: background-color 0.16s, color 0.16s;
}
.mcp .mcp-add:hover, .mcp .mcp-add[aria-expanded='true'] { background: var(--mcp-hover); color: var(--mcp-fg); }

/* Person card */
.mcp-card {
  position: absolute; top: 34px; left: 0; z-index: 6; display: flex; gap: 8px; align-items: center;
  padding: 10px 14px 10px 10px; border-radius: 12px; white-space: nowrap; font-weight: 400;
  background: var(--mcp-pop); box-shadow: var(--mcp-pop-shadow);
  animation: mcp-in-soft 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mcp-card > .mcp-face, .mcp-card-row > .mcp-face { width: 32px; height: 32px; font-size: 13px; line-height: 13px; }
.mcp-card-who { display: grid; min-width: 0; }
.mcp-card-name { font-weight: 500; color: var(--mcp-strong); overflow: hidden; text-overflow: ellipsis; }
.mcp-card-mail { display: flex; align-items: center; gap: 2px; font-size: 12px; line-height: 16px; color: var(--mcp-muted); }
.mcp .mcp-copy, .mcp .mcp-x {
  display: grid; place-items: center; flex-shrink: 0; width: 20px; height: 20px; border-radius: 5px; color: var(--mcp-icon);
}
.mcp .mcp-copy:hover, .mcp .mcp-x:hover { background: var(--mcp-hover); color: var(--mcp-fg); }
.mcp-copy .iconify, .mcp-x .iconify { width: 12px; height: 12px; }
.mcp-card-list { display: grid; gap: 6px; padding: 8px 10px; }
.mcp-card-row { display: flex; align-items: center; gap: 8px; }
.mcp-card-row > .mcp-face { width: 24px; height: 24px; font-size: 11px; }

/* Subject and body */
.mcp-subject {
  display: grid; grid-template-columns: 52px minmax(0, 1fr); column-gap: 6px; align-items: center;
  padding: 4px 14px 4px 16px; border-bottom: 1px solid var(--mcp-line);
}
.mcp-subject .mcp-row, .mcp-subject-input {
  height: 32px; line-height: 32px; font-weight: 500; color: var(--mcp-strong);
  overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.mcp-subject-input { width: 100%; min-width: 0; padding: 0; border: 0; outline: 0; background: none; font: inherit; font-weight: 500; transition: opacity 0.3s; }
.mcp-body { position: relative; padding: 12px 16px 14px; }
.mcp-rows, .mcp-edit { min-height: calc(var(--mcp-rows) * 24px); line-height: 24px; white-space: pre-wrap; transition: opacity 0.3s; }
.mcp-edit { outline: 0; }
.mcp-edit > div { min-height: 24px; }
.mcp-body .mcp-row { height: 24px; overflow: hidden; white-space: pre-wrap; }
.mcp [data-fading] { opacity: 0; }
.mcp-caret {
  display: inline-block; width: 1.5px; height: 16px; margin-left: 1px; vertical-align: -3px;
  border-radius: 1px; background: var(--mcp-caret);
}
.mcp-var {
  --mcp-t: var(--mcp-purple);
  display: inline-flex; align-items: center; height: 20px; padding: 0 5px; margin-top: 2px; max-width: 100%;
  vertical-align: top; border-radius: 5px; font-weight: 500; line-height: 20px; white-space: nowrap;
  color: var(--mcp-t); background: color-mix(in srgb, var(--mcp-t) var(--mcp-tint), transparent);
  animation: mcp-in-soft 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mcp-var[data-tone='pink'] { --mcp-t: var(--mcp-pink); }
.mcp-var[data-tone='blue'] { --mcp-t: var(--mcp-blue); }
.mcp-var[data-tone='green'] { --mcp-t: var(--mcp-green); }
.mcp-var[data-tone='orange'] { --mcp-t: var(--mcp-orange); }
.mcp-var[data-tone='gray'] { --mcp-t: var(--mcp-gray); }
.mcp-var i { font-style: normal; opacity: 0.45; }
.mcp-var-text { overflow: hidden; text-overflow: ellipsis; }
.mcp-link {
  display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 6px 0 3px; margin-top: 2px; max-width: 100%;
  vertical-align: top; border-radius: 5px; font-weight: 500; line-height: 20px; white-space: nowrap;
  color: var(--mcp-fg); background: var(--mcp-chip); text-decoration: none;
  transition: background-color 0.16s; animation: mcp-in-soft 0.42s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mcp-link[hidden] { display: none; }
a.mcp-link:hover { background: var(--mcp-chip-hover); }
.mcp-edit .mcp-var, .mcp-edit .mcp-link { animation: none; }
.mcp-logo { display: grid; place-items: center; flex-shrink: 0; width: 14px; height: 14px; }
.mcp-logo .iconify { width: 100%; height: 100%; }
.mcp-link-text { overflow: hidden; text-overflow: ellipsis; }

/* Files and prompt */
.mcp-files { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 16px 8px; }
.mcp-file {
  display: flex; align-items: center; gap: 6px; height: 26px; max-width: 220px; padding: 0 3px 0 8px;
  border-radius: 6px; background: var(--mcp-chip); color: var(--mcp-soft); font-size: 12px;
}
.mcp-ask {
  display: flex; align-items: center; gap: 8px; height: 36px; margin: 0 12px 6px; padding: 0 10px;
  border-radius: 8px; background: var(--mcp-chip); animation: mcp-ask 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mcp-ask-input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; color: var(--mcp-fg); }
.mcp-ask-input::placeholder { color: var(--mcp-muted); }
.mcp-kbd { font-size: 12px; color: var(--mcp-muted); }

/* Foot */
.mcp-foot { display: flex; align-items: center; gap: 6px; padding: 4px 12px 12px; }
.mcp .mcp-icon {
  display: grid; place-items: center; flex-shrink: 0; width: 28px; height: 28px; border-radius: 6px;
  color: var(--mcp-icon); transition: background-color 0.16s, color 0.16s;
}
.mcp .mcp-icon:hover { background: var(--mcp-hover); color: var(--mcp-fg); }
.mcp-group {
  position: relative; display: flex; align-items: center; min-width: 0; height: 28px; padding: 2px;
  border-radius: 8px; background: var(--mcp-group); box-shadow: var(--mcp-shadow);
}
.mcp .mcp-seg {
  position: relative; display: flex; align-items: center; gap: 6px; height: 24px; padding: 0 8px 0 5px; min-width: 0;
  border-radius: 6px; font-weight: 500; white-space: nowrap; transition: background-color 0.16s;
}
.mcp button.mcp-seg:hover, .mcp .mcp-seg[aria-expanded='true'] { background: var(--mcp-hover); }
.mcp .mcp-seg[data-model] { gap: 3px; padding: 0 5px 0 6px; margin-left: 1px; }
.mcp-seg[data-model]::before {
  content: ''; position: absolute; top: 6px; left: -1px; width: 1px; height: 12px; background: var(--mcp-line);
}
.mcp-seg[data-model] .mcp-logo { width: 16px; height: 16px; }
.mcp-chev { width: 12px; height: 12px; margin-left: -2px; color: var(--mcp-icon); }
.mcp-activity {
  max-width: 110px; overflow: hidden; text-overflow: ellipsis;
  background: linear-gradient(90deg, var(--mcp-soft) 0, var(--mcp-soft) 35%, var(--mcp-strong) 50%, var(--mcp-soft) 65%, var(--mcp-soft) 100%);
  background-size: 260% 100%; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; color: var(--mcp-soft);
  animation: mcp-in 0.26s cubic-bezier(0.22, 1, 0.36, 1) both, mcp-shine 2s linear infinite;
}
.mcp-gap { flex: 1; }
.mcp .mcp-ghost {
  height: 28px; padding: 0 10px; border-radius: 6px; font-weight: 500; color: var(--mcp-soft);
  transition: background-color 0.16s, color 0.16s, opacity 0.24s;
}
.mcp .mcp-ghost:hover:not(:disabled) { background: var(--mcp-hover); color: var(--mcp-fg); }
.mcp .mcp-send {
  display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; flex-shrink: 0;
  border-radius: 6px; font-weight: 500; color: var(--mcp-send-fg); background: var(--mcp-send-bg);
  transition: opacity 0.24s, background-color 0.16s;
}
.mcp .mcp-send:hover:not(:disabled) { background: var(--mcp-strong); }
.mcp-dialog .mcp-send { padding: 0 12px; }
.mcp .mcp-send:disabled { opacity: 0.35; cursor: default; }
.mcp .mcp-ghost:disabled { opacity: 0.4; cursor: default; }

/* Model menu */
.mcp-menu {
  position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 5; display: grid; gap: 2px; width: 180px; padding: 4px;
  border-radius: 12px; background: var(--mcp-pop); box-shadow: var(--mcp-pop-shadow);
  animation: mcp-in-soft 0.18s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mcp .mcp-option {
  display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 8px; border-radius: 6px; font-weight: 500; text-align: left;
}
.mcp .mcp-option:hover, .mcp .mcp-option:focus-visible { background: var(--mcp-hover); outline: 0; }
.mcp-option .mcp-logo { width: 16px; height: 16px; }
.mcp-option .mcp-who { flex: 1; }
.mcp-check { width: 14px; height: 14px; flex-shrink: 0; color: var(--mcp-soft); }

/* Add dialog */
.mcp-dialog {
  position: absolute; z-index: 7; display: grid; overflow: hidden;
  border-radius: 12px; background: var(--mcp-pop); box-shadow: var(--mcp-pop-shadow);
  animation: mcp-in-soft 0.22s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.mcp-search {
  display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 8px 0 12px;
  border-bottom: 1px solid var(--mcp-line); color: var(--mcp-icon);
}
.mcp-search-input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; font: inherit; color: var(--mcp-fg); }
.mcp-search-input::placeholder { color: var(--mcp-muted); }
.mcp-picks { display: grid; gap: 1px; max-height: 196px; padding: 4px; overflow-y: auto; }
.mcp-pick { display: flex; align-items: center; gap: 8px; height: 38px; padding: 0 8px; border-radius: 6px; cursor: pointer; }
.mcp-pick[data-active] { background: var(--mcp-pick); }
.mcp-pick .mcp-face { width: 24px; height: 24px; font-size: 11px; line-height: 11px; }
.mcp-pick-who { display: grid; flex: 1; min-width: 0; font-weight: 500; line-height: 16px; }
.mcp-pick-sub { font-size: 12px; font-weight: 400; color: var(--mcp-muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.mcp-empty { margin: 0; padding: 9px 8px; color: var(--mcp-muted); }
.mcp-dialog-foot { display: flex; align-items: center; gap: 8px; padding: 8px 8px 8px 12px; border-top: 1px solid var(--mcp-line); }
.mcp-count { flex: 1; color: var(--mcp-muted); }

/* Mark */
.mcp-mark { display: grid; grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; justify-content: center; align-content: center; width: 16px; height: 16px; flex-shrink: 0; }
.mcp-mark i { border-radius: 0.75px; background: var(--mcp-agent); opacity: 0; }
.mcp-mark i[data-on] { opacity: 1; }
.mcp-mark[data-busy] i[data-on] { animation: mcp-pixel 1.2s ease-in-out infinite both; }

@container (max-width: 419px) {
  .mcp-ghost { display: none; }
}
@container (max-width: 339px) {
  .mcp-send-text { display: none; }
  .mcp-foot .mcp-send { padding: 0 6px; }
}

@keyframes mcp-in { from { opacity: 0; transform: translateY(2px); } }
@keyframes mcp-in-soft { from { opacity: 0; transform: scale(0.97); filter: blur(2px); } }
@keyframes mcp-ask { from { opacity: 0; transform: translateY(4px); } }
@keyframes mcp-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes mcp-shine { from { background-position: 100% 0; } to { background-position: 0 0; } }

@media (prefers-reduced-motion: reduce) {
  .mcp-var, .mcp-link, .mcp-card, .mcp-menu, .mcp-dialog, .mcp-ask, .mcp-activity, .mcp-mark[data-busy] i[data-on] { animation: none; }
  .mcp-rows, .mcp-edit, .mcp-subject-input { transition: none; }
}
</style>
