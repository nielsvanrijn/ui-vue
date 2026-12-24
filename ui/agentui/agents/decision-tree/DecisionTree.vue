<script lang="ts">
import type { TreeLogo } from './decision-tree'

export type { Decision, DecisionChoice, DecisionFlag, DecisionFollowUp, DecisionOption, DecisionText, DecisionTreeHandle, TreeLogo } from './decision-tree'

type Phase = 'open' | 'then' | 'busy' | 'done' | 'leaving'
type Tone = 'rest' | 'lit' | 'dim' | 'gone'

const RISK = {
  high: { label: 'High risk', class: 'dct-risk-high' },
  medium: { label: 'Medium risk', class: 'dct-risk-medium' },
  low: { label: 'Low risk', class: 'dct-risk-low' },
} as const

const HOLD = 1500
const ANSWER_HOLD = 1250
const LEAVE = 220

/** An elbow from (x1, y1) to (x2, y2) with its bend halfway along x */
function elbow(x1: number, y1: number, x2: number, y2: number, radius = 8) {
  if (Math.abs(y2 - y1) < 1) return `M${x1} ${y1}H${x2}`
  const tx = (x1 + x2) / 2
  const r = Math.min(radius, Math.abs(y2 - y1) / 2, (x2 - x1) / 2)
  const s = y2 > y1 ? 1 : -1
  return `M${x1} ${y1}H${tx - r}Q${tx} ${y1} ${tx} ${y1 + s * r}V${y2 - s * r}Q${tx} ${y2} ${tx + r} ${y2}H${x2}`
}

/** Straight down from (x, y1), then a rounded turn right to (x2, y2) */
function drop(x: number, y1: number, x2: number, y2: number, r: number) {
  return `M${x} ${y1}V${y2 - r}Q${x} ${y2} ${x + r} ${y2}H${x2}`
}

const logoStyle = (l?: TreeLogo) => (l?.color ? { color: l.color } : undefined)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import DecisionTreeText from './DecisionTreeText.vue'
import type { Decision, DecisionChoice, DecisionOption } from './decision-tree'

const props = withDefaults(defineProps<{
  /** Everything waiting for a call – decided ones leave, new ids join at the end */
  decisions: Decision[]
  /** A path was picked or an instruction written – for an instruction, return the agent's short answer */
  onChoose?: (decision: Decision, choice: DecisionChoice) => string | void | Promise<string | void>
  /** Shows the "Other…" branch for your own instruction */
  allowOther?: boolean
  /** Heading of the bar */
  title?: string
}>(), { allowOther: true, title: 'Decisions' })

const uid = useId()
const gone = ref(new Set<string>())
const list = computed(() => props.decisions.filter(d => !gone.value.has(d.id)))
const decided = computed(() => props.decisions.length - list.value.length)
const index = ref(0)
const current = computed<Decision | undefined>(() => list.value[Math.min(index.value, list.value.length - 1)])

const phase = ref<Phase>('open')
const chosen = ref<number | null>(null)
const chosenThen = ref<number | null>(null)
const hovered = ref<number | null>(null)
const hoveredThen = ref<number | null>(null)
const pressed = ref<string | null>(null)
const otherOpen = ref(false)
const otherText = ref('')
const outcome = ref<{ text: string, note?: string, answer?: boolean } | null>(null)
const announce = ref('')

const optionCount = computed(() => current.value?.options.length ?? 0)
const otherIndex = computed(() => (props.allowOther ? optionCount.value : -1))
const chosenOption = computed<DecisionOption | undefined>(() => (chosen.value == null ? undefined : current.value?.options[chosen.value]))

function reset() {
  phase.value = 'open'
  chosen.value = null
  chosenThen.value = null
  hovered.value = null
  hoveredThen.value = null
  otherOpen.value = false
  otherText.value = ''
  outcome.value = null
}
watch(() => current.value?.id, () => {
  reset()
  nextTick(measure)
})
watch(list, (l) => {
  if (index.value > l.length - 1) index.value = Math.max(0, l.length - 1)
})

let pressTimer: ReturnType<typeof setTimeout> | undefined
function press(key: string) {
  clearTimeout(pressTimer)
  pressed.value = key
  pressTimer = setTimeout(() => (pressed.value = null), 320)
}

let timer: ReturnType<typeof setTimeout> | undefined
async function resolve(choice: DecisionChoice) {
  const d = current.value
  if (!d) return
  phase.value = 'busy'
  let answer: string | void = undefined
  try {
    answer = await props.onChoose?.(d, choice)
  }
  catch {
    phase.value = 'other' in choice ? 'open' : chosenOption.value?.next ? 'then' : 'open'
    if ('other' in choice) chosen.value = null
    else if (chosenOption.value?.next) chosenThen.value = null
    else chosen.value = null
    return
  }
  if ('other' in choice) {
    outcome.value = { text: answer || 'Got it – on it.', answer: true }
    announce.value = `${d.agent}: ${outcome.value.text}`
  }
  else {
    outcome.value = { text: 'Approved', note: 'running' }
    const label = (choice.then ?? choice).option.label
    announce.value = `${label} – picked. ${d.agent} goes ahead.`
  }
  phase.value = 'done'
  nextTick(measure)
  timer = setTimeout(() => {
    phase.value = 'leaving'
    timer = setTimeout(() => {
      const next = new Set(gone.value)
      next.add(d.id)
      gone.value = next
    }, LEAVE)
  }, HOLD + (outcome.value.answer ? ANSWER_HOLD : 0))
}

function choose(i: number) {
  const d = current.value
  if (!d) return
  if (phase.value === 'then') {
    const opts = chosenOption.value?.next?.options ?? []
    if (i < 0 || i >= opts.length) return
    chosenThen.value = i
    hoveredThen.value = null
    press(`t${i}`)
    resolve({ index: chosen.value!, option: chosenOption.value!, then: { index: i, option: opts[i]! } })
    return
  }
  if (phase.value !== 'open') return
  if (i === otherIndex.value) {
    openOther()
    return
  }
  const opt = d.options[i]
  if (!opt) return
  otherOpen.value = false
  chosen.value = i
  hovered.value = null
  press(`b${i}`)
  if (opt.next) {
    phase.value = 'then'
    announce.value = `${opt.label} – picked. Then: ${opt.next.question}`
    nextTick(measure)
  }
  else {
    resolve({ index: i, option: opt })
  }
}

const otherEl = ref<HTMLTextAreaElement>()
function openOther() {
  if (phase.value !== 'open') return
  otherOpen.value = true
  hovered.value = null
  nextTick(() => {
    otherEl.value?.focus({ preventScroll: true })
    grow()
  })
}
function closeOther() {
  otherOpen.value = false
  otherText.value = ''
  nextTick(measure)
}
function send() {
  const text = otherText.value.trim()
  if (!text || phase.value !== 'open') return
  chosen.value = otherIndex.value
  otherEl.value?.blur()
  resolve({ other: text })
}
function onOtherKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    closeOther()
  }
}
// Two lines to start, growing to three
function grow() {
  const el = otherEl.value
  if (!el) return
  const h = el.offsetHeight
  el.style.transition = 'none'
  el.style.height = '0px'
  const line = parseFloat(getComputedStyle(el).lineHeight) || 20
  const pad = parseFloat(getComputedStyle(el).paddingTop) * 2
  const target = Math.max(line * 2, Math.min(el.scrollHeight - pad, line * 3)) + pad
  el.style.height = `${h || 36}px`
  void el.offsetHeight
  el.style.transition = ''
  el.style.height = `${target}px`
  measure()
}
watch(otherText, () => nextTick(grow))

function go(delta: number) {
  const n = list.value.length
  if (n < 2 || phase.value === 'busy' || phase.value === 'done' || phase.value === 'leaving') return
  index.value = (index.value + delta + n) % n
}

function peek() {
  const flags = [...(root.value?.querySelectorAll<HTMLElement>('[data-dct-flag]') ?? [])].filter(f => f.tabIndex >= 0 && f.offsetParent)
  if (!flags.length) return
  const at = flags.indexOf(document.activeElement as HTMLElement)
  flags[(at + 1) % flags.length]!.focus({ preventScroll: true })
}

// Shortcuts work while the pointer or focus is inside
const root = ref<HTMLElement>()
const inside = ref(false)
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (!inside.value && !root.value?.contains(document.activeElement)) return
  const t = e.target as HTMLElement
  if (t.closest('textarea, input, [contenteditable="true"]')) return
  if (/^[1-9]$/.test(e.key)) {
    e.preventDefault()
    choose(Number(e.key) - 1)
  }
  else if (e.key === 'ArrowRight' || e.key === 'j' || e.key === 'J') {
    e.preventDefault()
    go(1)
  }
  else if (e.key === 'ArrowLeft' || e.key === 'k' || e.key === 'K') {
    e.preventDefault()
    go(-1)
  }
  else if (e.key === 'f' || e.key === 'F') {
    e.preventDefault()
    peek()
  }
  else if (e.key === 'Escape') {
    if (otherOpen.value) closeOther()
    else (document.activeElement as HTMLElement | null)?.blur?.()
  }
}

// Lines – measured from layout offsets (not rects), so the grow-in shift doesn't skew them
const tree = ref<HTMLElement>()
const qEl = ref<HTMLElement>()
const branchEls = ref<HTMLElement[]>([])
const leafEls = ref<HTMLElement[]>([])
const thenEls = ref<HTMLElement[][]>([])
const outEl = ref<HTMLElement>()
const narrow = ref(false)
interface Line { key: string, d: string, row: number, kind: 'trunk' | 'leaf' | 'sub' | 'out', then?: number }
const lines = ref<Line[]>([])
const box = ref({ w: 0, h: 0 })

function rel(el: HTMLElement) {
  let x = 0
  let y = 0
  let n: HTMLElement | null = el
  while (n && n !== tree.value) {
    x += n.offsetLeft
    y += n.offsetTop
    n = n.offsetParent as HTMLElement | null
  }
  return { l: x, t: y, r: x + el.offsetWidth, b: y + el.offsetHeight, cy: y + el.offsetHeight / 2 }
}

function measure() {
  narrow.value = (root.value?.clientWidth ?? 0) < 640
  const t = tree.value
  const q = qEl.value
  const d = current.value
  if (!t || !q || !d || narrow.value) return
  box.value = { w: t.offsetWidth, h: t.offsetHeight }
  const qr = rel(q)
  const out: Line[] = []
  const rows = optionCount.value + (props.allowOther ? 1 : 0)
  for (let i = 0; i < rows; i++) {
    const b = branchEls.value[i]
    if (!b?.isConnected) continue
    const br = rel(b)
    // The "Other…" line stays at its one-line height while the field grows
    const by = i === otherIndex.value ? br.t + 18 : br.cy
    out.push({ key: `t${i}`, kind: 'trunk', row: i, d: elbow(qr.r, qr.cy, br.l, by) })
    const leaf = leafEls.value[i]
    if (leaf?.isConnected) {
      const lr = rel(leaf)
      const ly = d.options[i]?.next ? lr.cy : i === otherIndex.value ? by : lr.cy
      out.push({ key: `l${i}`, kind: 'leaf', row: i, d: elbow(br.r, by, lr.l, ly) })
      thenEls.value[i]?.forEach((el, j) => {
        if (!el?.isConnected) return
        const tr = rel(el)
        out.push({ key: `s${i}-${j}`, kind: 'sub', row: i, then: j, d: drop(lr.l + 14, lr.b, tr.l, tr.t + 16, 4) })
      })
    }
  }
  const o = outEl.value
  if (o?.isConnected && chosen.value != null && chosen.value !== otherIndex.value) {
    const anchor = chosenThen.value != null ? thenEls.value[chosen.value]?.[chosenThen.value] : leafEls.value[chosen.value]
    if (anchor?.isConnected) {
      const ar = rel(anchor)
      const or = rel(o)
      out.push({ key: 'out', kind: 'out', row: chosen.value, d: drop(ar.l + 12, ar.b, or.l, or.t + 16, 6) })
    }
  }
  lines.value = out
}

let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => measure())
  if (root.value) ro.observe(root.value)
  nextTick(measure)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearTimeout(pressTimer)
  ro?.disconnect()
  document.removeEventListener('keydown', onKey)
})
watch(tree, (el, old) => {
  if (old) ro?.unobserve(old)
  if (el) ro?.observe(el)
})

/** The row in focus: picked, being written in, or pointed at */
const focusRow = computed(() => chosen.value ?? (otherOpen.value ? otherIndex.value : hovered.value))
const rowTone = (i: number): Tone => {
  if (chosen.value != null) return chosen.value === i ? 'lit' : 'gone'
  if (focusRow.value != null) return focusRow.value === i ? 'lit' : 'dim'
  return 'rest'
}
const awake = (i: number) => chosen.value === i
const thenTone = (j: number): Tone => {
  if (chosenThen.value != null) return chosenThen.value === j ? 'lit' : 'gone'
  if (hoveredThen.value != null) return hoveredThen.value === j ? 'lit' : 'dim'
  return 'rest'
}
const isRoute = (l: Line) => {
  const o = current.value?.options[l.row]
  if (!o?.pick) return false
  return l.kind === 'sub' ? !!o.next?.options[l.then!]?.pick : l.kind === 'out' && chosenThen.value != null ? !!o.next?.options[chosenThen.value]?.pick : true
}
function lineTone(l: Line): Tone {
  if (l.kind === 'out') return 'lit'
  if (l.kind !== 'sub') return rowTone(l.row)
  if (chosen.value == null) return 'rest'
  if (!awake(l.row)) return 'gone'
  return thenTone(l.then!)
}
const lineDelay = (l: Line) => {
  const t = l.then ?? 0
  return l.kind === 'trunk' ? 140 + l.row * 83 : l.kind === 'leaf' ? 335 + l.row * 70 : l.kind === 'sub' ? 490 + l.row * 70 + t * 60 : 0
}

function branchLabel(o: DecisionOption) {
  return `${o.label}${o.pick ? ', the agent\'s pick' : ''}`
}

defineExpose({
  hover: (i: number | null) => {
    if (phase.value === 'open') hovered.value = i
    else if (phase.value === 'then') hoveredThen.value = i
  },
  choose,
  setOther: (text: string) => {
    if (!otherOpen.value) openOther()
    otherText.value = text
  },
  send,
  next: () => go(1),
  previous: () => go(-1),
  peek,
})

const setBranch = (el: unknown, i: number) => el && (branchEls.value[i] = el as HTMLElement)
const setLeaf = (el: unknown, i: number) => (leafEls.value[i] = el as HTMLElement)
const setThen = (el: unknown, i: number, j: number) => ((thenEls.value[i] ??= [])[j] = el as HTMLElement)
const hint = computed(() => (phase.value === 'then' ? 'then' : phase.value === 'open' ? 'open' : ''))
</script>

<template>
  <div
    ref="root"
    class="dct @container w-full min-w-0"
    role="region"
    :aria-label="title"
    @pointerenter="inside = true"
    @pointerleave="inside = false"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Bar -->
    <header class="flex h-5 items-center">
      <svg viewBox="0 0 16 16" class="dct-mark size-4 shrink-0" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
        <circle cx="3.5" cy="8" r="2" /><circle cx="12.5" cy="3.5" r="2" /><circle cx="12.5" cy="12.5" r="2" />
        <path d="M5.5 8h2c.7 0 1-.4 1-1.2V5c0-1 .5-1.5 1.5-1.5h.5M8.5 8.2V11c0 1 .5 1.5 1.5 1.5h.5" />
      </svg>
      <h3 class="dct-title m-0 ml-2">
        {{ title }}
      </h3>
      <span class="dct-count ml-2 min-w-0 flex-1 truncate">{{ list.length ? `${list.length} waiting for you` : `${decided} of ${decided} decided` }}</span>
      <span v-if="list.length > 1" class="flex shrink-0 items-center gap-2.5">
        <span class="flex items-center gap-1" aria-hidden="true">
          <span v-for="(d, i) in list" :key="d.id" class="dct-dot" :data-on="i === index || undefined" />
        </span>
        <span class="dct-count dct-of tabular-nums">{{ index + 1 }} of {{ list.length }}</span>
      </span>
    </header>

    <div class="dct-body">
      <div v-if="current" :key="current.id" class="dct-stage" :data-leaving="phase === 'leaving' || undefined">
        <div ref="tree" class="dct-tree" :data-narrow="narrow || undefined">
          <!-- Lines -->
          <svg v-if="!narrow" class="pointer-events-none absolute inset-0 overflow-visible" :width="box.w" :height="box.h" aria-hidden="true">
            <path
              v-for="l in lines"
              :key="l.key"
              :d="l.d"
              pathLength="1"
              class="dct-link"
              :data-kind="l.kind"
              :data-route="isRoute(l) || undefined"
              :data-tone="lineTone(l)"
              :data-awake="(l.kind === 'sub' && awake(l.row)) || undefined"
              :style="{ animationDelay: `${lineDelay(l)}ms` }"
            />
          </svg>

          <!-- Question -->
          <div class="dct-q">
            <span v-if="current.risk && current.risk !== 'low'" class="dct-risk" :class="RISK[current.risk].class">{{ RISK[current.risk].label }}</span>
            <div ref="qEl" class="dct-card px-4 pt-3.5 pb-[15px]">
              <div class="flex items-center gap-2.5">
                <span class="dct-tile size-7 rounded-md" aria-hidden="true">
                  <slot name="agent-icon" :decision="current">
                    <UIcon :name="current.icon?.icon ?? 'i-lucide-bot'" class="size-3.5" :style="logoStyle(current.icon)" />
                  </slot>
                </span>
                <span class="min-w-0 flex-1">
                  <span class="dct-t1 block truncate text-[13px] leading-[18px] font-medium">{{ current.agent }}</span>
                  <span v-if="current.model" class="dct-t3 mt-px block truncate text-xs leading-4">{{ current.model }}</span>
                </span>
              </div>
              <p :id="`${uid}-q`" class="dct-t0 m-0 mt-2.5 text-[13.5px] leading-5 font-medium">
                {{ current.question }}
              </p>
              <p v-if="current.context" class="dct-t3 m-0 mt-1.5 text-xs leading-[17px]">
                {{ current.context }}
              </p>
            </div>
          </div>

          <!-- Branches -->
          <div class="dct-rows" role="group" :aria-labelledby="`${uid}-q`">
            <div
              v-for="(o, i) in current.options"
              :key="i"
              class="dct-row"
              :style="{ '--i': i }"
              :data-tone="rowTone(i)"
            >
              <div class="dct-bcell">
                <button
                  :ref="el => setBranch(el, i)"
                  type="button"
                  class="dct-branch"
                  :data-pick="o.pick || undefined"
                  :data-lit="rowTone(i) === 'lit' || undefined"
                  :data-press="pressed === `b${i}` || undefined"
                  :aria-label="branchLabel(o)"
                  :aria-keyshortcuts="String(i + 1)"
                  :aria-pressed="chosen === i"
                  :disabled="phase !== 'open' && chosen !== i"
                  @click="phase === 'open' && choose(i)"
                  @mouseenter="phase === 'open' && !otherOpen && (hovered = i)"
                  @mouseleave="hovered = null"
                  @focus="phase === 'open' && !otherOpen && (hovered = i)"
                  @blur="hovered = null"
                >
                  <kbd class="dct-kbd mt-px" aria-hidden="true">{{ i + 1 }}</kbd>
                  <span class="min-w-0 flex-1">
                    <span class="flex items-center gap-[7px]">
                      <span v-if="o.icon" class="dct-tile size-[18px] rounded-[5px]" aria-hidden="true"><UIcon :name="o.icon.icon" class="size-[11px]" :style="logoStyle(o.icon)" /></span>
                      <span class="dct-t1 truncate text-[13px] leading-[18px] font-medium">{{ o.label }}</span>
                    </span>
                    <span v-if="o.pick" class="dct-pick mt-0.5 block">Agent's pick</span>
                  </span>
                </button>
              </div>

              <div class="dct-rcell">
                <!-- A follow-up -->
                <div v-if="o.next" class="dct-fu" :data-awake="awake(i) || undefined">
                  <div :ref="el => setLeaf(el, i)" class="dct-fq" :data-awake="awake(i) || undefined">
                    {{ o.next.question }}<span class="dct-fq-count"> {{ o.next.options.length }} options</span>
                  </div>
                  <ul class="dct-then">
                    <li
                      v-for="(t, j) in o.next.options"
                      :key="j"
                      class="dct-then-row"
                      :style="{ '--j': j }"
                      :data-tone="awake(i) ? thenTone(j) : 'rest'"
                    >
                      <button
                        :ref="el => setThen(el, i, j)"
                        type="button"
                        class="dct-branch dct-branch-then"
                        :data-pick="(o.pick && t.pick) || undefined"
                        :data-lit="(awake(i) && thenTone(j) === 'lit') || undefined"
                        :data-press="pressed === `t${j}` && awake(i) || undefined"
                        :aria-label="branchLabel(t)"
                        :aria-keyshortcuts="phase === 'then' && awake(i) ? String(j + 1) : undefined"
                        :tabindex="phase === 'then' && awake(i) ? undefined : -1"
                        :disabled="phase !== 'then' || !awake(i)"
                        @click="choose(j)"
                        @mouseenter="phase === 'then' && awake(i) && (hoveredThen = j)"
                        @mouseleave="hoveredThen = null"
                        @focus="phase === 'then' && awake(i) && (hoveredThen = j)"
                        @blur="hoveredThen = null"
                      >
                        <span class="flex h-[18px] items-center">
                          <kbd v-if="phase === 'then' && awake(i)" class="dct-kbd mr-2" aria-hidden="true">{{ j + 1 }}</kbd>
                          <span class="flex min-w-0 items-center gap-[7px]">
                            <span v-if="t.icon" class="dct-tile size-[18px] rounded-[5px]" aria-hidden="true"><UIcon :name="t.icon.icon" class="size-[11px]" :style="logoStyle(t.icon)" /></span>
                            <span class="dct-t1 truncate text-[12.5px] leading-[18px] font-medium">{{ t.label }}</span>
                          </span>
                          <span v-if="o.pick && t.pick" class="dct-pick ml-2 shrink-0">Agent's pick</span>
                        </span>
                        <span v-if="t.effects?.length || t.apps?.length" class="mt-0.5 flex min-h-5 items-center gap-2.5">
                          <span class="dct-t2 min-w-0 text-xs leading-[17px]">
                            <DecisionTreeText v-for="(e, k) in t.effects" :key="k" :text="e" :inert="!(phase === 'then' && awake(i))" class="block" />
                          </span>
                          <span v-if="t.apps?.length" class="dct-apps" aria-hidden="true">
                            <span v-for="(a, k) in t.apps" :key="k" class="dct-tile dct-app"><UIcon :name="a.icon" class="size-3" :style="logoStyle(a)" /></span>
                          </span>
                        </span>
                      </button>
                      <div v-if="awake(i) && chosenThen === j && outcome" ref="outEl" class="dct-outcome">
                        <UIcon name="i-hugeicons-tick-02" class="dct-ok size-[15px]" />
                        <span class="dct-t1 font-medium">{{ outcome.text }}</span>
                        <span v-if="outcome.note" class="dct-t3">· {{ outcome.note }}</span>
                      </div>
                    </li>
                  </ul>
                </div>

                <!-- Consequences -->
                <div v-else-if="o.effects?.length || o.apps?.length" :ref="el => setLeaf(el, i)" class="dct-effects">
                  <span class="min-w-0">
                    <DecisionTreeText v-for="(e, k) in o.effects" :key="k" :text="e" class="block" />
                  </span>
                  <span v-if="o.apps?.length" class="dct-apps" aria-hidden="true">
                    <span v-for="(a, k) in o.apps" :key="k" class="dct-tile dct-app"><UIcon :name="a.icon" class="size-3" :style="logoStyle(a)" /></span>
                  </span>
                  <div v-if="chosen === i && outcome" ref="outEl" class="dct-outcome">
                    <UIcon name="i-hugeicons-tick-02" class="dct-ok size-[15px]" />
                    <span class="dct-t1 font-medium">{{ outcome.text }}</span>
                    <span v-if="outcome.note" class="dct-t3">· {{ outcome.note }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Other… -->
            <div
              v-if="allowOther"
              class="dct-row"
              :style="{ '--i': optionCount }"
              :data-tone="rowTone(optionCount)"
            >
              <div class="dct-bcell">
                <div :ref="el => setBranch(el, optionCount)" class="dct-other" :data-open="otherOpen || undefined">
                  <button
                    v-if="!otherOpen"
                    type="button"
                    class="dct-other-btn"
                    :aria-keyshortcuts="String(optionCount + 1)"
                    :disabled="phase !== 'open'"
                    @click="openOther"
                    @mouseenter="phase === 'open' && (hovered = optionCount)"
                    @mouseleave="hovered = null"
                  >
                    <kbd class="dct-kbd" aria-hidden="true">{{ optionCount + 1 }}</kbd>
                    <span class="dct-t3">Other…</span>
                  </button>
                  <div v-else-if="chosen === optionCount" class="dct-sent-text">
                    {{ otherText }}
                  </div>
                  <template v-else>
                    <label :for="`${uid}-other`" class="sr-only">Your own instruction for {{ current.agent }}</label>
                    <textarea
                      :id="`${uid}-other`"
                      ref="otherEl"
                      v-model="otherText"
                      rows="2"
                      class="dct-field"
                      placeholder="Tell the agent what to do instead…"
                      :readonly="phase !== 'open'"
                      @keydown="onOtherKey"
                    />
                  </template>
                </div>
              </div>
              <div class="dct-rcell self-stretch">
                <div v-if="chosen === optionCount && outcome" :ref="el => setLeaf(el, optionCount)" class="dct-answer">
                  <span class="flex items-center gap-1.5">
                    <UIcon name="i-hugeicons-tick-02" class="dct-ok size-[15px] shrink-0" />
                    <span class="dct-t1 font-medium">Sent to the {{ current.agent.charAt(0).toLowerCase() + current.agent.slice(1) }}</span>
                  </span>
                  <span class="dct-t2 mt-1.5 block text-[12.5px] leading-[18px]">{{ outcome.text }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div v-else key="empty" class="dct-empty">
        <span class="dct-tile dct-empty-icon"><UIcon name="i-lucide-badge-check" class="dct-ok size-[22px]" /></span>
        <b class="dct-t0 mt-3 text-[15px] leading-[22px] font-medium">All decided</b>
        <span class="dct-t3 mt-1 text-[13px] leading-5">New decisions from your agents show up here.</span>
      </div>

      <!-- Hints -->
      <p v-if="current && hint" :key="`${current.id}-${hint}`" class="dct-hint" aria-hidden="true">
        <template v-if="hint === 'open'">
          <span class="pr-px">Pick a branch</span><kbd class="dct-kbd">1</kbd><span class="px-px">–</span><kbd class="dct-kbd">{{ optionCount + (allowOther ? 1 : 0) }}</kbd>
          <template v-if="list.length > 1">
            <span class="dct-sep">·</span><span class="pr-px">next</span><kbd class="dct-kbd">→</kbd>
          </template>
        </template>
        <template v-else>
          <span class="pr-px">Then</span><kbd class="dct-kbd">1</kbd><span class="px-px">–</span><kbd class="dct-kbd">{{ chosenOption?.next?.options.length }}</kbd>
        </template>
      </p>
    </div>
  </div>
</template>

<style>
.dct {
  --dct-card: #fff;
  --dct-t0: #000;
  --dct-t1: rgb(0 0 0 / 0.88);
  --dct-t2: rgb(0 0 0 / 0.61);
  --dct-t3: rgb(0 0 0 / 0.45);
  --dct-t4: rgb(0 0 0 / 0.28);
  --dct-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06);
  --dct-drop: 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dct-ring-strong: 0 0 0 0.5px rgb(0 0 0 / 0.1);
  --dct-drop-strong: 0 1px 1px -1px rgb(0 0 0 / 0.12), 0 2px 4px rgb(0 0 0 / 0.05);
  --dct-kbd: rgb(0 0 0 / 0.06);
  --dct-dot: rgb(0 0 0 / 0.12);
  --dct-dot-on: rgb(0 0 0 / 0.88);
  --dct-blue: rgb(0 96 226 / 0.765);
  --dct-link: rgb(0 0 0 / 0.15);
  --dct-link-lit: rgb(0 0 0 / 0.3);
  --dct-route: rgb(0 96 226 / 0.42);
  --dct-route-lit: rgb(0 96 226 / 0.6);
  --dct-pick-shadow: 0 0 0 0.5px rgb(0 96 226 / 0.24), 0 3px 8px -4px rgb(0 96 226 / 0.14), 0 1px 2px rgb(1 144 254 / 0.05);
  --dct-pick-lit: 0 0 0 0.5px rgb(0 96 226 / 0.42), 0 8px 22px -6px rgb(0 96 226 / 0.34), 0 2px 4px -1px rgb(0 96 226 / 0.16);
  --dct-lit: 0 0 0 0.5px rgb(0 0 0 / 0.12), 0 8px 22px -6px rgb(0 0 0 / 0.16), 0 1px 3px rgb(0 0 0 / 0.08);
  --dct-effects: rgb(0 0 0 / 0.016);
  --dct-effects-ring: rgb(0 0 0 / 0.06);
  --dct-other-ring: rgb(0 0 0 / 0.12);
  --dct-other-focus: rgb(0 0 0 / 0.3);
  --dct-ok: rgb(0 125 46 / 0.88);
  --dct-ok-ring: rgb(95 200 138 / 0.3);
  --dct-empty-ring: rgb(0 160 50 / 0.1);
  --dct-flag: rgb(178 94 0);
  --dct-flag-bg: rgb(232 176 0 / 0.16);
  --dct-flag-bg-on: rgb(232 176 0 / 0.28);
  --dct-flag-line: rgb(242 138 46 / 0.55);
  --dct-note: rgb(178 94 0);
  --dct-pop: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.2);
  --dct-card-pop: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 6px 16px -4px rgb(0 0 0 / 0.12), 0 1px 2px rgb(0 0 0 / 0.05);
  --dct-ease: cubic-bezier(0.33, 1, 0.68, 1);
  font-size: 13px;
  color: var(--dct-t1);
}
.dark .dct,
[data-theme='dark'] .dct {
  --dct-card: #1c1c1f;
  --dct-t0: #fff;
  --dct-t1: rgb(255 255 255 / 0.9);
  --dct-t2: rgb(255 255 255 / 0.62);
  --dct-t3: rgb(255 255 255 / 0.45);
  --dct-t4: rgb(255 255 255 / 0.28);
  --dct-ring: 0 0 0 0.5px rgb(255 255 255 / 0.1);
  --dct-drop: 0 1px 2px rgb(0 0 0 / 0.4);
  --dct-ring-strong: 0 0 0 0.5px rgb(255 255 255 / 0.16);
  --dct-drop-strong: 0 1px 3px rgb(0 0 0 / 0.5);
  --dct-kbd: rgb(255 255 255 / 0.08);
  --dct-dot: rgb(255 255 255 / 0.16);
  --dct-dot-on: rgb(255 255 255 / 0.9);
  --dct-blue: rgb(79 176 254);
  --dct-link: rgb(255 255 255 / 0.16);
  --dct-link-lit: rgb(255 255 255 / 0.36);
  --dct-route: rgb(79 176 254 / 0.5);
  --dct-route-lit: rgb(79 176 254 / 0.7);
  --dct-pick-shadow: 0 0 0 0.5px rgb(79 176 254 / 0.34), 0 4px 12px -4px rgb(79 176 254 / 0.24), 0 1px 2px rgb(0 0 0 / 0.4);
  --dct-pick-lit: 0 0 0 0.5px rgb(79 176 254 / 0.55), 0 10px 26px -6px rgb(79 176 254 / 0.5), 0 2px 5px -1px rgb(79 176 254 / 0.25);
  --dct-lit: 0 0 0 0.5px rgb(255 255 255 / 0.16), 0 10px 24px -6px rgb(0 0 0 / 0.7), 0 1px 3px rgb(0 0 0 / 0.5);
  --dct-effects: rgb(255 255 255 / 0.02);
  --dct-effects-ring: rgb(255 255 255 / 0.08);
  --dct-other-ring: rgb(255 255 255 / 0.16);
  --dct-other-focus: rgb(255 255 255 / 0.36);
  --dct-ok: rgb(95 200 138);
  --dct-ok-ring: rgb(125 207 159 / 0.36);
  --dct-empty-ring: rgb(0 240 74 / 0.12);
  --dct-flag: rgb(255 200 138);
  --dct-flag-bg: rgb(242 161 92 / 0.16);
  --dct-flag-bg-on: rgb(242 161 92 / 0.28);
  --dct-flag-line: rgb(242 161 92 / 0.55);
  --dct-note: rgb(255 179 92);
  --dct-pop: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
  --dct-card-pop: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 6px 16px -4px rgb(0 0 0 / 0.6), 0 1px 2px rgb(0 0 0 / 0.4);
}
.dct-t0 { color: var(--dct-t0); }
.dct-t1 { color: var(--dct-t1); }
.dct-t2 { color: var(--dct-t2); }
.dct-t3 { color: var(--dct-t3); }
.dct-ok { color: var(--dct-ok); }
.dct-mark { color: var(--dct-blue); }
.dct-title { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--dct-t0); }
.dct-count { font-size: 12px; line-height: 20px; color: var(--dct-t3); }
.dct-of { line-height: 16px; }
.dct-dot { width: 5px; height: 5px; border-radius: 1.5px; background: var(--dct-dot); transition: background 200ms, transform 200ms; }
.dct-dot[data-on] { background: var(--dct-dot-on); transform: scale(1.15); }
.dct-pick { font-size: 11.5px; line-height: 14px; color: var(--dct-blue); }

.dct-body { position: relative; margin-top: 16px; padding: 28px 0 44px; }
.dct-stage { transition: opacity 200ms ease; }
.dct-stage[data-leaving] { opacity: 0; }
.dct-tree { position: relative; display: flex; align-items: center; }
.dct-q { position: relative; flex: none; width: 204px; animation: dct-in 350ms var(--dct-ease) 50ms backwards; }
.dct-card { border-radius: 8px; background: var(--dct-card); box-shadow: var(--dct-ring), var(--dct-drop); }
.dct-tile { display: inline-grid; place-items: center; flex-shrink: 0; background: var(--dct-card); box-shadow: var(--dct-ring), var(--dct-drop); color: var(--dct-t1); }
.dct-risk { position: absolute; left: 2px; top: -26px; display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 5px; font-size: 11.5px; line-height: 16px; font-weight: 500; }
.dct-risk-high { background: rgb(245 43 0 / 0.094); color: rgb(215 36 0 / 0.855); }
.dct-risk-medium { background: rgb(245 120 0 / 0.1); color: rgb(178 94 0); }
.dct-risk-low { background: var(--dct-kbd); color: var(--dct-t3); }
.dark .dct-risk-high, [data-theme='dark'] .dct-risk-high { background: rgb(255 53 35 / 0.17); color: rgb(255 138 122); }
.dark .dct-risk-medium, [data-theme='dark'] .dct-risk-medium { background: rgb(251 106 0 / 0.145); color: rgb(255 179 92); }

.dct-rows { display: flex; flex: none; flex-direction: column; gap: 14px; width: 524px; margin-left: 28px; }
.dct-row { display: flex; align-items: center; gap: 24px; transition: opacity 250ms var(--dct-ease); animation: dct-in 350ms var(--dct-ease) backwards; animation-delay: calc(95ms + var(--i) * 82ms); }
.dct-row[data-tone='dim'] { opacity: 0.38; }
.dct-row[data-tone='gone'] { opacity: 0; pointer-events: none; transition-duration: 200ms; }
.dct-bcell { flex: none; width: 184px; }
.dct-rcell { position: relative; flex: 1; min-width: 0; animation: dct-in 350ms var(--dct-ease) backwards; animation-delay: calc(250ms + var(--i) * 80ms); }

.dct-branch {
  display: flex;
  width: 100%;
  align-items: flex-start;
  gap: 8px;
  border-radius: 8px;
  background: var(--dct-card);
  box-shadow: var(--dct-ring), var(--dct-drop);
  padding: 9px 12px;
  text-align: left;
  cursor: pointer;
  transition: box-shadow 250ms var(--dct-ease);
}
.dct-branch:disabled { cursor: default; }
.dct-branch:focus-visible { outline: 2px solid var(--dct-blue); outline-offset: 2px; }
.dct-branch[data-pick] { box-shadow: var(--dct-pick-shadow); }
.dct-branch[data-lit] { box-shadow: var(--dct-lit); }
.dct-branch[data-pick][data-lit] { box-shadow: var(--dct-pick-lit); }
.dct-branch[data-press] { animation: dct-press 320ms ease; }
.dct-kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 4px;
  background: var(--dct-kbd);
  color: var(--dct-t3);
  font-family: inherit;
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
}
.dct-app { width: 20px; height: 20px; border-radius: 6px; box-shadow: var(--dct-ring), var(--dct-drop), 0 0 0 1.5px var(--dct-card); }
.dct-apps { display: inline-flex; flex-shrink: 0; }
.dct-apps .dct-app + .dct-app { margin-left: -3px; }

.dct-fu { opacity: 0.62; transition: opacity 250ms var(--dct-ease); }
.dct-fu[data-awake] { opacity: 1; }
.dct-fq {
  display: inline-block;
  max-width: 100%;
  border-radius: 8px;
  background: var(--dct-card);
  box-shadow: var(--dct-ring), var(--dct-drop);
  padding: 6px 10px;
  color: var(--dct-t1);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 17px;
  transition: box-shadow 250ms;
}
.dct-fq[data-awake] { box-shadow: var(--dct-ring-strong), var(--dct-drop-strong); }
.dct-then { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; margin: 8px 0 0; padding: 0 0 0 22px; list-style: none; }
.dct-then-row { position: relative; max-width: 100%; transition: opacity 200ms var(--dct-ease); animation: dct-in 350ms var(--dct-ease) backwards; animation-delay: calc(510ms + var(--i) * 70ms + var(--j) * 60ms); }
.dct-then-row[data-tone='dim'] { opacity: 0.38; }
.dct-then-row[data-tone='gone'] { opacity: 0; pointer-events: none; }
.dct-branch-then { flex-direction: column; align-items: stretch; gap: 0; width: max-content; max-width: 100%; padding: 6px 10px 7px; }
.dct-branch-then[data-press] { animation: dct-press 320ms ease; }

.dct-effects {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  width: max-content;
  max-width: 100%;
  border-radius: 8px;
  background: var(--dct-effects);
  box-shadow: inset 0 0 0 0.5px var(--dct-effects-ring);
  padding: 8px 12px;
  color: var(--dct-t2);
  font-size: 12.5px;
  line-height: 18px;
}
.dct-effects .block + .block { margin-top: 1px; }

.dct-outcome {
  position: absolute;
  top: calc(100% + 14px);
  left: 24px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  border-radius: 8px;
  background: var(--dct-card);
  box-shadow: var(--dct-ring-strong), var(--dct-drop-strong), 0 0 0 0.5px var(--dct-ok-ring);
  padding: 9px 12px;
  font-size: 13px;
  line-height: 20px;
  animation: dct-in 350ms var(--dct-ease) 260ms backwards;
}
.dct-answer {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  width: 280px;
  border-radius: 8px;
  background: var(--dct-card);
  box-shadow: var(--dct-card-pop);
  padding: 9px 12px;
  font-size: 13px;
  line-height: 20px;
  animation: dct-in 350ms var(--dct-ease) 330ms backwards;
}

.dct-other { position: relative; min-height: 36px; border-radius: 8px; box-shadow: inset 0 0 0 0.5px var(--dct-other-ring); transition: box-shadow 160ms; }
.dct-other[data-open] { background: var(--dct-card); }
.dct-other:focus-within { box-shadow: inset 0 0 0 0.5px var(--dct-other-focus); }
.dct-other-btn { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; border-radius: 8px; font-size: 13px; line-height: 18px; cursor: pointer; }
.dct-other-btn:focus-visible { outline: 2px solid var(--dct-blue); outline-offset: 2px; }
.dct-field {
  display: block;
  width: calc(100% - 18px);
  height: 36px;
  resize: none;
  border: 0;
  background: transparent;
  padding: 6px 12px;
  color: var(--dct-t1);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  outline: none;
  overflow: hidden;
  transition: height 160ms var(--dct-ease);
}
.dct-field::placeholder { color: var(--dct-t3); }
.dct-sent-text { padding: 6px 12px; color: var(--dct-t1); font-size: 13px; line-height: 20px; }

.dct-flag {
  position: relative;
  margin: 0 -1px;
  padding: 1px 2px;
  border-radius: 3px;
  background: var(--dct-flag-bg);
  box-shadow: inset 0 -1px 0 var(--dct-flag-line);
  color: var(--dct-flag);
  outline: none;
  cursor: help;
  transition: background 200ms, box-shadow 200ms;
}
.dct-flag[data-shown] { background: var(--dct-flag-bg-on); box-shadow: inset 0 0 0 0.5px var(--dct-flag-line); }
.dct-note {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 8px);
  z-index: 20;
  display: block;
  width: 300px;
  margin-left: -150px;
  border-radius: 10px;
  background: var(--dct-card);
  box-shadow: var(--dct-pop);
  padding: 10px 12px 11px;
  text-align: left;
  white-space: normal;
  cursor: default;
  animation: dct-note 200ms var(--dct-ease) backwards;
}
.dct-note-head { display: flex; align-items: center; gap: 4px; color: var(--dct-note); font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.5px; text-transform: uppercase; }
.dct-note-text { display: block; margin-top: 2px; color: var(--dct-t1); font-size: 12.5px; line-height: 18px; }
.dct-note-src { display: inline-block; margin-top: 4px; border-radius: 4px; background: var(--dct-kbd); padding: 1px 7px; color: var(--dct-t2); font-size: 11.5px; line-height: 16px; }

.dct-link { fill: none; stroke: var(--dct-link); stroke-width: 0.5; stroke-dasharray: 1 1; transition: stroke 250ms, stroke-width 250ms, opacity 250ms var(--dct-ease); animation: dct-draw 420ms var(--dct-ease) backwards; }
.dct-link[data-route] { stroke: var(--dct-route); }
.dct-link[data-kind='sub'] { opacity: 0.6; }
.dct-link[data-kind='sub'][data-awake] { opacity: 1; }
.dct-link[data-tone='lit'] { opacity: 1; stroke: var(--dct-link-lit); stroke-width: 1.25; }
.dct-link[data-tone='lit'][data-route] { stroke: var(--dct-route-lit); }
.dct-link[data-tone='dim'] { opacity: 0.25; }
.dct-link[data-tone='gone'] { opacity: 0; transition-duration: 200ms; }
.dct-link[data-kind='out'] { animation-duration: 300ms; }

.dct-hint { position: absolute; left: 0; bottom: 8px; display: flex; align-items: center; gap: 4px; margin: 0; color: var(--dct-t3); font-size: 12px; line-height: 20px; animation: dct-fade 250ms var(--dct-ease) 560ms backwards; }
.dct-sep { margin: 0 4px; color: var(--dct-t4); }

.dct-empty { display: flex; min-height: 328px; flex-direction: column; align-items: center; justify-content: center; text-align: center; animation: dct-up 350ms var(--dct-ease) backwards; }
.dct-empty-icon { width: 44px; height: 44px; border-radius: 10px; box-shadow: var(--dct-ring), var(--dct-drop), 0 0 0 4px var(--dct-empty-ring); }

/* Narrow: top to bottom – branches hang off a rail under the question */
.dct-tree[data-narrow] { display: block; }
.dct-tree[data-narrow] .dct-q { width: auto; margin-top: 26px; margin-bottom: 12px; }
.dct-tree[data-narrow] .dct-rows { width: auto; margin-left: 16px; border-left: 1px solid var(--dct-link); padding: 4px 0 4px 16px; }
.dct-tree[data-narrow] .dct-row { display: block; }
.dct-tree[data-narrow] .dct-bcell { width: auto; }
.dct-tree[data-narrow] .dct-rcell { margin: 8px 0 0 20px; }
.dct-tree[data-narrow] .dct-rcell:empty { display: none; }
/* Narrow trees fold a follow-up to its question until it is the one being answered */
.dct-fq-count { display: none; margin-left: 4px; opacity: .55; }
.dct-tree[data-narrow] .dct-fu:not([data-awake]) .dct-fq-count { display: inline; }
.dct-tree[data-narrow] .dct-fu:not([data-awake]) .dct-then { display: none; }
.dct-tree[data-narrow] .dct-outcome,
.dct-tree[data-narrow] .dct-answer { position: relative; top: auto; left: auto; margin-top: 8px; }

@keyframes dct-in { from { opacity: 0; transform: translateX(-8px); } }
@keyframes dct-up { from { opacity: 0; transform: translateY(6px); } }
@keyframes dct-fade { from { opacity: 0; } }
@keyframes dct-note { from { opacity: 0; transform: translateY(4px) scale(0.99); } }
@keyframes dct-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes dct-press { 45% { transform: scale(0.98); } }
@media (prefers-reduced-motion: reduce) {
  .dct *, .dct-stage { animation: none !important; transition: none !important; }
}
</style>
