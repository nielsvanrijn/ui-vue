<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import CrewGlyph from './CrewGlyph.vue'
import RollingText from './RollingText.vue'
import { finished, lerp, ramp, stateOf } from './crew'
import type { CrewHelper, CrewLead } from './crew'

const props = withDefaults(defineProps<{
  lead: CrewLead
  helpers: CrewHelper[]
  /** Short facts under the title, such as the time and the cost. Digits roll when they change */
  stats?: string[]
  /** Per moment, how many squares each helper adds, by id. Draws the field at the foot of the card */
  activity?: Record<string, number>[]
  /** Columns of that field for the whole run */
  moments?: number
  defaultOpen?: boolean
  /** Id of the helper whose last message shows at first */
  defaultSelected?: string | null
  /** Shows a run again button once every task is done */
  onRunAgain?: () => void
  /** Width of the card. Narrow screens cap it at 12px from each side */
  width?: number
  /** The edge that stays put while it grows */
  align?: 'start' | 'center' | 'end'
}>(), {
  stats: undefined,
  activity: undefined,
  moments: 60,
  defaultOpen: false,
  defaultSelected: null,
  onRunAgain: undefined,
  width: 400,
  align: 'center',
})
defineSlots<{
  'lead-mark'?: () => unknown
  'helper-mark'?: (p: { helper: CrewHelper }) => unknown
  'action-mark'?: (p: { helper: CrewHelper }) => unknown
}>()
const openModel = defineModel<boolean | undefined>('open', { default: undefined })
const selectedModel = defineModel<string | null | undefined>('selected', { default: undefined })

const PILL = 44
const HEAD = 60
const ROW = 48
/** Room between the card and the edge of the screen */
const EDGE = 12
const STIFFNESS = stiffnessFor(0.24)
const TONES = ['var(--arc-accent)', 'var(--acw-violet)', 'var(--acw-amber)', 'var(--arc-teal)', 'var(--arc-rose)']

const root = useTemplateRef<HTMLElement>('root')
const surface = useTemplateRef<HTMLElement>('surface')
const pill = useTemplateRef<HTMLButtonElement>('pill')
const shade = useTemplateRef<HTMLElement>('shade')
const leadMark = useTemplateRef<HTMLElement>('leadMark')
const title = useTemplateRef<HTMLElement>('title')
const count = useTemplateRef<HTMLElement>('count')
const chevron = useTemplateRef<HTMLElement>('chevron')
const again = useTemplateRef<HTMLElement>('again')
const field = useTemplateRef<HTMLElement>('field')
const marks = useTemplateRef<HTMLElement[]>('marks')
const squares = useTemplateRef<HTMLElement[]>('squares')
const texts = useTemplateRef<HTMLElement[]>('texts')
const rows = useTemplateRef<HTMLElement[]>('rows')
const branches = useTemplateRef<HTMLElement[]>('branches')
const messages = useTemplateRef<HTMLElement[]>('messages')
const bubbles = useTemplateRef<HTMLElement[]>('bubbles')
const couriers = useTemplateRef<HTMLElement[]>('couriers')
const gridId = useId()
const listId = useId()

const isOpen = ref(openModel.value ?? props.defaultOpen)
const chosen = ref(selectedModel.value === undefined ? props.defaultSelected : selectedModel.value)
watch(openModel, v => v !== undefined && (isOpen.value = v))
watch(selectedModel, v => v !== undefined && (chosen.value = v))

const total = computed(() => props.helpers.reduce((n, h) => n + h.steps, 0))
const ready = computed(() => props.helpers.reduce((n, h) => n + finished(h), 0))
const allDone = computed(() => ready.value >= total.value)
const states = computed(() => props.helpers.map(stateOf))
const tones = computed(() => props.helpers.map((h, i) => h.tone ?? TONES[i % TONES.length]!))
const name = computed(() => `${props.lead.name} and ${props.helpers.length} ${props.helpers.length === 1 ? 'helper' : 'helpers'}, ${ready.value} of ${total.value} tasks done`)
const says = (h: CrewHelper, i: number) => [
  h.name,
  h.task,
  states.value[i] === 'waiting' ? `Waits for ${h.waitsFor}` : states.value[i] === 'working' ? h.action?.text : undefined,
  h.note,
  `${finished(h)} of ${h.steps} done`,
].filter(Boolean).join(', ')

/* Places in the closed pill; the open ones follow from the width of the card */
const groupWidth = (h: CrewHelper) => h.steps * 9 - 2
const marksWidth = computed(() => 28 + props.helpers.length * 23)
const squaresAt = computed(() => {
  let x = 8 + marksWidth.value + 12
  return props.helpers.map((h) => {
    const at = x
    x += groupWidth(h) + 7
    return at
  })
})
/** Everything left of the count, which sizes the pill by itself */
const beforeCount = computed(() => (squaresAt.value.at(-1) ?? 8 + marksWidth.value + 5) + (props.helpers.length ? groupWidth(props.helpers.at(-1)!) : 0) + 12)

/** Taken from the bottom up, five squares at most */
const stacks = computed(() => (props.activity ?? []).slice(0, props.moments).map((moment) => {
  const list: string[] = []
  props.helpers.forEach((h, i) => {
    for (let n = Math.round(moment[h.id] ?? 0); n > 0 && list.length < 5; n--) list.push(tones.value[i]!)
  })
  return list
}))
const fieldWidth = computed(() => props.moments * 6 - 2)

/* The card */
const awake = ref(false)
const showing = ref(isOpen.value)
let still = false
let p = isOpen.value ? 1 : 0
let speed = 0
/** Room for the last message, per helper id */
const extra = new Map<string, { at: number, v: number }>()
let pillWidth = 0
let cardWidth = props.width
let shift = 0

const goalOf = (i: number) => {
  const h = props.helpers[i]!
  return isOpen.value && h.id === chosen.value && h.message ? (bubbles.value?.[i]?.offsetHeight ?? 34) + 10 : 0
}
const move = (el: Element | null | undefined, x: number, y: number, opacity?: number) => {
  if (!el) return
  const s = (el as HTMLElement).style
  s.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`
  if (opacity !== undefined) s.opacity = opacity.toFixed(3)
}

function paint() {
  const box = surface.value
  if (!box) return
  const w = lerp(pillWidth, cardWidth, p)
  const foot = props.activity ? 5.5 + 20 + ((cardWidth - 36) * 28) / fieldWidth.value : 4
  let y = HEAD
  const last = props.helpers.length - 1
  const centres: number[] = []

  props.helpers.forEach((h, i) => {
    const more = extra.get(h.id)?.at ?? 0
    const shown = ramp(p, 0.57 + 0.0175 * Math.min(4, i * i), 0.64 + 0.0475 * Math.min(4, i * i))
    const line = ramp(p, 0.63, 0.94)
    centres.push(y + 24)
    move(marks.value?.[i], lerp(8 + 23 * (i + 1), 38, p), lerp(8, y + 10, p))
    move(squares.value?.[i], lerp(squaresAt.value[i]!, w - 16 - groupWidth(h), p), lerp(18.5, y + 20.5, p))
    move(texts.value?.[i], lerp(8 + 23 * (i + 1), 38, p) + 38, lerp(8, y + 10, p) - 3.5, shown)
    const text = texts.value?.[i]
    if (text) text.style.width = `${cardWidth - 76 - 16 - groupWidth(h) - 10}px`
    const row = rows.value?.[i]
    if (row) {
      move(row, 0, y, line)
      row.style.height = `${(ROW + more).toFixed(2)}px`
    }
    const branch = branches.value?.[i]
    if (branch) {
      move(branch, 24.5, y, line)
      branch.style.setProperty('--h', `${i === last ? 13 : ROW + more}px`)
    }
    const message = messages.value?.[i]
    if (message) {
      move(message, 76, y + ROW, Math.min(shown, more / 44))
      message.style.width = `${cardWidth - 92}px`
      message.style.height = `${more.toFixed(2)}px`
    }
    y += ROW + more
  })
  stops = centres

  const h = lerp(PILL, y + 6 + foot, p)
  box.style.width = `${w.toFixed(2)}px`
  box.style.height = `${h.toFixed(2)}px`
  move(box, shift * p, 0)
  if (shade.value) shade.value.style.opacity = p.toFixed(3)
  if (pill.value) pill.value.style.height = `${lerp(PILL, HEAD, p)}px`
  move(leadMark.value, lerp(8, 16, p), lerp(8, 17, p))
  leadMark.value?.parentElement?.style.setProperty('--gap', (1 - p).toFixed(3))
  const countWidth = count.value?.offsetWidth ?? 0
  move(title.value, lerp(48, 56, p), lerp(3.5, 12.5, p), ramp(p, 0.185, 0.41))
  if (title.value) title.value.style.width = `${cardWidth - 40 - countWidth - 12 - 56 - (allDone.value && props.onRunAgain ? 34 : 0)}px`
  move(count.value, w - lerp(36, 40, p) - countWidth, lerp(12, 21, p))
  move(again.value, w - 40 - countWidth - 37, 17, ramp(p, 0.8, 1))
  if (chevron.value) chevron.value.style.transform = `translate(${(w - lerp(28, 32, p)).toFixed(2)}px, ${lerp(14, 23, p).toFixed(2)}px) scaleY(${(1 - 2 * p).toFixed(3)})`
  const f = field.value
  if (f) {
    f.style.width = `${cardWidth - 12}px`
    f.style.opacity = ramp(p, 0.51, 0.68).toFixed(3)
  }
}
let stops: number[] = []

function measure() {
  const el = root.value
  if (!el) return
  pillWidth = el.offsetWidth
  const room = document.documentElement.clientWidth
  cardWidth = Math.min(props.width, room - 2 * EDGE)
  const left = el.getBoundingClientRect().left
  const wish = props.align === 'start' ? 0 : (pillWidth - cardWidth) / (props.align === 'center' ? 2 : 1)
  shift = Math.min(room - EDGE - cardWidth, Math.max(EDGE, left + wish)) - left
  paint()
}

function step(ms: number) {
  const dt = Math.min(ms, 32)
  const goal = isOpen.value ? 1 : 0
  let moving = false
  if (still) p = goal
  else {
    [p, speed] = pull(p, speed, goal, STIFFNESS, dt)
    if (Math.abs(goal - p) < 0.0005 && Math.abs(speed) < 0.01) {
      p = goal
      speed = 0
    }
    else moving = true
  }
  props.helpers.forEach((h, i) => {
    const to = goalOf(i)
    const e = extra.get(h.id) ?? { at: 0, v: 0 }
    extra.set(h.id, e)
    if (still) e.at = to
    else {
      [e.at, e.v] = pull(e.at, e.v, to, STIFFNESS, dt)
      if (Math.abs(to - e.at) < 0.05 && Math.abs(e.v) < 1) {
        e.at = to
        e.v = 0
      }
      else moving = true
    }
  })
  paint()
  if (!moving) {
    awake.value = false
    showing.value = isOpen.value
  }
}
useTicker(root, step, { active: awake })

function wake() {
  if (isOpen.value) showing.value = true
  measure()
  awake.value = true
}
watch([isOpen, chosen], wake, { flush: 'post' })
watch(() => [props.width, props.align, props.moments, !!props.activity, allDone.value, props.helpers.map(h => `${h.id}:${h.steps}:${h.message?.text}`).join()], wake, { flush: 'post' })

function setOpen(v: boolean) {
  // With `v-model:open` the parent decides
  if (openModel.value === undefined) isOpen.value = v
  openModel.value = v
}
function pick(h: CrewHelper) {
  const next = chosen.value === h.id ? null : h.id
  if (selectedModel.value === undefined) chosen.value = next
  selectedModel.value = next
}

/* Leaving the card */
function outside(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) setOpen(false)
}
function escape(e: KeyboardEvent) {
  if (e.key !== 'Escape' || e.defaultPrevented) return
  if (root.value?.contains(document.activeElement)) pill.value?.focus()
  setOpen(false)
}
function listen(on: boolean) {
  const act = on ? 'addEventListener' : 'removeEventListener'
  document[act]('pointerdown', outside as EventListener)
  document[act]('keydown', escape as EventListener)
}

/** Sends a square along the branch, to the helper or back to the lead */
function send(i: number, up: boolean) {
  const el = couriers.value?.[i]
  const y = stops[i]
  if (!el || y === undefined || still || !isOpen.value || p < 0.9) return
  el.style.offsetPath = `path('M 25 43 V ${y - 8.5} A 9 9 0 0 0 34 ${y + 0.5} H 44')`
  const way = ['0%', '100%']
  el.animate({ offsetDistance: up ? way.reverse() : way }, { duration: 650, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' })
  el.animate({ opacity: [0, 1, 1, 0] , offset: [0, 0.12, 0.9, 1] }, { duration: 650 })
}
watch(() => props.helpers.map((h, i) => ({ id: h.id, state: states.value[i]!, said: h.message && `${h.message.from}\n${h.message.text}`, up: h.message?.from === h.name })), (now, was) => {
  now.forEach((n, i) => {
    const w = was.find(x => x.id === n.id)
    if (!w) return
    if (n.said && n.said !== w.said) send(i, n.up)
    else if (w.state === 'waiting' && n.state === 'working') send(i, false)
  })
}, { flush: 'post' })

let sizes: ResizeObserver | undefined
onMounted(() => {
  still = matchMedia('(prefers-reduced-motion: reduce)').matches
  props.helpers.forEach((h, i) => extra.set(h.id, { at: goalOf(i), v: 0 }))
  sizes = new ResizeObserver(measure)
  sizes.observe(root.value!)
  addEventListener('resize', measure)
  watch(isOpen, listen, { immediate: true })
  measure()
})
onBeforeUnmount(() => {
  sizes?.disconnect()
  removeEventListener('resize', measure)
  listen(false)
})

/** Places before the script runs */
const at = (x: number, y: number, ox: number, oy: number) => ({ '--x0': `${p ? ox : x}px`, '--y0': `${p ? oy : y}px` })
const first = {
  lead: at(8, 8, 16, 17),
  marks: props.helpers.map((_, i) => at(31 + 23 * i, 8, 38, 70 + ROW * i)),
  count: at(beforeCount.value, 12, props.width - 70, 21),
  chevron: at(beforeCount.value + 38, 14, props.width - 32, 23),
  squares: props.helpers.map((h, i) => at(squaresAt.value[i]!, 18.5, props.width - 16 - groupWidth(h), 80.5 + ROW * i)),
}
</script>

<template>
  <div ref="root" class="acw relative inline-block align-top text-left" :data-open="isOpen || undefined" :data-raised="showing || undefined">
    <div class="flex h-11 pt-3 pr-9 text-[13px]/5 font-medium invisible" :style="{ paddingLeft: `${beforeCount}px` }" aria-hidden="true">
      <span class="tabular-nums">{{ ready }}/{{ total }}</span>
    </div>

    <div ref="surface" class="acw-surface absolute top-0 left-0 rounded-[20px]" :class="p ? '' : 'size-full'" role="group" :aria-label="name">
      <span ref="shade" class="acw-at pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--arc-shadow-raised)" :style="{ '--o0': p }" />
      <div class="acw-face absolute inset-0 overflow-hidden rounded-[inherit] bg-default">
        <button
          ref="pill"
          type="button"
          class="acw-pill absolute inset-x-0 top-0 h-11 cursor-pointer rounded-[20px] outline-none"
          :aria-label="name"
          :aria-expanded="isOpen"
          :aria-controls="listId"
          @click="setOpen(!isOpen)"
        />

        <div :id="listId" class="pointer-events-none absolute inset-0" :class="!showing && 'invisible'" :inert="!isOpen">
          <div class="acw-soft pointer-events-none absolute inset-0">
            <div ref="title" class="acw-at absolute top-0 left-0" style="--o0: 0">
              <div class="grid">
                <Transition name="acw-swap">
                  <p :key="lead.doing" class="col-start-1 row-start-1 truncate text-sm/5 font-medium text-highlighted">
                    <span class="acw-words acw-strong" :data-lit="!allDone || undefined">{{ lead.doing }}</span>
                  </p>
                </Transition>
              </div>
              <p v-if="stats?.length" class="mt-px flex gap-2.5 text-xs/4 text-muted">
                <RollingText v-for="(s, i) in stats" :key="i" :text="s" />
              </p>
            </div>
          </div>

          <ul>
            <li v-for="(h, i) in helpers" :key="h.id" :style="{ '--tone': tones[i] }">
              <component
                :is="h.message ? 'button' : 'div'"
                ref="rows"
                :type="h.message ? 'button' : undefined"
                class="acw-row acw-at pointer-events-auto absolute top-0 right-1.5 left-8 h-12 rounded-[14px] outline-none"
                :class="h.message && 'cursor-pointer'"
                style="--o0: 0"
                :data-chosen="(h.message && chosen === h.id) || undefined"
                :role="h.message ? undefined : 'img'"
                :aria-label="says(h, i)"
                :aria-expanded="h.message ? chosen === h.id : undefined"
                @click="h.message && pick(h)"
              />
              <span ref="branches" class="acw-branch acw-at pointer-events-none absolute top-0 left-0" style="--o0: 0" :data-state="states[i]" :data-first="!i || undefined" />
              <i ref="couriers" class="acw-courier pointer-events-none absolute top-0 left-0 size-1.75 rounded-[2.5px] opacity-0" />
              <div class="acw-soft pointer-events-none absolute inset-0" aria-hidden="true">
                <div ref="texts" class="acw-at absolute top-0 left-0 flex items-center gap-2" style="--o0: 0">
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-[13px]/4.5 font-medium transition-colors" :class="states[i] === 'waiting' ? 'text-muted' : 'text-highlighted'">
                      {{ h.name }}
                    </p>
                    <div class="mt-px grid text-xs/4 text-muted">
                      <Transition name="acw-swap">
                        <p :key="states[i] === 'working' ? h.action?.text : states[i]" class="col-start-1 row-start-1 flex min-w-0 items-center gap-1.25">
                          <CrewGlyph v-if="states[i] === 'waiting'" kind="wait" class="size-3 shrink-0" />
                          <CrewGlyph v-else-if="states[i] === 'done'" kind="done" class="size-3 shrink-0 text-(--tone)" />
                          <span v-else-if="h.action?.icon || $slots['action-mark']" class="flex size-3 shrink-0">
                            <slot name="action-mark" :helper="h"><UIcon :name="h.action!.icon!" class="size-3" /></slot>
                          </span>
                          <span class="truncate">
                            <span class="acw-words" :data-lit="states[i] === 'working' || undefined">{{ states[i] === 'waiting' ? `Waits for ${h.waitsFor}` : states[i] === 'working' ? h.action?.text ?? h.task : h.task }}</span>
                          </span>
                        </p>
                      </Transition>
                    </div>
                  </div>
                  <span v-if="h.note" class="shrink-0 text-xs/4 text-muted tabular-nums">{{ h.note }}</span>
                </div>
              </div>
              <div ref="messages" class="acw-at pointer-events-none absolute top-0 left-0 h-0 overflow-hidden" style="--o0: 0" :inert="chosen !== h.id">
                <p v-if="h.message" ref="bubbles" class="acw-bubble rounded-[10px] px-2.5 pt-[7px] pb-2 text-[13px]/[19px] text-toned">
                  <b class="mr-1.5 font-medium">{{ h.message.from }}</b>{{ h.message.text }}
                </p>
              </div>
            </li>
          </ul>

          <div v-if="activity" ref="field" class="acw-field acw-at absolute bottom-[5.5px] left-1.5 rounded-[14px] px-3 py-2.5" style="--o0: 0" aria-hidden="true">
            <svg :viewBox="`0 0 ${fieldWidth} 28`" class="block w-full">
              <defs>
                <pattern :id="gridId" width="6" height="6" patternUnits="userSpaceOnUse">
                  <rect width="4" height="4" rx="1" class="acw-cell" />
                </pattern>
              </defs>
              <rect :width="fieldWidth" height="28" :fill="`url(#${gridId})`" />
            </svg>
            <svg :viewBox="`0 0 ${fieldWidth} 28`" class="acw-work absolute top-2.5 left-3 block w-[calc(100%-24px)]" :data-lit="!allDone || undefined">
              <template v-for="(stack, x) in stacks" :key="x">
                <rect v-for="(tone, n) in stack" :key="n" :x="x * 6" :y="24 - n * 6" width="4" height="4" rx="1" :style="{ fill: tone }" />
              </template>
            </svg>
          </div>
        </div>

        <div class="acw-crew pointer-events-none absolute inset-0" aria-hidden="true">
          <span ref="leadMark" class="acw-mark acw-at absolute top-0 left-0" :style="[first.lead, { '--tone': 'var(--acw-clay)' }]" :data-state="allDone ? 'done' : 'working'">
            <span class="flex"><slot name="lead-mark"><UIcon v-if="lead.icon" :name="lead.icon" class="size-4" /></slot></span>
          </span>
          <template v-for="(h, i) in helpers" :key="h.id">
            <span ref="marks" class="acw-mark acw-at absolute top-0 left-0" :style="{ ...first.marks[i], '--tone': tones[i] }" :data-state="states[i]">
              <span class="flex"><slot name="helper-mark" :helper="h"><UIcon v-if="h.icon" :name="h.icon" class="size-4" /></slot></span>
            </span>
            <span ref="squares" class="acw-at absolute top-0 left-0 flex gap-0.5" :style="{ ...first.squares[i], '--tone': tones[i] }">
              <i
                v-for="n in h.steps"
                :key="n"
                class="acw-square"
                :style="{ '--part': Math.min(1, Math.max(0, h.done - n + 1)), '--n': n - 1 }"
                :data-now="(states[i] === 'working' && n === finished(h) + 1) || undefined"
                :data-lit="(states[i] === 'working' && n <= h.done + 1) || undefined"
              />
            </span>
          </template>
          <span ref="count" class="acw-at absolute top-0 left-0 flex text-[13px]/5" :style="first.count">
            <RollingText class="font-medium text-highlighted" :text="String(ready)" /><span class="text-muted tabular-nums">/{{ total }}</span>
          </span>
          <span ref="chevron" class="acw-at absolute top-0 left-0 flex text-muted" :style="first.chevron"><UIcon name="i-lucide-chevron-down" class="size-4" /></span>
        </div>

        <button
          v-if="allDone && onRunAgain && isOpen"
          ref="again"
          type="button"
          class="acw-at absolute top-0 left-0 grid size-7 cursor-pointer place-items-center rounded-lg text-muted opacity-0 outline-none hover:bg-elevated hover:text-highlighted focus-visible:ring-2 focus-visible:ring-(--arc-accent) focus-visible:ring-inset"
          aria-label="Run again"
          @click="onRunAgain()"
        >
          <UIcon name="i-lucide-repeat" class="size-3.5" />
        </button>
      </div>
      <span class="pointer-events-none absolute inset-0 rounded-[inherit] ring ring-default ring-inset" />
    </div>
  </div>
</template>

<style>
:where(:root) {
  --acw-clay: oklch(0.672 0.131 39);
  --acw-violet: oklch(0.57 0.19 288);
  --acw-amber: oklch(0.69 0.165 52);
  --acw-empty: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 9%);
  --acw-foot: 2.8%;
  --acw-light: rgb(255 255 255 / 0.9);
  --acw-flash: rgb(255 255 255 / 0.6);
}
:where(.dark) {
  --acw-violet: oklch(0.73 0.14 290);
  --acw-amber: oklch(0.79 0.135 62);
  --acw-empty: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 12%);
  --acw-foot: 3.5%;
  --acw-light: rgb(255 255 255 / 0.2);
  --acw-flash: rgb(255 255 255 / 0.42);
}

.acw { --icon-stroke: 1.6; }
.acw[data-raised] { z-index: 20; }
.acw-at { transform: translate(var(--x0, 0), var(--y0, 0)); opacity: var(--o0, 1); }
/* Texts end softly at the edge of the growing card */
.acw-soft { mask-image: linear-gradient(to left, transparent, #000 12px); }

.acw-pill::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: color-mix(in oklab, var(--ui-text-highlighted) 4%, transparent);
  opacity: 0;
  transition: opacity 0.18s;
}
@media (hover: hover) {
  .acw:not([data-open]) .acw-pill:hover::after { opacity: 1; }
  button.acw-row:hover { background: color-mix(in oklab, var(--ui-text-highlighted) 3%, transparent); }
}
.acw-pill:focus-visible, .acw-row:focus-visible { box-shadow: inset 0 0 0 2px var(--arc-accent); }
.acw-row { transition: background-color 0.18s; }
.acw-row.acw-row[data-chosen] { background: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent); }

.acw-mark {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--tone) 12%, var(--ui-bg));
  box-shadow:
    inset 0 0 0 1px color-mix(in oklab, var(--tone) 42%, var(--ui-bg)),
    0 0 0 calc(var(--gap, 1) * 2px) var(--ui-bg);
  transition: background-color 0.28s;
}
.acw-mark > span { transition: opacity 0.28s; }
.acw-mark[data-state='waiting'], .acw-mark[data-state='done'] {
  box-shadow: inset 0 0 0 1px var(--ui-border), 0 0 0 calc(var(--gap, 1) * 2px) var(--ui-bg);
}
.acw-mark[data-state='waiting'] { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) 3.5%); }
.acw-mark[data-state='waiting'] > span { opacity: 0.42; }
.acw-mark[data-state='done'] { background: var(--ui-bg); }
/* The light over a logo, cut to its circle by the gradient box */
.acw-mark[data-state='working']::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: linear-gradient(105deg, transparent 32%, var(--acw-light) 50%, transparent 68%) no-repeat 0 0 / 28px 100%;
  background-position: -28px 0;
  animation: acw-pass 2.4s cubic-bezier(0.45, 0, 0.4, 1) infinite;
}
@keyframes acw-pass {
  0% { background-position: -28px 0; }
  60%, 100% { background-position: 28px 0; }
}

.acw-words[data-lit] {
  background: linear-gradient(100deg, var(--ui-text-muted) 38%, var(--ui-text-highlighted) 50%, var(--ui-text-muted) 62%) 0 0 / 300% 100%;
  background-clip: text;
  color: transparent;
  animation: acw-words 2.4s linear infinite;
}
.acw-words.acw-strong[data-lit] {
  background-image: linear-gradient(100deg, var(--ui-text-highlighted) 38%, color-mix(in oklab, var(--ui-text-highlighted) 34%, var(--ui-bg)) 50%, var(--ui-text-highlighted) 62%);
}
@keyframes acw-words {
  0% { background-position: 100% 0; }
  80%, 100% { background-position: 0 0; }
}

.acw-square {
  position: relative;
  width: 7px;
  height: 7px;
  border-radius: 2px;
  overflow: hidden;
  background: var(--acw-empty);
  transition: background-color 0.18s;
}
.acw-square[data-now] { background: color-mix(in oklab, var(--tone) 26%, var(--ui-bg)); }
.acw-square::before, .acw-square::after { content: ''; position: absolute; inset: 0; }
.acw-square::before { background: var(--tone); transform: scaleX(var(--part)); transform-origin: left; transition: transform 0.24s; }
.acw-square::after { background: var(--acw-flash); opacity: 0; }
.acw-square[data-lit]::after { animation: acw-flash 1.8s ease-in-out calc(var(--n) * 0.13s) infinite; }
@keyframes acw-flash {
  0%, 34%, 100% { opacity: 0; }
  14% { opacity: 1; }
}

.acw-branch { width: 12px; }
.acw-branch::before, .acw-branch::after { content: ''; position: absolute; left: 0; }
.acw-branch::after { top: 0; width: 1px; height: var(--h, 48px); background: var(--ui-border-accented); }
.acw-branch[data-first]::after { top: -10px; height: calc(var(--h, 48px) + 10px); }
.acw-branch::before {
  top: 12px;
  width: 12px;
  height: 13px;
  border: solid var(--ui-border-accented);
  border-width: 0 0 1px 1px;
  border-bottom-left-radius: 9px;
  transition: border-color 0.28s;
}
.acw-branch[data-state='working']::before { border-color: color-mix(in oklab, var(--tone) 72%, var(--ui-bg)); }
.acw-courier { background: var(--tone); box-shadow: 0 0 0 2px var(--ui-bg); offset-rotate: 0deg; }

.acw-bubble { background: color-mix(in oklab, color-mix(in oklab, var(--tone) 9%, var(--ui-bg)), var(--ui-text-highlighted) 5%); }
.acw-bubble b { color: color-mix(in oklab, var(--tone) 78%, var(--ui-text-highlighted)); }

.acw-field { background: color-mix(in oklab, var(--ui-bg), var(--ui-text-highlighted) var(--acw-foot)); box-shadow: inset 0 0 0 1px var(--ui-border); }
.acw-cell { fill: color-mix(in oklab, transparent, var(--ui-text-highlighted) 6%); }
.acw-work rect { animation: acw-in 0.2s both; }
.acw-work[data-lit] {
  mask: linear-gradient(105deg, #000 42%, rgb(0 0 0 / 0.42) 50%, #000 58%) 0 0 / 320% 100%;
  animation: acw-work 2.8s linear infinite;
}
@keyframes acw-in { from { opacity: 0; } }
@keyframes acw-work {
  0% { mask-position: 100% 0; }
  78%, 100% { mask-position: 0 0; }
}
.acw-blink { animation: acw-blink 0.44s linear infinite; }
@keyframes acw-blink { 0%, 68%, 100% { opacity: 0.38; } 12%, 30% { opacity: 1; } }

.acw-swap-enter-active, .acw-swap-leave-active { transition: opacity 0.2s; }
.acw-swap-enter-from, .acw-swap-leave-to { opacity: 0; }

/* A closed card runs only what the pill shows */
.acw:not([data-raised]) :is(.acw-words, .acw-work, .acw-blink) { animation: none; }
@media (prefers-reduced-motion: reduce) {
  .acw :is(.acw-words, .acw-work, .acw-work rect, .acw-blink), .acw-mark::after, .acw-square::after { animation: none !important; }
  .acw-words[data-lit] { background: none; color: inherit; }
  .acw-swap-enter-active, .acw-swap-leave-active, .acw-square::before { transition: none; }
}
</style>
