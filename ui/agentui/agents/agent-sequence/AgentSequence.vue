<script lang="ts">
const CHIP_H = 28
const FIRST = 36
const ROW = 36
const SELF_ROW = 44
const FRAME_GAP = 22
const FRAME_TAIL = 8
const LINE_Y = 25
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'
import { mss, SEQ_PALETTE, type SeqMessage, type SeqParticipant } from './sequence'

export interface AgentSequenceProps {
  participants: SeqParticipant[]
  /** In order, top to bottom */
  messages: SeqMessage[]
  title?: string
  /** false once the run is over – marks stop twinkling */
  running?: boolean
  /** The time gutter – by default there while empty and whenever a message has a time */
  times?: boolean
  formatTime?: (ms: number) => string
}

const props = withDefaults(defineProps<AgentSequenceProps>(), { running: true, times: undefined, formatTime: mss })
const emit = defineEmits<{ select: [message: SeqMessage | null] }>()

// People get all nine cells
function markOf(p: SeqParticipant) {
  if (p.kind === 'person') return undefined
  return p.mark && /^[01]{9}$/.test(p.mark) ? p.mark : filledPattern(p.id)
}

const uid = useId()

const people = computed(() => {
  let agentN = 0
  return props.participants
    .filter((p, i, all) => all.findIndex(q => q.id === p.id) === i)
    .map((p) => {
      const kind = p.kind ?? 'agent'
      const color = p.color ?? (kind === 'agent' ? SEQ_PALETTE[agentN++ % SEQ_PALETTE.length]! : kind === 'tool' ? 'var(--sqn-tool)' : 'var(--sqn-person)')
      return { ...p, kind, color }
    })
})
const colOf = computed(() => new Map(people.value.map((p, i) => [p.id, i])))
const byId = computed(() => new Map(people.value.map(p => [p.id, p])))
const msgs = computed(() => props.messages.filter((m, i, all) => colOf.value.has(m.from) && colOf.value.has(m.to) && all.findIndex(n => n.id === m.id) === i))
const timeOk = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const showTimes = computed(() => props.times ?? (msgs.value.length === 0 || msgs.value.some(m => timeOk(m.at))))

// --- Geometry: columns share the width, rows are fixed so the diagram only grows down
const viewW = ref(0)
const phone = ref(false)
const gutter = computed(() => (showTimes.value ? (msgs.value.some(m => timeOk(m.at) && m.at >= 3_600_000) ? 58 : 40) : 0))
const colW = computed(() => Math.max(phone.value ? 84 : 100, (viewW.value - gutter.value) / Math.max(1, people.value.length)))
const cx = (i: number) => gutter.value + colW.value * (i + 0.5)
const width = computed(() => Math.max(viewW.value, gutter.value + colW.value * people.value.length))

interface Row { m: SeqMessage, top: number, h: number, y: number, x1: number, x2: number, self: boolean, i: number }
const layout = computed(() => {
  let y = FIRST
  const rows: Row[] = []
  const frames: { label: string, top: number, bottom: number, left: number, right: number }[] = []
  let open: { label: string, top: number, cols: number[], bottom: number } | null = null
  const closeFrame = () => {
    if (!open) return
    frames.push({ label: open.label, top: open.top, bottom: open.bottom + 2, left: cx(Math.min(...open.cols)) - 22, right: cx(Math.max(...open.cols)) + 22 })
    y += FRAME_TAIL
    open = null
  }
  msgs.value.forEach((m, i) => {
    if (open && m.frame !== open.label) closeFrame()
    if (m.frame && !open) {
      y += FRAME_GAP
      open = { label: m.frame, top: y - 18, cols: [], bottom: y }
    }
    const a = colOf.value.get(m.from)!
    const b = colOf.value.get(m.to)!
    const self = a === b
    const h = self ? SELF_ROW : ROW
    rows.push({ m, top: y, h, y: y + (self ? 18 : LINE_Y), x1: cx(a), x2: cx(b), self, i })
    y += h
    if (open) {
      open.cols.push(a, b)
      open.bottom = y
    }
  })
  closeFrame()
  const height = y + 12

  // Bars: a call keeps its receiver working until the reply comes back
  const bars: { col: number, top: number, bottom: number, open: boolean, color: string, key: string }[] = []
  for (const r of rows) {
    if ((r.m.kind ?? 'call') !== 'call' || r.self) continue
    const who = byId.value.get(r.m.to)
    if (!who || who.kind === 'person') continue
    const reply = rows.find(x => x.m.kind === 'reply' && x.m.replyTo === r.m.id)
    bars.push({ col: colOf.value.get(r.m.to)!, top: r.y, bottom: reply?.y ?? y, open: !reply, color: who.color, key: r.m.id })
  }

  // Lifelines stop where a bar covers them
  const lives = people.value.map((p, col) => {
    const cuts = bars.filter(b => b.col === col).map(b => [b.top, b.bottom] as const).sort((x, z) => x[0] - z[0])
    const segs: { top: number, bottom: number }[] = []
    let from = CHIP_H
    for (const [t, btm] of cuts) {
      if (t > from) segs.push({ top: from, bottom: t })
      from = Math.max(from, btm)
    }
    if (height > from) segs.push({ top: from, bottom: height })
    return { col, segs }
  })
  return { rows, frames, bars, lives, height }
})

const working = computed(() => (props.running ? new Set(layout.value.bars.filter(b => b.open).map(b => people.value[b.col]!.id)) : new Set<string>()))
const failures = computed(() => msgs.value.filter(m => m.status === 'failed').length)
const runTime = computed(() => msgs.value.reduce((t, m) => (timeOk(m.at) ? Math.max(t, m.at) : t), 0))

const colorOfMsg = (m: SeqMessage) => (m.status === 'failed' ? 'var(--sqn-red)' : m.status === 'waiting' ? 'var(--sqn-amber)' : byId.value.get(m.from)!.color)
const lastCol = (r: Row) => colOf.value.get(r.m.from) === people.value.length - 1

// --- New messages draw themselves in; the ones there at mount simply show
const fresh = ref(new Set<string>())
const seen = new Set<string>()
const announce = ref('')
let mounted = false
watch(msgs, (list) => {
  const next = new Set<string>()
  for (const m of list) {
    if (seen.has(m.id)) continue
    seen.add(m.id)
    if (!mounted) continue
    next.add(m.id)
    announce.value = msgLabel(m)
  }
  if (next.size) fresh.value = new Set([...fresh.value, ...next])
}, { immediate: true })

const scroller = ref<HTMLElement>()
const fade = ref({ left: false, right: false })
function onScroll() {
  const el = scroller.value
  if (!el) return
  fade.value = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
  if (card.value && !inView()) closeCard(false)
}
let ro: ResizeObserver | undefined
onMounted(() => {
  mounted = true
  const el = scroller.value!
  const update = () => {
    viewW.value = el.clientWidth
    phone.value = window.matchMedia('(max-width: 639px)').matches
    onScroll()
  }
  ro = new ResizeObserver(update)
  ro.observe(el)
  update()
})
onBeforeUnmount(() => ro?.disconnect())

// --- Cards: a participant's under its chip, a message's beside its tag
type Card = { type: 'person', id: string } | { type: 'msg', id: string }
const card = ref<Card | null>(null)
let opener: HTMLElement | null = null
const cardPos = ref({ left: 0, top: 0 })
const CARD_W = 260
function openCard(c: Card, el: HTMLElement) {
  if (card.value && card.value.type === c.type && card.value.id === c.id) return closeCard()
  card.value = c
  opener = el
  const sc = scroller.value!
  if (c.type === 'person') {
    const i = colOf.value.get(c.id)!
    cardPos.value = { left: Math.min(Math.max(cx(i) - CARD_W / 2, sc.scrollLeft + 8), sc.scrollLeft + sc.clientWidth - CARD_W - 8), top: CHIP_H + 8 }
  }
  else {
    const r = layout.value.rows.find(x => x.m.id === c.id)!
    const mid = r.self ? r.x1 + 30 : (r.x1 + r.x2) / 2
    let left = r.self ? r.x1 + 40 : mid + 80
    if (left + CARD_W > sc.scrollLeft + sc.clientWidth - 8) left = Math.max(sc.scrollLeft + 8, (r.self ? r.x1 : mid - 80) - CARD_W - 8)
    if (phone.value) left = Math.max(sc.scrollLeft + 8, Math.min(mid - CARD_W / 2, sc.scrollLeft + sc.clientWidth - CARD_W - 8))
    cardPos.value = { left, top: phone.value ? r.y + 8 : r.y - 26 }
    emit('select', r.m)
  }
  nextTick(() => document.getElementById(`${uid}-card`)?.focus())
}
function closeCard(refocus = true) {
  if (card.value?.type === 'msg') emit('select', null)
  card.value = null
  if (refocus) opener?.focus()
  opener = null
}
function inView() {
  const sc = scroller.value
  if (!sc) return true
  return cardPos.value.left + CARD_W > sc.scrollLeft && cardPos.value.left < sc.scrollLeft + sc.clientWidth
}
const cardMsg = computed(() => (card.value?.type === 'msg' ? msgs.value.find(m => m.id === card.value!.id) : undefined))
const cardPerson = computed(() => (card.value?.type === 'person' ? byId.value.get(card.value.id) : undefined))
const replyOf = (m: SeqMessage) => msgs.value.find(x => x.kind === 'reply' && x.replyTo === m.id)
const callOf = (m: SeqMessage) => (m.replyTo ? msgs.value.find(x => x.id === m.replyTo) : undefined)
const tookLabel = (m: SeqMessage) => {
  const other = m.kind === 'reply' ? callOf(m) : replyOf(m)
  if (!other || !timeOk(other.at) || !timeOk(m.at)) return null
  return props.formatTime(Math.abs(m.at - other.at))
}

// --- Messages: one tab stop, ↑/↓ walk them
const focusId = ref<string | null>(null)
const tabStop = computed(() => (msgs.value.some(m => m.id === focusId.value) ? focusId.value : msgs.value[0]?.id ?? null))
const rowEls = new Map<string, HTMLElement>()
function setRow(id: string, el: unknown) {
  if (el instanceof HTMLElement) rowEls.set(id, el)
  else rowEls.delete(id)
}
function onRowKey(e: KeyboardEvent) {
  const list = msgs.value
  const at = list.findIndex(m => m.id === tabStop.value)
  let next: number
  if (e.key === 'ArrowDown') next = Math.min(list.length - 1, at + 1)
  else if (e.key === 'ArrowUp') next = Math.max(0, at - 1)
  else if (e.key === 'Home') next = 0
  else if (e.key === 'End') next = list.length - 1
  else return
  e.preventDefault()
  const id = list[next]?.id
  if (!id) return
  focusId.value = id
  rowEls.get(id)?.focus()
}
function msgLabel(m: SeqMessage) {
  const from = byId.value.get(m.from)?.name ?? m.from
  const to = byId.value.get(m.to)?.name ?? m.to
  const status = m.status === 'failed' ? ', Failed' : m.status === 'waiting' ? ', waiting for a person' : ''
  const kind = m.kind === 'reply' ? ' (reply)' : ''
  return `${from} to ${to}${kind}: ${m.label}${status}${timeOk(m.at) ? `, ${props.formatTime(m.at)}` : ''}`
}
</script>

<template>
  <section class="sqn min-w-0 text-[13px] leading-5 text-[var(--sqn-text)]" :aria-labelledby="title ? `${uid}-title` : undefined">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <header v-if="title" class="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h3 :id="`${uid}-title`" class="m-0 text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <p class="m-0 flex gap-2.5 text-xs text-[var(--sqn-muted)] tabular-nums">
        <span v-if="working.size" class="text-[var(--sqn-blue)]">{{ working.size }} working</span>
        <span v-if="failures && !working.size" class="text-[var(--sqn-red)]">{{ failures }} {{ failures === 1 ? 'failure' : 'failures' }}</span>
        <span>{{ msgs.length }} {{ msgs.length === 1 ? 'message' : 'messages' }}</span>
        <span v-if="runTime">{{ formatTime(runTime) }}</span>
      </p>
    </header>

    <div class="relative pt-0.5">
      <div ref="scroller" class="relative overflow-x-auto overflow-y-hidden [scrollbar-width:thin]" @scroll.passive="onScroll">
        <div class="relative" :style="{ width: `${width}px`, height: `${layout.height}px` }">
          <!-- Frames -->
          <div
            v-for="(f, i) in layout.frames"
            :key="`f-${i}`"
            class="sqn-frame absolute rounded-lg"
            :style="{ left: `${f.left}px`, top: `${f.top}px`, width: `${f.right - f.left}px`, height: `${f.bottom - f.top}px` }"
          >
            <span class="sqn-frame absolute top-1 left-1.5 z-[1] rounded px-[5px] text-[10px] leading-[14px] font-medium tracking-[0.5px] text-[var(--sqn-muted)] uppercase">{{ f.label }}</span>
          </div>

          <!-- Lifelines -->
          <template v-for="l in layout.lives" :key="`l-${l.col}`">
            <i
              v-for="(s, j) in l.segs"
              :key="j"
              class="sqn-life absolute w-px"
              :style="{ left: `${cx(l.col) - 0.5}px`, top: `${s.top}px`, height: `${s.bottom - s.top}px` }"
            />
          </template>

          <!-- Bars -->
          <span
            v-for="b in layout.bars"
            :key="b.key"
            class="sqn-bar absolute w-1.5 overflow-hidden rounded-[3px]"
            :class="[b.open && running && 'sqn-open', fresh.has(b.key) && 'sqn-grow']"
            :style="{ left: `${cx(b.col) - 3}px`, top: `${b.top}px`, height: `${Math.max(6, b.bottom - b.top)}px`, '--sqn-c': b.color }"
          />

          <!-- Messages -->
          <ol class="m-0 list-none p-0" :aria-label="title ? `Messages in ${title}` : 'Messages'" @keydown="onRowKey">
            <li v-for="r in layout.rows" :key="r.m.id" :style="{ '--sqn-c': colorOfMsg(r.m) }">
              <button
                :ref="el => setRow(r.m.id, el)"
                type="button"
                class="sqn-row absolute left-0 cursor-pointer rounded-md outline-none"
                :style="{ top: `${r.top}px`, width: `${width}px`, height: `${r.h}px` }"
                :tabindex="tabStop === r.m.id ? 0 : -1"
                :aria-label="msgLabel(r.m)"
                aria-haspopup="dialog"
                :aria-expanded="card?.type === 'msg' && card.id === r.m.id"
                @click="openCard({ type: 'msg', id: r.m.id }, $event.currentTarget as HTMLElement)"
                @focus="focusId = r.m.id"
              />
              <span
                v-if="showTimes && timeOk(r.m.at)"
                class="pointer-events-none absolute left-0 w-[30px] text-right text-[11px] leading-4 text-[var(--sqn-dim)] tabular-nums"
                :style="{ top: `${r.top + (r.self ? 10 : 17)}px` }"
                aria-hidden="true"
              >{{ formatTime(r.m.at) }}</span>

              <!-- A self message loops back to its own lifeline -->
              <svg
                v-if="r.self"
                class="pointer-events-none absolute overflow-visible"
                :class="[lastCol(r) && '-scale-x-100', fresh.has(r.m.id) && 'sqn-loop']"
                :style="{ left: `${lastCol(r) ? r.x1 - 22 : r.x1 + 4}px`, top: `${r.top + 5}px` }"
                width="18"
                height="26"
                aria-hidden="true"
              >
                <!-- Faint where it leaves, full where it lands -->
                <linearGradient :id="`${uid}-loop-${r.i}`" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stop-color="var(--sqn-c)" stop-opacity="0.1" />
                  <stop offset="1" stop-color="var(--sqn-c)" stop-opacity="0.8" />
                </linearGradient>
                <path d="M0 1H10a6 6 0 0 1 6 6V19a6 6 0 0 1-6 6H1" fill="none" :stroke="`url(#${uid}-loop-${r.i})`" pathLength="1" />
              </svg>
              <span
                v-else
                class="pointer-events-none absolute h-2.5"
                :style="{ left: `${Math.min(r.x1, r.x2) + 4}px`, top: `${r.y - 5}px`, width: `${Math.abs(r.x2 - r.x1) - 8}px` }"
                aria-hidden="true"
              >
                <i
                  class="absolute top-[5px] h-px"
                  :class="[r.m.kind === 'reply' ? 'sqn-dash' : 'bg-[var(--sqn-line)]', r.x2 > r.x1 ? 'sqn-fade-r' : 'sqn-fade-l', fresh.has(r.m.id) && (r.x2 > r.x1 ? 'sqn-draw-r' : 'sqn-draw-l')]"
                  :style="r.m.status === 'failed' ? (r.x2 > r.x1 ? { left: 0, right: '9px' } : { left: '9px', right: 0 }) : { left: 0, right: 0 }"
                />
                <svg v-if="r.m.status === 'failed'" class="absolute top-0.5 size-[7px]" :class="[r.x2 > r.x1 ? 'right-0' : 'left-0', fresh.has(r.m.id) && 'sqn-late']" viewBox="0 0 7 7" fill="none" stroke="var(--sqn-line)" stroke-width="1.25"><path d="M1 1l5 5M6 1 1 6" /></svg>
                <span
                  v-if="fresh.has(r.m.id)"
                  class="sqn-tip absolute top-[3px] h-1 w-[30px] rounded-sm"
                  :class="r.x2 > r.x1 ? 'sqn-tip-r' : 'sqn-tip-l'"
                  :style="{ '--w': `${Math.abs(r.x2 - r.x1) - 8}px` }"
                />
              </span>
              <span
                v-if="fresh.has(r.m.id)"
                class="sqn-ripple pointer-events-none absolute size-9 rounded-full"
                :style="r.self ? { left: `${r.x1 - 18}px`, top: `${r.y - 18}px` } : { left: `${r.x2 - 4 * Math.sign(r.x2 - r.x1) - 18}px`, top: `${r.y - 18}px` }"
              />

              <span
                v-if="r.m.label"
                class="pointer-events-none absolute flex text-xs leading-[18px] whitespace-nowrap"
                :class="[fresh.has(r.m.id) && 'sqn-rise', r.self ? (lastCol(r) ? 'justify-end' : '') : 'justify-center px-1.5']"
                :style="r.self
                  ? { top: `${r.top + 9}px`, ...(lastCol(r) ? { right: `${width - r.x1 + 30}px` } : { left: `${r.x1 + 30}px` }), maxWidth: `${colW * 1.8}px` }
                  : { top: `${r.top + 2}px`, left: `${Math.min(r.x1, r.x2) - colW / 2}px`, width: `${Math.abs(r.x2 - r.x1) + colW}px` }"
                :title="r.m.label"
                aria-hidden="true"
              >
                <span class="sqn-tag inline-flex min-w-0 items-center gap-1 rounded-[5px] px-1.5">
                  <UIcon v-if="r.m.status === 'waiting'" name="i-lucide-hand" class="size-3 shrink-0" />
                  <span class="truncate">{{ r.m.label }}</span>
                </span>
              </span>
            </li>
          </ol>

          <!-- Participants -->
          <button
            v-for="(p, i) in people"
            :key="p.id"
            type="button"
            class="sqn-chip absolute top-0 inline-flex h-7 max-w-[calc(var(--w)-4px)] -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-[7px] pr-[9px] pl-1.5 text-xs leading-4 font-medium outline-none after:absolute after:-inset-2 pointer-coarse:after:content-['']"
            :style="{ left: `${cx(i)}px`, '--w': `${colW}px` }"
            :aria-label="`${p.name}${p.model ? `, ${p.model}` : ''}${working.has(p.id) ? ', working' : ''}`"
            aria-haspopup="dialog"
            :aria-expanded="card?.type === 'person' && card.id === p.id"
            @click="openCard({ type: 'person', id: p.id }, $event.currentTarget as HTMLElement)"
          >
            <span class="flex size-4 shrink-0 items-center justify-center">
              <UIcon v-if="p.logo" :name="p.logo" class="size-3.5 text-highlighted" />
              <PixelMark v-else :cells="markOf(p)" :color="p.color" :size="16" :twinkle="working.has(p.id)" twinkle-all :dim="0.25" />
            </span>
            <span class="truncate">{{ p.name }}</span>
          </button>

          <!-- Card -->
          <div
            v-if="card && (cardMsg || cardPerson)"
            :id="`${uid}-card`"
            role="dialog"
            :aria-label="cardMsg ? cardMsg.label || 'Message' : cardPerson!.name"
            tabindex="-1"
            class="sqn-pop absolute z-20 rounded-xl bg-[var(--sqn-card)] p-3 shadow-lg ring ring-default outline-none"
            :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px`, width: `${CARD_W}px` }"
            @keydown.esc.stop="closeCard()"
          >
            <div class="flex items-start gap-2">
              <div class="min-w-0 flex-1">
                <template v-if="cardMsg">
                  <p class="m-0 text-xs text-muted">
                    {{ byId.get(cardMsg.from)?.name }} → {{ byId.get(cardMsg.to)?.name }}
                    <template v-if="timeOk(cardMsg.at)">
                      · {{ formatTime(cardMsg.at) }}
                    </template>
                  </p>
                  <p class="mt-0.5 mb-0 font-medium break-words text-highlighted" dir="auto">
                    {{ cardMsg.label || '–' }}
                  </p>
                </template>
                <template v-else-if="cardPerson">
                  <p class="m-0 flex items-center gap-2 font-medium text-highlighted">
                    {{ cardPerson.name }}
                    <span v-if="cardPerson.model" class="rounded-md bg-elevated px-1.5 py-px text-[11px] font-medium text-muted">{{ cardPerson.model }}</span>
                  </p>
                  <p class="mt-0.5 mb-0 text-xs text-muted capitalize">
                    {{ cardPerson.kind }}{{ working.has(cardPerson.id) ? ' · working' : '' }}
                  </p>
                </template>
              </div>
              <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Close" class="pointer-coarse:p-2" @click="closeCard()" />
            </div>
            <template v-if="cardMsg">
              <p v-if="cardMsg.status === 'failed'" class="mt-2 mb-0 flex items-center gap-1 text-xs font-medium text-[var(--sqn-red)]">
                <UIcon name="i-lucide-x" class="size-3" />Failed
              </p>
              <p v-if="cardMsg.status === 'waiting'" class="mt-2 mb-0 text-xs font-medium text-[var(--sqn-amber)]">
                Waiting for a person
              </p>
              <pre v-if="cardMsg.detail" class="mt-2 mb-0 max-h-40 overflow-auto rounded-lg bg-muted p-2 font-mono text-[11.5px] whitespace-pre-wrap text-default">{{ cardMsg.detail }}</pre>
              <p v-if="tookLabel(cardMsg)" class="mt-2 mb-0 text-xs text-muted">
                {{ cardMsg.kind === 'reply' ? 'Came back after' : 'Answered after' }} {{ tookLabel(cardMsg) }}
              </p>
              <p v-else-if="cardMsg.kind !== 'reply' && !replyOf(cardMsg) && byId.get(cardMsg.to)?.kind !== 'person' && cardMsg.from !== cardMsg.to" class="mt-2 mb-0 text-xs text-muted">
                No reply yet
              </p>
            </template>
            <template v-else-if="cardPerson">
              <p v-if="cardPerson.description" class="mt-2 mb-0 text-xs text-default" dir="auto">
                {{ cardPerson.description }}
              </p>
              <p class="mt-2 mb-0 text-xs text-muted tabular-nums">
                {{ msgs.filter(m => m.from === cardPerson!.id).length }} sent · {{ msgs.filter(m => m.to === cardPerson!.id).length }} received
              </p>
            </template>
          </div>
        </div>
      </div>
      <div class="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-[var(--ui-bg-muted)] to-transparent transition-opacity" :class="fade.left ? 'opacity-100' : 'opacity-0'" />
      <div class="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[var(--ui-bg-muted)] to-transparent transition-opacity" :class="fade.right ? 'opacity-100' : 'opacity-0'" />
    </div>
  </section>
</template>

<style>
.sqn {
  --sqn-card: var(--ui-bg);
  --sqn-text: rgb(0 0 0 / 0.61);
  --sqn-muted: rgb(0 0 0 / 0.45);
  --sqn-dim: rgb(0 0 0 / 0.3);
  --sqn-edge: rgb(0 0 0 / 0.12);
  --sqn-life: rgb(0 0 0 / 0.14);
  --sqn-mix: #000;
  --sqn-person: rgb(0 0 0 / 0.88);
  --sqn-tool: rgb(0 0 0 / 0.45);
  --sqn-blue: rgb(0 109 203 / 0.95);
  --sqn-red: #f04438;
  --sqn-amber: #d97706;
  --sqn-a1: rgb(0 96 226 / 0.78);
  --sqn-a2: rgb(166 81 240 / 0.85);
  --sqn-a3: rgb(20 179 240 / 0.85);
  --sqn-a4: rgb(236 72 153 / 0.85);
  --sqn-a5: rgb(249 115 22 / 0.85);
  --sqn-a6: rgb(34 197 94 / 0.85);
  --sqn-a7: rgb(234 179 8 / 0.85);
}
.dark .sqn, [data-theme="dark"] .sqn {
  --sqn-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --sqn-text: rgb(255 255 255 / 0.62);
  --sqn-muted: rgb(255 255 255 / 0.46);
  --sqn-dim: rgb(255 255 255 / 0.32);
  --sqn-edge: rgb(255 255 255 / 0.14);
  --sqn-life: rgb(255 255 255 / 0.16);
  --sqn-mix: #fff;
  --sqn-person: rgb(255 255 255 / 0.9);
  --sqn-tool: rgb(255 255 255 / 0.5);
  --sqn-blue: #6cbcff;
  --sqn-red: #ff6b61;
  --sqn-amber: #fbbf24;
  --sqn-a1: rgb(77 141 255 / 0.85);
}
.sqn li { --sqn-line: color-mix(in srgb, var(--sqn-c) 85%, transparent); }
.sqn-frame { background: var(--sqn-card); box-shadow: inset 0 0 0 0.5px var(--sqn-edge); }
.sqn-frame > span { box-shadow: 0 0 0 0.5px var(--sqn-edge); }
.sqn-chip {
  background: var(--sqn-card);
  color: var(--sqn-person);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
}
.dark .sqn-chip, [data-theme="dark"] .sqn-chip { box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4); }
.sqn-life { background: repeating-linear-gradient(var(--sqn-life) 0 3px, transparent 3px 7px); }
.sqn-fade-r { mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.1), #000); }
.sqn-fade-l { mask-image: linear-gradient(270deg, rgb(0 0 0 / 0.1), #000); }
.sqn-dash { background: repeating-linear-gradient(270deg, var(--sqn-line) 0 3px, transparent 3px 6px); }
.sqn-tag {
  background: color-mix(in srgb, var(--sqn-c) 11%, var(--sqn-card));
  color: color-mix(in srgb, var(--sqn-c) 72%, var(--sqn-mix));
}
.sqn-bar {
  background: color-mix(in srgb, var(--sqn-c) 14%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--sqn-c) 55%, transparent);
  transition: height 360ms cubic-bezier(0.32, 0.72, 0.24, 1);
}
.sqn-open::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(transparent, color-mix(in srgb, var(--sqn-c) 70%, transparent), transparent) 0 0 / 100% 40px no-repeat;
  animation: sqn-sweep 1.4s linear infinite;
}
@keyframes sqn-sweep { from { background-position: 0 -40px; } to { background-position: 0 calc(100% + 40px); } }
.sqn-row:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-primary); }
.sqn-chip:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.sqn-draw-r { animation: sqn-draw-r 340ms cubic-bezier(0.32, 0.72, 0.24, 1) both; }
.sqn-draw-l { animation: sqn-draw-l 340ms cubic-bezier(0.32, 0.72, 0.24, 1) both; }
.sqn-tip { opacity: 0; animation: sqn-tip-r 340ms cubic-bezier(0.32, 0.72, 0.24, 1); }
.sqn-tip-r { right: 0; background: linear-gradient(90deg, transparent, var(--sqn-line)); }
.sqn-tip-l { left: 0; background: linear-gradient(270deg, transparent, var(--sqn-line)); animation-name: sqn-tip-l; }
.sqn-loop path { stroke-dasharray: 1; animation: sqn-loop 340ms cubic-bezier(0.32, 0.72, 0.24, 1) both; }
.sqn-ripple { opacity: 0; background: color-mix(in srgb, var(--sqn-c) 45%, transparent); animation: sqn-ripple 680ms ease-out; }
.sqn-rise { animation: sqn-rise 200ms ease-out 140ms backwards; }
.sqn-late { animation: sqn-fade 200ms ease 380ms backwards; }
.sqn-grow { transform-origin: top; animation: sqn-grow 420ms cubic-bezier(0.32, 0.72, 0.24, 1) 380ms backwards; }
.sqn-pop { animation: sqn-pop 200ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes sqn-draw-r { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
@keyframes sqn-draw-l { from { clip-path: inset(0 0 0 100%); } to { clip-path: inset(0); } }
@keyframes sqn-tip-r { 0% { translate: calc(30px - var(--w, 100%)) 0; opacity: 1; } 85% { opacity: 1; } 100% { translate: 0 0; opacity: 0; } }
@keyframes sqn-tip-l { 0% { translate: calc(var(--w, 100%) - 30px) 0; opacity: 1; } 85% { opacity: 1; } 100% { translate: 0 0; opacity: 0; } }
@keyframes sqn-loop { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes sqn-ripple { 0%, 48% { opacity: 1; scale: 0.12; } 100% { opacity: 0; scale: 1; } }
@keyframes sqn-rise { from { opacity: 0; translate: 0 3px; } }
@keyframes sqn-pop { from { opacity: 0; transform: translateY(4px); } }
@keyframes sqn-fade { from { opacity: 0; } }
@keyframes sqn-grow { from { scale: 1 0; } }
@media (prefers-reduced-motion: reduce) {
  .sqn *, .sqn *::before, .sqn *::after { animation: none !important; transition: none !important; }
}
</style>
