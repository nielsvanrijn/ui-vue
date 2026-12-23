<script lang="ts">
const MIN_ZOOM = 0.62
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { arcPath, CARD_H, CARD_W, markCells, PAD_BOTTOM, PAD_TOP, PAD_X, PALETTE, PLACE, WAVE, xOf, yOf, type PetriPhase, type PetriPlace, type PetriTransition } from './petri'

export interface PetriNetProps {
  /** The run's name, in the head */
  name?: string
  /** The head logo's 3×3 mark while idle, row by row (1 = on); seeded by the name when left out */
  mark?: number[]
  places: PetriPlace[]
  transitions: PetriTransition[]
  /** Transition ids to fire by themselves, in order – an array fires several together. Shows Pause and Reset */
  run?: (string | string[])[]
  /** Start the run over when it's done */
  loop?: boolean
  /** Ms a step takes its tokens and gives them on; the agent works twice as long */
  pace?: number
}

const props = withDefaults(defineProps<PetriNetProps>(), {
  loop: true,
  pace: 650,
})

const emit = defineEmits<{
  /** A transition fired */
  fire: [transitionId: string]
}>()

const uid = useId()

/* ---------- Layout ---------- */

const placeMap = computed(() => new Map(props.places.map(p => [p.id, p])))
const colorOf = computed(() => {
  const map = new Map<string, string>()
  props.transitions.forEach((t, i) => map.set(t.id, t.agent?.color ?? PALETTE[i % PALETTE.length]!))
  return map
})

const size = computed(() => {
  const cols = [...props.places.map(p => p.col), ...props.transitions.map(t => t.col)]
  const rows = [...props.places.map(p => p.row), ...props.transitions.map(t => t.row)]
  return { w: xOf(Math.max(0, ...cols)) + PAD_X, h: yOf(Math.max(0, ...rows)) + PAD_BOTTOM }
})

interface Arc { key: string, t: string, dir: 'in' | 'out', d: string, head: string }
const arcs = computed<Arc[]>(() => {
  const list: Arc[] = []
  const head = (x: number, y: number) => `M${x} ${y - 2.4}L${x + 4.9} ${y}L${x} ${y + 2.4}Z`
  for (const t of props.transitions) {
    const cx = xOf(t.col)
    const cy = yOf(t.row)
    for (const id of t.inputs) {
      const p = placeMap.value.get(id)
      if (!p) continue
      const x1 = xOf(p.col) + PLACE / 2 + 5
      const x2 = cx - CARD_W / 2 - 11
      list.push({ key: `${id}>${t.id}`, t: t.id, dir: 'in', d: arcPath(x1, yOf(p.row), x2, cy), head: head(x2, cy) })
    }
    for (const id of t.outputs) {
      const p = placeMap.value.get(id)
      if (!p) continue
      const x1 = cx + CARD_W / 2 + 5
      const x2 = xOf(p.col) - PLACE / 2 - 11
      list.push({ key: `${t.id}>${id}`, t: t.id, dir: 'out', d: arcPath(x1, cy, x2, yOf(p.row)), head: head(x2, yOf(p.row)) })
    }
  }
  return list
})

/* ---------- Engine ---------- */

const tokens = ref<Record<string, number>>({})
const phases = ref<Record<string, { phase: PetriPhase, since: number }>>({})
const fired = ref(0)
const clock = ref(0)
const paused = ref(false)
const announce = ref('')

const items = computed(() => (props.run ?? []).map(x => (Array.isArray(x) ? x : [x])))
let item = 0
let turnAt = 0
let finishedAt: number | null = null
// When each idle step last became able to fire
let enabledAt: Record<string, number> = {}

function reset() {
  tokens.value = Object.fromEntries(props.places.map(p => [p.id, p.tokens ?? 0]))
  phases.value = Object.fromEntries(props.transitions.map(t => [t.id, { phase: 'idle' as PetriPhase, since: 0 }]))
  fired.value = 0
  clock.value = 0
  item = 0
  turnAt = 0
  finishedAt = null
  enabledAt = Object.fromEntries(props.transitions.filter(enabled).map(t => [t.id, 0]))
  announce.value = ''
}

const phaseOf = (id: string) => phases.value[id]?.phase ?? 'idle'
const enabled = (t: PetriTransition) => t.inputs.every(p => (tokens.value[p] ?? 0) > 0)
const active = (ph: PetriPhase) => ph !== 'idle' && ph !== 'done'

reset()
watch(() => [props.places, props.transitions], reset, { deep: true })

function setPhase(id: string, phase: PetriPhase) {
  phases.value[id] = { phase, since: clock.value }
}

/** Starts a step; `skip` jumps past the approval, when someone fires it by hand */
function begin(t: PetriTransition, skip = false) {
  if (active(phaseOf(t.id)) || !enabled(t)) return
  if (t.person && !skip) {
    setPhase(t.id, 'approval')
    announce.value = `${t.label} is waiting for ${t.person.name}`
  }
  else take(t)
}

/** Takes the input tokens right away; they travel along the arcs while the agent works */
function take(t: PetriTransition) {
  for (const id of t.inputs) tokens.value[id] = Math.max(0, (tokens.value[id] ?? 0) - 1)
  setPhase(t.id, 'taking')
  announce.value = `${t.label} is working${t.agent ? ` – ${t.agent.name}` : ''}`
}

function advance(t: PetriTransition) {
  const p = phases.value[t.id]!
  const age = clock.value - p.since
  const pace = props.pace
  if (p.phase === 'approval' && age >= pace * 3) setPhase(t.id, 'ready')
  else if (p.phase === 'ready' && age >= pace) take(t)
  else if (p.phase === 'taking' && age >= pace) setPhase(t.id, 'working')
  else if (p.phase === 'working' && age >= pace * 2) setPhase(t.id, 'giving')
  else if (p.phase === 'giving' && age >= pace) {
    for (const id of t.outputs) tokens.value[id] = (tokens.value[id] ?? 0) + 1
    setPhase(t.id, 'done')
    fired.value++
    announce.value = `${t.label} fired`
    emit('fire', t.id)
  }
}

function step(dt: number) {
  clock.value += dt
  for (const t of props.transitions) if (active(phaseOf(t.id))) advance(t)
  for (const t of props.transitions) {
    if (phaseOf(t.id) !== 'done' && !active(phaseOf(t.id)) && enabled(t)) enabledAt[t.id] ??= clock.value
    else delete enabledAt[t.id]
  }
  if (!items.value.length) return

  // The run: an item's steps start once it's their turn and they've been able to fire for a beat
  const beat = props.pace * 0.9
  const current = items.value[item]
  if (current && clock.value >= turnAt) {
    for (const id of current) {
      const t = props.transitions.find(x => x.id === id)
      if (t && phaseOf(id) === 'idle' && enabledAt[id] !== undefined && clock.value - enabledAt[id] >= beat) begin(t)
    }
    if (current.every(id => phaseOf(id) !== 'idle' || !props.transitions.some(x => x.id === id))) {
      item++
      turnAt = clock.value + beat
    }
  }
  const busy = props.transitions.some(t => active(phaseOf(t.id)))
  if (item >= items.value.length && !busy) {
    finishedAt ??= clock.value
    if (props.loop && clock.value - finishedAt >= props.pace * 4) reset()
  }
}

let timer: ReturnType<typeof setInterval> | undefined
let last = 0
onMounted(() => {
  last = performance.now()
  timer = setInterval(() => {
    const now = performance.now()
    const dt = Math.min(200, now - last)
    last = now
    if (!paused.value) step(dt)
  }, 16)
})
onBeforeUnmount(() => clearInterval(timer))

function restart() {
  reset()
  paused.value = false
}

/* ---------- What it shows ---------- */

const tokenCount = computed(() => {
  let n = Object.values(tokens.value).reduce((a, b) => a + b, 0)
  for (const t of props.transitions) {
    const ph = phaseOf(t.id)
    if (ph === 'taking' || ph === 'working' || ph === 'giving') n += t.outputs.length
  }
  return n
})

function held(t: PetriTransition) {
  const ph = phaseOf(t.id)
  if (ph === 'taking' || ph === 'working' || ph === 'giving') return t.inputs.length
  return t.inputs.filter(p => (tokens.value[p] ?? 0) > 0).length
}

function stateOf(t: PetriTransition): { label: string, tone: 'blue' | 'warn' | 'ok' | '' , aria: string } {
  const ph = phaseOf(t.id)
  if (ph === 'approval') return { label: `Waiting for ${t.person?.name.split(' ')[0] ?? 'approval'}`, tone: 'warn', aria: 'waiting for approval' }
  if (ph === 'ready') return { label: 'Ready', tone: 'blue', aria: 'can fire' }
  if (ph === 'taking' || ph === 'giving') return { label: 'Starting', tone: 'blue', aria: 'firing' }
  if (ph === 'working') return { label: 'Working', tone: 'blue', aria: 'working' }
  if (ph === 'done') return { label: 'Done', tone: 'ok', aria: 'fired' }
  if (enabled(t)) return t.person ? { label: 'Needs approval', tone: 'warn', aria: 'waiting for approval' } : { label: 'Ready', tone: 'blue', aria: 'can fire' }
  return { label: '', tone: '', aria: 'waiting for inputs' }
}

function lit(a: Arc) {
  const ph = phaseOf(a.t)
  return a.dir === 'in' ? ph === 'taking' || ph === 'working' || ph === 'giving' : ph === 'giving'
}

const running = computed(() => !paused.value && props.transitions.some(t => active(phaseOf(t.id))))

/* ---------- Popover ---------- */

const openId = ref<string | null>(null)
const openT = computed(() => props.transitions.find(t => t.id === openId.value))
function toggle(id: string) {
  openId.value = openId.value === id ? null : id
}
function onCardKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && openId.value) {
    e.preventDefault()
    const id = openId.value
    openId.value = null
    ;(document.getElementById(`${uid}-t-${id}`) as HTMLElement | null)?.focus()
  }
}
function fireOpen() {
  const t = openT.value
  if (!t) return
  if (phaseOf(t.id) === 'approval') take(t)
  else begin(t, true)
  openId.value = null
}

/* ---------- Zoom ---------- */

const frame = ref<HTMLElement>()
const avail = ref(0)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!frame.value) return
  ro = new ResizeObserver(() => (avail.value = frame.value?.clientWidth ?? 0))
  ro.observe(frame.value)
})
onBeforeUnmount(() => ro?.disconnect())
const zoom = computed(() => (avail.value ? Math.max(MIN_ZOOM, Math.min(1, avail.value / size.value.w)) : 1))
const compact = computed(() => avail.value > 0 && avail.value < 480)

const tint = (color: string) => `color-mix(in srgb, ${color} 12%, transparent)`
const logoCells = computed(() => props.mark ?? markCells(props.name ?? 'petri'))
const initials = (name: string) => name.split(/\s+/).map(w => w.charAt(0)).join('').slice(0, 2).toUpperCase()
</script>

<template>
  <section class="pnc" :data-compact="compact || undefined" :aria-labelledby="name ? `${uid}-name` : undefined">
    <header class="pnc-head">
      <span class="pnc-brand">
        <span class="pnc-logo" :data-on="running || undefined" aria-hidden="true">
          <i v-for="(d, i) in WAVE" :key="i" :data-off="!logoCells[i] || undefined" :style="{ animationDelay: `${d}ms` }" />
        </span>
        <span v-if="name" :id="`${uid}-name`" class="pnc-name">{{ name }}</span>
      </span>
      <span class="pnc-stats">
        <span class="pnc-stat" :title="`${tokenCount} ${tokenCount === 1 ? 'token' : 'tokens'} in play`">
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="2.5" y="8.5" width="4.5" height="4.5" rx="1.1" /><rect x="9" y="8.5" width="4.5" height="4.5" rx="1.1" /><rect x="5.75" y="2.75" width="4.5" height="4.5" rx="1.1" /></svg>
          <b>{{ tokenCount }}</b> {{ tokenCount === 1 ? 'token' : 'tokens' }}
        </span>
        <span class="pnc-stat" :title="`${fired} of ${transitions.length} steps fired`">
          <svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6.25" /><path d="M5.4 8.2l1.8 1.8 3.4-3.6" /></svg>
          <b>{{ fired }}/{{ transitions.length }}</b> fired
        </span>
        <span v-if="run?.length" class="pnc-controls">
          <button type="button" class="pnc-icon-btn" :aria-label="paused ? 'Play' : 'Pause'" :title="paused ? 'Play' : 'Pause'" @click="paused = !paused">
            <svg v-if="!paused" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1.8" /><rect x="14" y="4" width="5" height="16" rx="1.8" /></svg>
            <svg v-else viewBox="0 0 13 13" width="13" height="13" aria-hidden="true"><path d="M3.5 2.2v8.6a.6.6 0 0 0 .9.5l6.9-4.3a.6.6 0 0 0 0-1L4.4 1.7a.6.6 0 0 0-.9.5Z" /></svg>
          </button>
          <button type="button" class="pnc-icon-btn" aria-label="Reset" title="Reset" @click="restart">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.5" /><path d="M20 4v4.5h-4.5" /></svg>
          </button>
        </span>
      </span>
    </header>

    <span class="sr-only" aria-live="polite">{{ announce }}</span>

    <div ref="frame" class="pnc-frame" :data-scroll="(avail && avail / size.w < MIN_ZOOM) || undefined">
      <div class="pnc-zoom" :style="{ width: `${size.w * zoom}px`, height: `${size.h * zoom}px` }">
        <div
          class="pnc-net"
          role="group"
          :aria-label="name || 'Petri net'"
          :style="{ width: `${size.w}px`, height: `${size.h}px`, transform: zoom === 1 ? undefined : `scale(${zoom})` }"
          @keydown="onCardKey"
        >
          <svg class="pnc-arcs" :width="size.w" :height="size.h" :viewBox="`0 0 ${size.w} ${size.h}`" aria-hidden="true">
            <path v-for="a in arcs" :key="a.key" :d="a.d" class="pnc-arc" />
            <path v-for="a in arcs" :key="`h-${a.key}`" :d="a.head" class="pnc-head-tip" />
            <g v-for="a in arcs.filter(lit)" :key="`l-${a.key}`" class="pnc-light">
              <path v-for="(len, i) in [0.22, 0.165, 0.11, 0.055]" :key="i" :d="a.d" pathLength="1" :style="{ strokeDasharray: `${len} 3`, '--len': len, animationDuration: `${pace * 1.25}ms` }" />
              <path :d="a.head" class="pnc-light-tip" :style="{ animationDuration: `${pace * 1.25}ms` }" />
            </g>
          </svg>

          <div
            v-for="p in places"
            :key="p.id"
            class="pnc-place"
            :title="`${p.label} – ${tokens[p.id] ?? 0} ${(tokens[p.id] ?? 0) === 1 ? 'token' : 'tokens'}`"
            :style="{ left: `${xOf(p.col) - PLACE / 2}px`, top: `${yOf(p.row) - PLACE / 2}px` }"
          >
            <span class="pnc-circle" :data-kind="p.kind" :data-end="(p.kind === 'end' && (tokens[p.id] ?? 0) > 0) || undefined">
              <span v-if="p.kind === 'end' && (tokens[p.id] ?? 0) > 0" :key="`end-${fired}`" class="pnc-check"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg></span>
              <span v-else-if="(tokens[p.id] ?? 0) > 0" :key="`${p.id}-${tokens[p.id]}`" class="pnc-tokens" :data-n="Math.min(4, tokens[p.id] ?? 0)">
                <i v-for="n in Math.min(4, tokens[p.id] ?? 0)" :key="n" />
              </span>
            </span>
            <span class="pnc-place-label">{{ p.label }}</span>
          </div>

          <button
            v-for="t in transitions"
            :id="`${uid}-t-${t.id}`"
            :key="t.id"
            type="button"
            class="pnc-card"
            :data-phase="phaseOf(t.id)"
            :data-person="t.person ? '' : undefined"
            :aria-label="`${t.label}, ${t.person ? t.person.name : t.agent?.name ?? 'step'} – ${stateOf(t).aria}`"
            :aria-expanded="openId === t.id"
            :aria-controls="openId === t.id ? `${uid}-pop` : undefined"
            :style="{ left: `${xOf(t.col) - CARD_W / 2}px`, top: `${yOf(t.row) - CARD_H / 2}px` }"
            @click="toggle(t.id)"
          >
            <span class="pnc-who">
              <span class="pnc-tile" :style="{ background: t.person ? 'var(--ui-pnc-tag)' : tint(colorOf.get(t.id)!) }">
                <img v-if="t.person?.photo" :src="t.person.photo" alt="" class="pnc-photo">
                <span v-else-if="t.person" class="pnc-initials">{{ initials(t.person.name) }}</span>
                <span v-else class="pnc-mark" :style="{ color: colorOf.get(t.id) }" aria-hidden="true">
                  <i v-for="(on, i) in t.agent?.mark ?? markCells(t.agent?.id ?? t.id)" :key="i" :data-on="on ? '' : undefined" :style="{ animationDelay: `${WAVE[i]}ms` }" />
                </span>
              </span>
              <span class="pnc-agent">{{ t.person?.name ?? t.agent?.name ?? 'Step' }}</span>
            </span>
            <span class="pnc-label">{{ t.label }}</span>
            <span class="pnc-foot">
              <span class="pnc-inputs" :title="`${held(t)} of ${t.inputs.length} inputs hold a token`">
                <svg viewBox="0 0 11 11" width="11" height="11" aria-hidden="true">
                  <circle cx="5.5" cy="5.5" r="4.5" class="pnc-ring" />
                  <circle v-if="held(t)" cx="5.5" cy="5.5" r="4.5" class="pnc-ring-fill" pathLength="1" :style="{ strokeDasharray: `${held(t) / Math.max(1, t.inputs.length)} 1` }" />
                </svg>
                {{ held(t) }}/{{ t.inputs.length }} {{ t.inputs.length === 1 ? 'input' : 'inputs' }}
              </span>
              <span v-if="stateOf(t).label" class="pnc-state" :data-tone="stateOf(t).tone">
                <svg v-if="stateOf(t).tone === 'ok'" viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>
                {{ stateOf(t).label }}
              </span>
            </span>
          </button>

          <Transition name="pnc-pop">
            <div
              v-if="openT"
              :id="`${uid}-pop`"
              :key="openT.id"
              class="pnc-pop"
              role="dialog"
              :aria-label="openT.label"
              :style="{ left: `${xOf(openT.col) - CARD_W / 2}px`, top: `${yOf(openT.row) + CARD_H / 2 + 6}px` }"
            >
              <span class="pnc-pop-title">{{ openT.label }}</span>
              <span class="pnc-pop-head">Needs</span>
              <span v-for="id in openT.inputs" :key="`i-${id}`" class="pnc-pop-row">
                <i :data-on="(tokens[id] ?? 0) > 0 || undefined" />{{ placeMap.get(id)?.label ?? id }}
              </span>
              <span class="pnc-pop-head">Gives</span>
              <span v-for="id in openT.outputs" :key="`o-${id}`" class="pnc-pop-row">
                <i data-out />{{ placeMap.get(id)?.label ?? id }}
              </span>
              <button
                v-if="phaseOf(openT.id) === 'approval' || (!active(phaseOf(openT.id)) && enabled(openT))"
                type="button"
                class="pnc-fire"
                @click="fireOpen"
              >
                {{ openT.person ? 'Approve' : 'Fire' }}
              </button>
            </div>
          </Transition>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.pnc {
  --ui-pnc-ink: rgba(0, 0, 0, 0.88);
  --ui-pnc-strong: #000;
  --ui-pnc-text: rgba(0, 0, 0, 0.61);
  --ui-pnc-muted: rgba(0, 0, 0, 0.45);
  --ui-pnc-faint: rgba(0, 0, 0, 0.2);
  --ui-pnc-card: #fff;
  --ui-pnc-fill: rgba(0, 0, 0, 0.03);
  --ui-pnc-tag: rgba(0, 0, 0, 0.05);
  --ui-pnc-line: rgba(0, 0, 0, 0.07);
  --ui-pnc-arc: rgba(0, 0, 0, 0.14);
  --ui-pnc-token: rgba(0, 0, 0, 0.72);
  --ui-pnc-mark: rgba(0, 96, 226, 0.78);
  --ui-pnc-blue: rgba(0, 96, 226, 0.78);
  --ui-pnc-blue-fg: #0060e2;
  --ui-pnc-blue-bg: rgba(0, 96, 226, 0.06);
  --ui-pnc-ok: color-mix(in srgb, #5fc88a 58%, #000);
  --ui-pnc-ok-bg: color-mix(in srgb, #5fc88a 16%, transparent);
  --ui-pnc-amber: #e8b000;
  --ui-pnc-warn: color-mix(in srgb, #e8b000 62%, #000);
  --ui-pnc-warn-bg: color-mix(in srgb, #e8b000 12%, transparent);
  --ui-pnc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ui-pnc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.08), 0 2px 6px -2px rgba(0, 0, 0, 0.08);
  --ui-pnc-pop-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 2px 6px -1px rgba(0, 0, 0, 0.06), 0 14px 32px -8px rgba(0, 0, 0, 0.18);
  --ui-pnc-focus: rgba(0, 96, 226, 0.7);
  --ui-pnc-ease: cubic-bezier(0.32, 0.72, 0.24, 1);
  min-width: 0;
  padding-bottom: 4px;
  border-radius: 16px;
  background: var(--ui-pnc-card);
  box-shadow: var(--ui-pnc-shadow);
  font-size: 13px;
  line-height: 20px;
  color: var(--ui-pnc-text);
}
.dark .pnc, [data-theme='dark'] .pnc {
  --ui-pnc-ink: rgba(255, 255, 255, 0.9);
  --ui-pnc-strong: #fff;
  --ui-pnc-text: rgba(255, 255, 255, 0.62);
  --ui-pnc-muted: rgba(255, 255, 255, 0.46);
  --ui-pnc-faint: rgba(255, 255, 255, 0.24);
  --ui-pnc-card: #1c1c1e;
  --ui-pnc-fill: rgba(255, 255, 255, 0.025);
  --ui-pnc-tag: rgba(255, 255, 255, 0.07);
  --ui-pnc-line: rgba(255, 255, 255, 0.08);
  --ui-pnc-arc: rgba(255, 255, 255, 0.2);
  --ui-pnc-token: rgba(255, 255, 255, 0.82);
  --ui-pnc-mark: rgba(77, 141, 255, 0.85);
  --ui-pnc-blue: rgba(77, 141, 255, 0.85);
  --ui-pnc-blue-fg: #8ab4ff;
  --ui-pnc-blue-bg: rgba(77, 141, 255, 0.13);
  --ui-pnc-ok: color-mix(in srgb, #5fc88a 88%, #fff);
  --ui-pnc-ok-bg: color-mix(in srgb, #5fc88a 18%, transparent);
  --ui-pnc-warn: color-mix(in srgb, #e8b000 88%, #fff);
  --ui-pnc-warn-bg: color-mix(in srgb, #e8b000 18%, transparent);
  --ui-pnc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ui-pnc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 8px rgba(0, 0, 0, 0.5);
  --ui-pnc-pop-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 16px 40px -8px rgba(0, 0, 0, 0.7);
  --ui-pnc-focus: rgba(77, 141, 255, 0.8);
}

.pnc-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 8px; padding: 14px 14px 0 18px; min-height: 42px; }
.pnc-brand { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pnc-logo { display: grid; grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; place-content: center; width: 16px; height: 16px; flex-shrink: 0; }
.pnc-logo i { border-radius: 0.75px; background: var(--ui-pnc-mark); }
.pnc-logo i[data-off] { opacity: 0; }
.pnc-logo[data-on] i { opacity: 1; animation: pnc-twinkle 1.2s ease-in-out infinite both; }
.pnc-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; color: var(--ui-pnc-strong); }
.pnc-stats { display: flex; align-items: center; gap: 14px; margin-left: auto; font-size: 12px; line-height: 16px; color: var(--ui-pnc-muted); white-space: nowrap; font-variant-numeric: tabular-nums; }
.pnc[data-compact] .pnc-brand { width: 100%; }
.pnc[data-compact] .pnc-stats { margin-left: 0; width: 100%; }
.pnc-stat { display: inline-flex; align-items: center; gap: 5px; }
.pnc-stat svg { color: var(--ui-pnc-muted); fill: currentColor; }
.pnc-stat svg[fill='none'] { fill: none; }
.pnc-stat b { font-weight: 500; color: var(--ui-pnc-strong); }
.pnc-controls { display: inline-flex; gap: 2px; margin-left: -4px; }
.pnc-icon-btn { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 7px; color: var(--ui-pnc-text); cursor: pointer; transition: background-color 160ms ease; }
.pnc-icon-btn svg { fill: currentColor; }
.pnc-icon-btn svg[fill='none'] { fill: none; }
.pnc-icon-btn:hover { background: var(--ui-pnc-tag); color: var(--ui-pnc-ink); }
.pnc button:focus-visible { outline: 2px solid var(--ui-pnc-focus); outline-offset: 2px; }

.pnc-frame { margin: 8px 1px 0; overflow: hidden; }
.pnc-frame[data-scroll] { overflow-x: auto; }
.pnc-zoom { position: relative; margin: 0 auto; }
.pnc-net { position: absolute; top: 0; left: 0; transform-origin: 0 0; }
.pnc-arcs { position: absolute; inset: 0; overflow: visible; }
.pnc-arc { fill: none; stroke: var(--ui-pnc-arc); stroke-width: 1.25; stroke-linecap: round; stroke-linejoin: round; }
.pnc-head-tip { fill: var(--ui-pnc-arc); }
.pnc-light path:not(.pnc-light-tip) { fill: none; stroke: var(--ui-pnc-blue); stroke-width: 2; stroke-linecap: round; animation: pnc-run 812ms cubic-bezier(0.45, 0, 0.25, 1) infinite; }
.pnc-light-tip { fill: var(--ui-pnc-blue); opacity: 0; animation: pnc-tip 812ms linear infinite; }

.pnc-place { position: absolute; z-index: 1; width: 28px; height: 28px; }
.pnc-circle { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--ui-pnc-card); box-shadow: var(--ui-pnc-shadow); transition: box-shadow 260ms, background-color 260ms; }
.pnc-circle[data-end] { color: var(--ui-pnc-ok); background: var(--ui-pnc-ok-bg); box-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ui-pnc-ok) 50%, transparent); }
.pnc-circle[data-kind='end'] { position: relative; }
/* An empty end place shows a ring inside */
.pnc-circle[data-kind='end']:not([data-end])::after { content: ''; position: absolute; inset: 4px; border-radius: 50%; box-shadow: inset 0 0 0 0.5px var(--ui-pnc-faint); }
.pnc-check { display: grid; animation: pnc-pop 360ms var(--ui-pnc-ease) backwards; }
.pnc-tokens { display: flex; flex-wrap: wrap; justify-content: center; gap: 2.5px; max-width: 13px; }
.pnc-tokens i { width: 5px; height: 5px; border-radius: 1.25px; background: var(--ui-pnc-token); animation: pnc-pop 320ms var(--ui-pnc-ease) backwards; }
.pnc-place-label { position: absolute; top: 35px; left: 50%; transform: translateX(-50%); font-size: 12px; line-height: 16px; color: var(--ui-pnc-text); white-space: nowrap; }

.pnc-card {
  position: absolute;
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 172px;
  height: 94px;
  padding: 11px 13px 12px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--ui-pnc-card);
  box-shadow: var(--ui-pnc-shadow);
  color: var(--ui-pnc-ink);
  text-align: left;
  cursor: pointer;
  transition: box-shadow 220ms, background-color 260ms;
}
.pnc-card:hover { box-shadow: var(--ui-pnc-shadow-hover); }
.pnc-card[aria-expanded='true'] { box-shadow: var(--ui-pnc-shadow-hover), 0 0 0 1px var(--ui-pnc-blue); }
/* A soft light sweeping across an active card – slower and amber while a person decides */
.pnc-card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--ui-pnc-blue) 11%, transparent) 46%, color-mix(in srgb, var(--ui-pnc-blue) 16%, transparent) 50%, color-mix(in srgb, var(--ui-pnc-blue) 11%, transparent) 54%, transparent 70%) 160% 0 / 250% 100%;
  opacity: 0;
  pointer-events: none;
  transition: opacity 300ms;
}
.pnc-card:is([data-phase='taking'], [data-phase='working'], [data-phase='giving'])::after { opacity: 1; animation: pnc-sweep 1.6s cubic-bezier(0.45, 0, 0.25, 1) infinite; }
.pnc-card[data-phase='approval']::after { opacity: 1; background-image: linear-gradient(105deg, transparent 30%, color-mix(in srgb, var(--ui-pnc-amber) 11%, transparent) 46%, color-mix(in srgb, var(--ui-pnc-amber) 16%, transparent) 50%, color-mix(in srgb, var(--ui-pnc-amber) 11%, transparent) 54%, transparent 70%); animation: pnc-sweep 2.6s cubic-bezier(0.45, 0, 0.25, 1) infinite; }
.pnc-who { display: flex; align-items: center; gap: 8px; min-width: 0; }
.pnc-tile { display: grid; place-items: center; flex-shrink: 0; width: 22px; height: 22px; border-radius: 7px; overflow: hidden; }
.pnc-photo { width: 100%; height: 100%; object-fit: cover; }
.pnc-card[data-phase='approval'] .pnc-tile { animation: pnc-breathe 1.4s ease-in-out infinite; }
.pnc-initials { font-size: 9px; line-height: 1; font-weight: 600; color: var(--ui-pnc-ink); }
.pnc-mark { display: grid; grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; place-content: center; width: 16px; height: 16px; }
.pnc-mark i { border-radius: 0.75px; background: currentColor; opacity: 0; }
.pnc-mark i[data-on] { opacity: 1; }
.pnc-card:is([data-phase='taking'], [data-phase='working'], [data-phase='giving']) .pnc-mark i { opacity: 1; animation: pnc-twinkle 1.2s ease-in-out infinite both; }
.pnc-agent { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 16px; font-weight: 500; color: var(--ui-pnc-muted); }
.pnc-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; line-height: 20px; font-weight: 500; color: var(--ui-pnc-strong); }
.pnc-card:is([data-phase='taking'], [data-phase='working'], [data-phase='giving']) .pnc-label {
  background: linear-gradient(90deg, var(--ui-pnc-text) 0, var(--ui-pnc-text) 35%, var(--ui-pnc-strong) 50%, var(--ui-pnc-text) 65%, var(--ui-pnc-text) 100%);
  background-size: 300% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: pnc-shimmer 1.8s linear infinite;
}
.pnc-foot { position: relative; z-index: 1; display: flex; align-items: center; justify-content: space-between; gap: 6px; font-size: 12px; line-height: 16px; color: var(--ui-pnc-muted); white-space: nowrap; }
.pnc-inputs { display: inline-flex; align-items: center; gap: 6px; font-variant-numeric: tabular-nums; }
.pnc-ring { fill: none; stroke: var(--ui-pnc-faint); stroke-width: 1.2; }
.pnc-ring-fill { fill: none; stroke: var(--ui-pnc-text); stroke-width: 1.2; transform: rotate(-90deg); transform-origin: 50% 50%; transition: stroke-dasharray 300ms ease; }
.pnc-state { display: inline-flex; align-items: center; gap: 4px; }
.pnc-state[data-tone='blue'] { color: var(--ui-pnc-blue-fg); }
.pnc-state[data-tone='ok'] { color: var(--ui-pnc-ok); }
.pnc-state[data-tone='warn'] { color: var(--ui-pnc-warn); }

.pnc-pop { position: absolute; z-index: 5; display: grid; gap: 2px; width: 190px; padding: 10px 12px 12px; border-radius: 12px; background: var(--ui-pnc-card); box-shadow: var(--ui-pnc-pop-shadow); font-size: 12px; line-height: 18px; }
.pnc-pop-title { font-size: 13px; line-height: 20px; font-weight: 500; color: var(--ui-pnc-strong); }
.pnc-pop-head { margin-top: 6px; font-size: 11px; line-height: 16px; color: var(--ui-pnc-muted); }
.pnc-pop-row { display: flex; align-items: center; gap: 7px; color: var(--ui-pnc-ink); }
.pnc-pop-row i { width: 8px; height: 8px; border-radius: 50%; box-shadow: inset 0 0 0 1.2px var(--ui-pnc-faint); }
.pnc-pop-row i[data-on] { background: var(--ui-pnc-token); box-shadow: none; }
.pnc-pop-row i[data-out] { border-radius: 2px; }
.pnc-fire { margin-top: 10px; height: 28px; border-radius: 7px; font-size: 12px; font-weight: 500; color: var(--ui-pnc-card); background: var(--ui-pnc-strong); cursor: pointer; }
.pnc-pop-enter-active { transition: opacity 160ms ease, transform 200ms var(--ui-pnc-ease); }
.pnc-pop-leave-active { transition: opacity 120ms ease; }
.pnc-pop-enter-from { opacity: 0; transform: translateY(-4px) scale(0.98); }
.pnc-pop-leave-to { opacity: 0; }

@keyframes pnc-run { from { stroke-dashoffset: var(--len); } to { stroke-dashoffset: calc(var(--len) - 1.15); } }
@keyframes pnc-tip { 0%, 57% { opacity: 0; } 62%, 70% { opacity: 1; } 88%, 100% { opacity: 0; } }
@keyframes pnc-twinkle { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes pnc-sweep { from { background-position: 160% 0; } to { background-position: -60% 0; } }
@keyframes pnc-shimmer { from { background-position: 100% 0; } to { background-position: 0% 0; } }
@keyframes pnc-breathe { 50% { opacity: 0.55; } }
@keyframes pnc-pop { from { transform: scale(0.4); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .pnc *, .pnc *::after { animation: none !important; transition: none !important; }
  .pnc-light { display: none; }
}
</style>
