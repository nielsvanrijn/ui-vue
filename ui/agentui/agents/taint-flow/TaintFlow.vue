<script lang="ts">
const CHIP_H = 28
const BODY = CHIP_H + 10
const ROW = 40
const LINE = 29
const GUTTER = 28
const MIN_COL = 128
const CARD_W = 300
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import TaintMark from './TaintMark.vue'
import { TAINT_PALETTE, traceTaint, type TaintMessage, type TaintParticipant } from './taint'

export interface TaintFlowProps {
  participants: TaintParticipant[]
  /** The run in order, top to bottom */
  messages: TaintMessage[]
  /** false once the run is over – open bars stop shimmering */
  running?: boolean
  /** The guardrail's name in a blocked message's card */
  guard?: string
  title?: string
}

const props = withDefaults(defineProps<TaintFlowProps>(), { running: true, guard: 'Guardrail', title: 'Taint flow' })

const uid = useId()

const people = computed(() => {
  let agentN = 0
  return props.participants
    .filter((p, i, all) => all.findIndex(q => q.id === p.id) === i)
    .map((p) => {
      const kind = p.kind ?? 'agent'
      const color = p.color ?? (kind === 'agent' ? TAINT_PALETTE[agentN++ % TAINT_PALETTE.length]! : '')
      return { ...p, kind, color }
    })
})
const byId = computed(() => new Map(people.value.map(p => [p.id, p])))
const colOf = computed(() => new Map(people.value.map((p, i) => [p.id, i])))
const msgs = computed(() => props.messages.filter((m, i, all) => byId.value.has(m.from) && byId.value.has(m.to) && all.findIndex(n => n.id === m.id) === i))
const trace = computed(() => traceTaint(byId.value, msgs.value))

// --- Geometry
const viewW = ref(0)
const colW = computed(() => Math.max(MIN_COL, (viewW.value - GUTTER) / Math.max(1, people.value.length)))
const cx = (i: number) => GUTTER + colW.value * (i + 0.5)
const width = computed(() => Math.max(viewW.value, GUTTER + colW.value * people.value.length))
const lineY = (step: number) => BODY + (step - 1) * ROW + LINE
const bodyH = computed(() => msgs.value.length * ROW + 8)
const height = computed(() => BODY + bodyH.value)

const taintY = (id: string) => {
  const s = trace.value.agentStep.get(id)
  return s === undefined ? Infinity : lineY(s)
}

// A call keeps its receiver busy until the reply: by replyTo, or the last open call between the two
const bars = computed(() => {
  const open: { m: TaintMessage, top: number, bottom: number | null }[] = []
  for (const r of trace.value.rows) {
    const { m } = r
    if (m.kind === 'reply') {
      let call = m.replyTo ? open.find(c => c.m.id === m.replyTo && c.bottom === null) : undefined
      if (!m.replyTo) {
        for (const c of open) {
          if (c.bottom === null && c.m.from === m.to && c.m.to === m.from) call = c
        }
      }
      if (call) call.bottom = lineY(r.step)
      continue
    }
    if (m.blocked || m.from === m.to || byId.value.get(m.to)!.kind === 'person') continue
    open.push({ m, top: lineY(r.step), bottom: null })
  }
  const end = height.value - 4
  return open.flatMap((b) => {
    const who = byId.value.get(b.m.to)!
    const bottom = b.bottom ?? end
    const base = { col: colOf.value.get(who.id)!, isOpen: b.bottom === null, key: b.m.id }
    if (who.untrusted) return [{ ...base, top: b.top, bottom, tone: 'red', round: 'both' }]
    if (who.kind !== 'agent') return [{ ...base, top: b.top, bottom, tone: 'tool', round: 'both' }]
    const t = taintY(who.id)
    if (t <= b.top) return [{ ...base, top: b.top, bottom, tone: 'red', round: 'both' }]
    if (t >= bottom) return [{ ...base, top: b.top, bottom, tone: who.color, round: 'both' }]
    return [
      { ...base, top: b.top, bottom: t, tone: who.color, round: 'top' },
      { ...base, key: `${b.m.id}-t`, top: t, bottom, tone: 'red', round: 'bottom' },
    ]
  })
})

// Lifelines run under the chips, skip the bars and turn red where an agent read the taint
// Agents with an open bar are at work: their mark twinkles
const busy = computed(() => new Set(props.running ? bars.value.filter(b => b.isOpen).map(b => people.value[b.col]!.id) : []))

const lifelines = computed(() => people.value.flatMap((p, i) => {
  const cuts = bars.value.filter(b => b.col === i).map(b => [b.top, b.bottom] as const).sort((a, b) => a[0] - b[0])
  const spans: [number, number][] = []
  let y = CHIP_H
  for (const [a, b] of cuts) {
    if (a > y) spans.push([y, a])
    y = Math.max(y, b)
  }
  if (y < height.value) spans.push([y, height.value])
  const t = p.kind === 'agent' ? taintY(p.id) : Infinity
  return spans.flatMap(([a, b]) => (t > a && t < b ? [[a, t, false], [t, b, true]] : [[a, b, t <= a]]) as [number, number, boolean][])
    .map(([a, b, red]) => ({ key: `${p.id}:${a}:${red}`, x: cx(i), top: a, h: b - a, red }))
}))

const rows = computed(() => trace.value.rows.map((r) => {
  const a = colOf.value.get(r.m.from)!
  const b = colOf.value.get(r.m.to)!
  const dir = Math.sign(b - a) || 1
  const x1 = cx(a)
  const x2 = r.m.blocked ? cx(b) - dir * 24 : cx(b)
  const from = byId.value.get(r.m.from)!
  const tone = r.origin !== null ? 'red' : from.kind === 'person' ? 'ink' : from.kind === 'agent' ? from.color : 'tool'
  return { ...r, x1, x2, dir, y: lineY(r.step), mid: (cx(a) + cx(b)) / 2, tone, shieldX: cx(b) - dir * 15, end: cx(b) }
}))
const toneVar = (t: string) => (t === 'red' ? 'var(--tnf-red)' : t === 'ink' || t === 'tool' ? 'var(--tnf-fg)' : t)

const originName = (step: number) => byId.value.get(msgs.value[step - 1]?.from ?? '')?.name ?? ''
function msgLabel(r: { m: TaintMessage, step: number, origin: number | null }) {
  const from = byId.value.get(r.m.from)!.name
  const to = byId.value.get(r.m.to)!.name
  const state = r.m.blocked ? `, blocked: ${r.m.blocked}` : r.origin !== null ? `, tainted from step ${r.origin}` : ''
  return `Step ${r.step}: ${from} to ${to}, ${r.m.label}${state}`
}

// --- New messages draw in; the ones there at mount simply show
const fresh = ref(new Set<string>())
const seen = new Set<string>()
const mounted = ref(false)
watch(msgs, (list) => {
  if (!list.length) {
    seen.clear()
    fresh.value = new Set()
    return
  }
  const next = list.filter(m => !seen.has(m.id)).map(m => m.id)
  next.forEach(id => seen.add(id))
  if (mounted.value && next.length) fresh.value = new Set([...fresh.value, ...next])
}, { immediate: true })

const scroller = ref<HTMLElement>()
const fade = ref({ left: false, right: false })
function onScroll() {
  const el = scroller.value
  if (!el) return
  fade.value = { left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 }
}
let ro: ResizeObserver | undefined
onMounted(() => {
  mounted.value = true
  const el = scroller.value!
  const update = () => {
    viewW.value = el.clientWidth - 16
    onScroll()
    placeCard()
  }
  ro = new ResizeObserver(update)
  ro.observe(el)
  update()
})

// --- Card: a popover in the top layer, under the message's line
const cardId = ref<string | null>(null)
const cardEl = ref<HTMLElement>()
const cardPos = ref({ left: 0, top: 0 })
const btnEls = new Map<string, HTMLElement>()
function setBtn(id: string, el: unknown) {
  if (el instanceof HTMLElement) btnEls.set(id, el)
  else btnEls.delete(id)
}
const cardRow = computed(() => rows.value.find(r => r.m.id === cardId.value))
function placeCard() {
  const r = cardRow.value
  const btn = r && btnEls.get(r.m.id)
  if (!r || !btn) return
  const box = btn.getBoundingClientRect()
  const left = box.left + r.mid - CARD_W / 2
  cardPos.value = {
    left: Math.min(Math.max(8, left), window.innerWidth - CARD_W - 8),
    top: box.top + LINE + 15,
  }
}
async function toggleCard(id: string) {
  if (cardId.value === id) return closeCard(false)
  cardId.value = id
  await nextTick()
  placeCard()
  const el = cardEl.value
  if (el && 'showPopover' in el && !el.matches(':popover-open')) el.showPopover()
}
function closeCard(refocus = true) {
  const id = cardId.value
  const el = cardEl.value
  if (el && 'hidePopover' in el && el.matches(':popover-open')) el.hidePopover()
  cardId.value = null
  if (refocus && id) btnEls.get(id)?.focus()
}
function onDocDown(e: PointerEvent) {
  if (!cardId.value) return
  const t = e.target as Node
  if (cardEl.value?.contains(t) || btnEls.get(cardId.value)?.contains(t)) return
  closeCard(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && cardId.value) {
    e.preventDefault()
    closeCard()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onDocDown)
  document.addEventListener('keydown', onKey)
  window.addEventListener('scroll', placeCard, { capture: true, passive: true })
})
onBeforeUnmount(() => {
  ro?.disconnect()
  document.removeEventListener('pointerdown', onDocDown)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', placeCard, { capture: true })
})
watch(msgs, () => {
  if (cardId.value && !cardRow.value) closeCard(false)
  else nextTick(placeCard)
})
</script>

<template>
  <section class="tnf min-w-0 text-[13px] leading-5 text-[var(--tnf-text)]" :aria-label="title">
    <header class="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 leading-6">
      <span class="min-w-0 truncate font-medium text-[var(--tnf-title)]">{{ title }}</span>
      <span role="status" class="flex text-xs leading-5">
        <span v-if="trace.first !== null" :key="`t${trace.first}`" class="tnf-pill tnf-fade" data-tone="red">
          <i class="tnf-dot" />Tainted from step {{ trace.first }}
        </span>
        <span v-else-if="msgs.length" key="clean" class="tnf-pill tnf-fade" data-tone="green">
          <i class="tnf-dot" />No taint
        </span>
      </span>
    </header>

    <div class="relative -mx-2">
      <div
        ref="scroller"
        class="tnf-scroll overflow-x-auto overflow-y-hidden px-2 py-1.5 [scrollbar-width:thin]"
        :data-fade-left="fade.left || undefined"
        :data-fade-right="fade.right || undefined"
        @scroll.passive="onScroll"
      >
        <div class="tnf-plot relative" :style="{ width: `${width}px`, height: `${height}px` }">
          <!-- Participants -->
          <ul class="m-0 list-none p-0" aria-label="Participants">
            <li
              v-for="(p, i) in people"
              :key="p.id"
              class="tnf-chip absolute top-0 inline-flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-[7px] pr-2 pl-1.5 font-medium whitespace-nowrap"
              :class="p.untrusted ? 'tnf-chip-bad' : trace.agentStep.has(p.id) && 'tnf-chip-red'"
              :style="{ left: `${cx(i)}px`, maxWidth: `${colW - 6}px` }"
            >
              <span v-if="p.logo || p.kind === 'source'" class="grid size-4 shrink-0 place-items-center">
                <UIcon :name="p.logo ?? 'i-lucide-globe'" class="size-3.5" />
              </span>
              <TaintMark
                v-else
                :id="p.id"
                :mark="p.mark"
                :full="p.kind === 'person'"
                :busy="p.kind === 'agent' && busy.has(p.id)"
                :color="trace.agentStep.has(p.id) ? 'var(--tnf-red)' : p.kind === 'person' ? 'var(--tnf-ink)' : p.kind === 'agent' ? p.color : 'var(--tnf-muted)'"
              />
              <span class="truncate">{{ p.name }}</span>
              <span v-if="trace.agentStep.has(p.id)" class="sr-only">, tainted from step {{ trace.agentStep.get(p.id) }}</span>
              <span v-else-if="p.untrusted" class="sr-only">, untrusted</span>
            </li>
          </ul>

          <!-- Lifelines: the growing plot uncovers them -->
          <div class="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <i
              v-for="l in lifelines"
              :key="l.key"
              class="tnf-life absolute w-px"
              :class="[l.red && 'tnf-life-red', mounted && 'tnf-down']"
              :style="{ left: `${l.x}px`, top: `${l.top}px`, height: `${l.h}px` }"
            />
          </div>

          <!-- Bars -->
          <span
            v-for="b in bars"
            :key="b.key"
            class="tnf-bar absolute w-1.5 -translate-x-1/2 overflow-hidden"
            :class="[
              `tnf-r-${b.round}`,
              b.tone === 'tool' ? 'tnf-bar-tool' : b.tone === 'red' && 'tnf-bar-red',
              b.isOpen && running && 'tnf-open',
              fresh.has(b.key) ? 'tnf-grow' : b.key.endsWith('-t') && mounted && 'tnf-down-slow',
            ]"
            :style="{ 'left': `${cx(b.col)}px`, 'top': `${b.top}px`, 'height': `${Math.max(4, b.bottom - b.top)}px`, '--c': b.tone === 'tool' ? 'var(--tnf-fg)' : b.tone === 'red' ? 'var(--tnf-red)' : b.tone }"
          />

          <!-- Messages -->
          <ol class="m-0 list-none p-0" aria-label="Messages">
            <li v-for="r in rows" :key="r.m.id">
              <button
                :ref="el => setBtn(r.m.id, el)"
                type="button"
                class="tnf-row absolute inset-x-0 cursor-pointer rounded-md outline-none"
                :style="{ top: `${r.y - LINE}px`, height: `${ROW}px` }"
                :aria-label="msgLabel(r)"
                aria-haspopup="dialog"
                :aria-expanded="cardId === r.m.id"
                :aria-controls="cardId === r.m.id ? `${uid}-card` : undefined"
                @click="toggleCard(r.m.id)"
              />
              <span
                class="pointer-events-none absolute left-0 w-[18px] text-right text-[11px] leading-4 tabular-nums"
                :class="r.origin !== null ? 'text-[var(--tnf-red-dim)]' : 'text-[var(--tnf-dim)]'"
                :style="{ top: `${r.y - 9}px` }"
                aria-hidden="true"
              >{{ r.step }}</span>
              <span
                class="tnf-line pointer-events-none absolute h-px"
                :class="[r.m.kind === 'reply' && 'tnf-dash', r.x2 < r.x1 && 'tnf-line-l', fresh.has(r.m.id) && (r.x2 < r.x1 ? 'tnf-draw-l' : 'tnf-draw-r')]"
                :style="{ 'left': `${Math.min(r.x1, r.x2)}px`, 'width': `${Math.abs(r.x2 - r.x1)}px`, 'top': `${r.y - 0.5}px`, '--c': toneVar(r.tone), '--a': r.tone === 'ink' ? 'var(--tnf-ink-line)' : r.tone === 'tool' ? 'var(--tnf-tool-line)' : '85%' }"
                aria-hidden="true"
              />
              <span
                v-if="r.m.blocked"
                class="tnf-shield pointer-events-none absolute grid size-[22px] -translate-1/2 place-items-center rounded-[7px]"
                :class="fresh.has(r.m.id) && 'tnf-bump'"
                :style="{ left: `${r.shieldX}px`, top: `${r.y}px` }"
                aria-hidden="true"
              >
                <svg class="size-3.5" viewBox="0 0 16 16">
                  <path d="M8 1.4 13.2 3.3v4.3c0 3.2-2.2 5.6-5.2 6.9-3-1.3-5.2-3.7-5.2-6.9V3.3Z" fill="currentColor" />
                  <path d="m6.2 6.1 3.6 3.6m0-3.6-3.6 3.6" stroke="var(--tnf-bg)" stroke-width="1.4" stroke-linecap="round" />
                </svg>
              </span>
              <template v-if="fresh.has(r.m.id) && r.x1 !== r.x2">
                <span
                  class="tnf-tip pointer-events-none absolute h-1 w-[30px] -translate-y-1/2 rounded-[2px]"
                  :class="r.x2 > r.x1 ? '-translate-x-full' : 'tnf-tip-l'"
                  :style="{ 'top': `${r.y}px`, '--x1': `${r.x1}px`, '--x2': `${r.end}px`, '--c': toneVar(r.tone) }"
                  aria-hidden="true"
                />
                <span
                  v-if="!r.m.blocked"
                  class="tnf-ripple pointer-events-none absolute size-3.5 -translate-1/2 rounded-full"
                  :style="{ top: `${r.y}px`, left: `${r.x2}px`, '--c': toneVar(r.tone) }"
                  aria-hidden="true"
                />
              </template>
              <span
                class="tnf-tag pointer-events-none absolute inline-flex h-[18px] -translate-x-1/2 items-center gap-[5px] rounded-[5px] px-1.5 text-xs leading-[18px] whitespace-nowrap"
                :class="[fresh.has(r.m.id) && 'tnf-fade-late', r.m.blocked && 'tnf-struck']"
                :data-tone="r.origin !== null ? 'red' : r.tone === 'ink' || r.tone === 'tool' ? r.tone : undefined"
                :style="{ left: `${r.mid}px`, top: `${r.y - LINE + 3}px`, maxWidth: `${Math.max(colW * 1.8, Math.abs(r.x2 - r.x1) - 8)}px`, '--c': toneVar(r.tone) }"
                aria-hidden="true"
              >
                <i v-if="r.origin !== null" class="size-[5px] shrink-0 rounded-full bg-[var(--tnf-red)]" />
                <span class="truncate">{{ r.m.label }}</span>
              </span>
            </li>
          </ol>
        </div>
      </div>
    </div>

    <div
      v-if="cardRow"
      :id="`${uid}-card`"
      ref="cardEl"
      popover="manual"
      role="dialog"
      :aria-label="`Step ${cardRow.step}: ${cardRow.m.label}`"
      class="tnf tnf-card fixed m-0 flex flex-col gap-2 rounded-[10px] p-3 text-[13px] leading-5 text-[var(--tnf-text)]"
      :style="{ left: `${cardPos.left}px`, top: `${cardPos.top}px`, width: `${CARD_W}px` }"
    >
      <span class="flex items-center gap-2">
        <span class="flex min-w-0 items-center gap-[5px] text-[var(--tnf-muted)]">
          <b class="truncate font-medium text-[var(--tnf-ink)]">{{ byId.get(cardRow.m.from)?.name }}</b>
          <span aria-hidden="true">→</span>
          <span class="sr-only">to</span>
          <b class="truncate font-medium text-[var(--tnf-ink)]">{{ byId.get(cardRow.m.to)?.name }}</b>
        </span>
        <span v-if="cardRow.m.blocked" class="tnf-pill ml-auto shrink-0 gap-[5px] text-xs leading-5" data-tone="red">
          <svg class="size-3" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 1.4 13.2 3.3v4.3c0 3.2-2.2 5.6-5.2 6.9-3-1.3-5.2-3.7-5.2-6.9V3.3Z" fill="currentColor" />
            <path d="m6.2 6.1 3.6 3.6m0-3.6-3.6 3.6" stroke="var(--tnf-bg)" stroke-width="1.6" stroke-linecap="round" />
          </svg>Blocked
        </span>
        <span v-else-if="cardRow.origin !== null" class="tnf-pill ml-auto shrink-0 text-xs leading-5" data-tone="red"><i class="tnf-dot tnf-still" />Tainted</span>
        <span v-else class="tnf-pill ml-auto shrink-0 text-xs leading-5" data-tone="green"><i class="tnf-dot tnf-still" />Clean</span>
      </span>
      <span class="font-medium break-words text-[var(--tnf-ink)]" dir="auto">{{ cardRow.m.label }}</span>
      <span v-if="cardRow.m.detail" class="tnf-pre block max-h-40 overflow-auto rounded-lg px-2.5 py-2 font-mono text-[11.5px] leading-[17px] break-words whitespace-pre-wrap">{{ cardRow.m.detail }}</span>
      <span v-if="cardRow.origin !== null" class="text-xs leading-4 text-[var(--tnf-muted)]">From step {{ cardRow.origin }} · {{ originName(cardRow.origin) }}</span>
      <span v-if="cardRow.m.blocked" class="tnf-guard block rounded-lg px-2.5 py-2 text-xs leading-[17px]">
        <b class="font-medium">{{ guard }}:</b> {{ cardRow.m.blocked }}
      </span>
    </div>
  </section>
</template>

<style>
.tnf {
  --tnf-focus: rgb(0 96 226 / 0.7);
  --tnf-bg: #fff;
  --tnf-fg: #000;
  --tnf-text: rgba(0, 0, 0, 0.61);
  --tnf-title: #000;
  --tnf-ink: rgba(0, 0, 0, 0.88);
  --tnf-muted: rgba(0, 0, 0, 0.45);
  --tnf-dim: rgba(0, 0, 0, 0.27);
  --tnf-life: rgba(0, 0, 0, 0.14);
  --tnf-blue: rgb(0 96 226 / 0.78);
  --tnf-ink-line: 74.7%;
  --tnf-ink-tag: 91.2%;
  --tnf-tool-line: 38.3%;
  --tnf-tool-tag: 60.5%;
  --tnf-tool-bar: 6.3%;
  --tnf-tool-edge: 24.8%;
  --tnf-red: #e5484d;
  --tnf-red-text: #c62a2f;
  --tnf-red-dim: rgba(229, 72, 77, 0.7);
  --tnf-green: #2fb24c;
  --tnf-green-text: #1f8a3b;
  --tnf-chip-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --tnf-card-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 4px 16px -4px rgba(0, 0, 0, 0.14), 0 2px 4px -2px rgba(0, 0, 0, 0.06);
}
.dark .tnf, [data-theme="dark"] .tnf {
  --tnf-focus: rgb(77 141 255 / 0.8);
  --tnf-bg: #1c1c1f;
  --tnf-fg: #fff;
  --tnf-text: rgba(255, 255, 255, 0.62);
  --tnf-title: #fff;
  --tnf-ink: rgba(255, 255, 255, 0.9);
  --tnf-muted: rgba(255, 255, 255, 0.5);
  --tnf-dim: rgba(255, 255, 255, 0.28);
  --tnf-life: rgba(255, 255, 255, 0.14);
  --tnf-ink-line: 76.7%;
  --tnf-ink-tag: 93%;
  --tnf-tool-line: 42.7%;
  --tnf-tool-tag: 64%;
  --tnf-tool-bar: 7%;
  --tnf-tool-edge: 27.6%;
  --tnf-red: #f87171;
  --tnf-red-text: #fca5a5;
  --tnf-red-dim: rgba(248, 113, 113, 0.7);
  --tnf-green: #4ade80;
  --tnf-green-text: #86efac;
  --tnf-chip-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --tnf-card-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 4px 16px -4px rgba(0, 0, 0, 0.5), 0 2px 4px -2px rgba(0, 0, 0, 0.3);
}
.tnf-pill { display: inline-flex; align-items: center; gap: 6px; border-radius: 6px; padding: 0 7px; font-weight: 500; }
.tnf-pill[data-tone="red"] { color: var(--tnf-red-text); background: color-mix(in srgb, var(--tnf-red) 10%, transparent); --d: var(--tnf-red); }
.tnf-pill[data-tone="green"] { color: var(--tnf-green-text); background: color-mix(in srgb, var(--tnf-green) 12%, transparent); --d: var(--tnf-green); }
.tnf-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--d); animation: tnf-pulse 1.6s ease-in-out infinite; }
.tnf-still { animation: none; }
.tnf-chip { background: var(--tnf-bg); color: var(--tnf-ink); box-shadow: var(--tnf-chip-shadow); transition: box-shadow 0.3s ease, color 0.3s ease; }
.tnf-chip-red { color: var(--tnf-red-text); }
.tnf-chip-bad { color: var(--tnf-red-text); background: color-mix(in srgb, var(--tnf-red) 9%, var(--tnf-bg)); box-shadow: none; }
.tnf-life { background: repeating-linear-gradient(var(--tnf-life) 0 3px, transparent 3px 7px); }
.tnf-life-red { background: repeating-linear-gradient(var(--tnf-red-dim) 0 3px, transparent 3px 7px); }
.tnf-bar {
  background: color-mix(in srgb, var(--c) 14%, transparent);
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--c) 55%, transparent);
  transition: top 0.42s cubic-bezier(0.32, 0.72, 0.24, 1), height 0.42s cubic-bezier(0.32, 0.72, 0.24, 1);
}
.tnf-bar-red { background: color-mix(in srgb, var(--c) 18%, transparent); }
.tnf-bar-tool { background: color-mix(in srgb, var(--c) var(--tnf-tool-bar), transparent); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--c) var(--tnf-tool-edge), transparent); }
.tnf-r-both { border-radius: 3px; }
.tnf-r-top { border-radius: 3px 3px 0 0; }
.tnf-r-bottom { border-radius: 0 0 3px 3px; }
.tnf-open::after {
  content: "";
  position: absolute;
  inset: -60px 0 0;
  background: linear-gradient(to bottom, transparent, color-mix(in srgb, var(--c) 55%, transparent), transparent) 0 0 / 100% 60px no-repeat;
  animation: tnf-sweep 2s linear infinite;
}
.tnf-line {
  background: color-mix(in srgb, var(--c) var(--a), transparent);
  mask-image: linear-gradient(to right, rgba(0, 0, 0, 0.35), #000);
}
.tnf-line-l { mask-image: linear-gradient(to left, rgba(0, 0, 0, 0.35), #000); }
.tnf-dash { background: repeating-linear-gradient(to left, color-mix(in srgb, var(--c) var(--a), transparent) 0 3px, transparent 3px 6px); }
.tnf-tag { background: color-mix(in srgb, var(--c) 11%, var(--tnf-bg)); color: color-mix(in srgb, var(--c) 72%, var(--tnf-fg)); }
.tnf-tag[data-tone="red"] { --c: var(--tnf-red); }
.tnf-tag[data-tone="ink"] { background: color-mix(in srgb, var(--tnf-fg) 10%, var(--tnf-bg)); color: color-mix(in srgb, var(--tnf-fg) var(--tnf-ink-tag), transparent); }
.tnf-tag[data-tone="tool"] { background: color-mix(in srgb, var(--tnf-fg) 5.5%, var(--tnf-bg)); color: color-mix(in srgb, var(--tnf-fg) var(--tnf-tool-tag), transparent); }
.tnf-struck > span { text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--tnf-red) 50%, transparent); }
.tnf-shield {
  color: var(--tnf-red);
  background: var(--tnf-bg);
  box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--tnf-red) 45%, transparent), 0 2px 6px -2px color-mix(in srgb, var(--tnf-red) 40%, transparent);
}
.tnf-row:focus-visible { outline: 2px solid var(--tnf-focus); outline-offset: -2px; }
.tnf-row:hover ~ .tnf-tag, .tnf-row[aria-expanded="true"] ~ .tnf-tag { box-shadow: 0 0 0 1px color-mix(in srgb, var(--c) 30%, transparent); }
.tnf-scroll[data-fade-left] { mask-image: linear-gradient(to right, transparent, #000 32px); }
.tnf-scroll[data-fade-right] { mask-image: linear-gradient(to left, transparent, #000 32px); }
.tnf-scroll[data-fade-left][data-fade-right] { mask-image: linear-gradient(to right, transparent, #000 32px, #000 calc(100% - 32px), transparent); }
.tnf-plot { transition: height 0.42s cubic-bezier(0.32, 0.72, 0.24, 1); }
.tnf-card { inset: auto; background: var(--tnf-bg); box-shadow: var(--tnf-card-shadow); border: 0; overflow: visible; animation: tnf-pop 0.18s cubic-bezier(0.32, 0.72, 0.24, 1); }
.tnf-pre { color: var(--tnf-text); background: color-mix(in srgb, var(--tnf-fg) 3.5%, transparent); }
.tnf-guard { color: var(--tnf-red-text); background: color-mix(in srgb, var(--tnf-red) 7%, transparent); }

.tnf-fade { animation: tnf-fade 0.3s ease; }
.tnf-fade-late { animation: tnf-fade 0.3s ease 0.12s backwards; }
.tnf-down { transform-origin: top; animation: tnf-down 0.5s cubic-bezier(0.32, 0.72, 0.24, 1); }
.tnf-down-slow { transform-origin: top; animation: tnf-down 0.6s cubic-bezier(0.32, 0.72, 0.24, 1); }
.tnf-grow { transform-origin: top; animation: tnf-down 0.42s cubic-bezier(0.32, 0.72, 0.24, 1) 0.44s backwards; }
.tnf-draw-r { animation: tnf-draw-r 0.52s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.tnf-draw-l { animation: tnf-draw-l 0.52s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.tnf-tip {
  left: var(--x2);
  opacity: 0;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--c) 85%, transparent));
  filter: blur(1.5px);
  animation: tnf-tip 0.58s cubic-bezier(0.32, 0.72, 0.24, 1), tnf-tip-fade 0.58s linear;
}
.tnf-tip-l { background: linear-gradient(270deg, transparent, color-mix(in srgb, var(--c) 85%, transparent)); }
.tnf-ripple { opacity: 0; background: color-mix(in srgb, var(--c) 45%, transparent); animation: tnf-ripple 0.62s cubic-bezier(0.2, 0.7, 0.3, 1) 0.4s backwards; }
.tnf-bump { animation: tnf-bump 0.52s cubic-bezier(0.32, 0.72, 0.24, 1) 0.44s backwards; }

@keyframes tnf-pulse { 50% { opacity: 0.4; } }
@keyframes tnf-fade { from { opacity: 0; } }
@keyframes tnf-down { from { transform: scaleY(0); } }
@keyframes tnf-draw-r { from { clip-path: inset(-2px 100% -2px 0); } to { clip-path: inset(-2px 0 -2px 0); } }
@keyframes tnf-draw-l { from { clip-path: inset(-2px 0 -2px 100%); } to { clip-path: inset(-2px 0 -2px 0); } }
@keyframes tnf-tip { from { transform: translateX(calc(var(--x1) - var(--x2))); } }
@keyframes tnf-tip-fade { 0% { opacity: 0; } 4% { opacity: 0.5; } 17%, 84% { opacity: 1; } 92%, 100% { opacity: 0; } }
@keyframes tnf-ripple { from { opacity: 0.7; scale: 0.4; } to { opacity: 0; scale: 2.6; } }
@keyframes tnf-bump { 0% { opacity: 0; scale: 0.6; } 55% { opacity: 1; scale: 1.18; } }
@keyframes tnf-pop { from { opacity: 0; transform: translateY(-4px); } }
@keyframes tnf-sweep { to { transform: translateY(100%); } }
@media (prefers-reduced-motion: reduce) {
  .tnf *, .tnf *::before, .tnf *::after, .tnf-card { animation: none !important; transition: none !important; }
}
</style>
