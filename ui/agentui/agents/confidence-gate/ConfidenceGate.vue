<script lang="ts">
export interface GateSource {
  name: string
  /** Iconify name */
  logo?: string
}

export interface GateDecision {
  id: string
  /** How sure the model was, 0 to 1 */
  score: number
  /** Known afterwards: whether the decision was right; leave it out while unknown */
  correct?: boolean
  source?: GateSource
  title?: string
  text?: string
  /** The model's typed answer, e.g. { name: 'intent', value: 'refund' } */
  output?: { name: string, value: string }
}

export interface GateModel {
  /** Seeds the pixel mark */
  id?: string
  name: string
  subtitle?: string
}

export interface GateWay {
  label: string
  via?: string
  /** Iconify name; without it a bolt (auto) or a person mark (review) */
  logo?: string
}

const COLS = 10
// The step from one card to the next, in ms
const T = { land: 620, light2: 980, rest: 1714, off: 1806, run: 560 }
// Comet layers: length as a share of the wire, opacity
const COMET = [[0.7, 0.18], [0.525, 0.35], [0.35, 0.6], [0.175, 1]] as const

const pct = (n: number) => `${Math.round(n * 100)}%`
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import GatePixelMark from './GatePixelMark.vue'
import GateRoll from './GateRoll.vue'

const props = withDefaults(defineProps<{
  /** The latest decisions, oldest first – the last one is shown in the input card */
  decisions: GateDecision[]
  model: GateModel
  auto?: GateWay
  review?: GateWay
  /** Controlled threshold, 0 to 1 in steps of 0.01 */
  threshold?: number
  defaultThreshold?: number
  /** The lowest score on the scale; lower scores sit in the first column */
  min?: number
  /** How many of the latest decisions are shown and counted */
  window?: number
  /** Subtitle of the input card */
  arrivedLabel?: string
}>(), {
  auto: () => ({ label: 'On its own' }),
  review: () => ({ label: 'Human review' }),
  threshold: undefined,
  defaultThreshold: 0.85,
  min: 0.5,
  window: 80,
  arrivedLabel: 'Just came in',
})

const emit = defineEmits<{ 'update:threshold': [threshold: number] }>()

defineSlots<{
  'source-logo'?: (props: { source: GateSource }) => unknown
  'auto-logo'?: () => unknown
  'review-logo'?: () => unknown
}>()

const uid = useId()
const inner = ref(props.threshold ?? props.defaultThreshold)
watch(() => props.threshold, (v) => { if (v !== undefined) inner.value = v })
const threshold = computed(() => props.threshold ?? inner.value)
function setThreshold(v: number) {
  const next = Math.min(1, Math.max(props.min, Math.round(v * 100) / 100))
  inner.value = next
  emit('update:threshold', next)
}

const shown = computed(() => props.decisions.slice(-props.window))
const newest = computed(() => shown.value.at(-1))

// The newest decision lands in the chart, then reaches its way out, a moment after it comes in
const landedId = ref<string | undefined>(newest.value?.id)
const routedId = ref<string | undefined>(newest.value?.id)
const landed = computed(() => shown.value.filter(d => d.id !== newest.value?.id || landedId.value === d.id))
const routed = computed(() => shown.value.filter(d => d.id !== newest.value?.id || routedId.value === d.id))

const isAuto = (d: GateDecision) => d.score >= threshold.value - 1e-9
const column = (score: number) => Math.min(COLS - 1, Math.max(0, Math.floor(((score - props.min) / (1 - props.min)) * COLS)))

const columns = computed(() => {
  const cols: GateDecision[][] = Array.from({ length: COLS }, () => [])
  for (const d of shown.value) cols[column(d.score)]!.push(d)
  return cols
})

const stats = computed(() => {
  const list = landed.value
  const autos = list.filter(isAuto)
  const knownAuto = autos.filter(d => d.correct !== undefined)
  const wrong = list.filter(d => d.correct === false)
  return {
    total: list.length,
    automated: list.length ? autos.length / list.length : 0,
    accuracy: knownAuto.length ? knownAuto.filter(d => d.correct).length / knownAuto.length : 1,
    caught: wrong.filter(d => !isAuto(d)).length,
    wrong: wrong.length,
  }
})
const autoCount = computed(() => routed.value.filter(isAuto).length)
const reviewCount = computed(() => routed.value.length - autoCount.value)
const valueText = computed(() => `${threshold.value.toFixed(2)}: ${pct(stats.value.automated)} on their own`)
const at = computed(() => ((threshold.value - props.min) / (1 - props.min)) * 100)

// Squares shrink when a column grows taller than the chart
const chart = useTemplateRef<HTMLElement>('chart')
const chartW = ref(258)
const sq = computed(() => {
  const gap = 2
  const rows = Math.max(1, ...columns.value.map(c => Math.ceil(c.length / 3)))
  const byWidth = (chartW.value / COLS - 2 * gap) / 3
  const byHeight = (90 + gap) / rows - gap
  return Math.max(2, Math.min(7, Math.floor(Math.min(byWidth, byHeight) * 2) / 2))
})

// Motion state
const reduced = ref(false)
const busyIn = ref(false)
const busyGate = ref(false)
const lit = ref<'in' | 'auto' | 'review' | null>(null)
const sliding = ref<string>()
// The landed square keeps a ring until the light leaves the gate
const fresh = ref<string>()
const live = ref('')
let timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))

watch(() => newest.value?.id, (id, old) => {
  if (!id || id === old) return
  const d = newest.value!
  timers.forEach(clearTimeout)
  timers = []
  const way = isAuto(d) ? 'auto' : 'review'
  const say = () => { live.value = `${d.title ?? d.output?.value ?? 'Decision'}: score ${d.score.toFixed(2)}, ${props[way].label}` }
  if (reduced.value) {
    landedId.value = id
    routedId.value = id
    say()
    return
  }
  busyIn.value = true
  busyGate.value = true
  lit.value = 'in'
  run('in')
  later(T.land, () => {
    sliding.value = id
    fresh.value = id
    landedId.value = id
    routedId.value = id
    lit.value = null
  })
  later(T.light2, () => {
    fresh.value = undefined
    lit.value = way
    run(way)
    say()
  })
  later(T.rest, () => {
    busyIn.value = false
    busyGate.value = false
  })
  later(T.off, () => { lit.value = null })
})

// Wires between the cards, measured
const stage = useTemplateRef<HTMLElement>('stage')
const inputCard = useTemplateRef<HTMLElement>('inputCard')
const gateCard = useTemplateRef<HTMLElement>('gateCard')
const autoCard = useTemplateRef<HTMLElement>('autoCard')
const reviewCard = useTemplateRef<HTMLElement>('reviewCard')
const size = ref({ w: 0, h: 0 })
const wires = ref<{ in: string, auto: string, review: string, ports: [number, number][] } | null>(null)

function measure() {
  if (chart.value) chartW.value = chart.value.clientWidth
  const s = stage.value
  if (!s || !inputCard.value || !gateCard.value || !autoCard.value || !reviewCard.value) return
  const o = s.getBoundingClientRect()
  size.value = { w: o.width, h: o.height }
  const r = (el: HTMLElement) => {
    const b = el.getBoundingClientRect()
    return { l: b.left - o.left, r: b.right - o.left, cy: b.top - o.top + b.height / 2 }
  }
  const i = r(inputCard.value)
  const g = r(gateCard.value)
  const a = r(autoCard.value)
  const v = r(reviewCard.value)
  // Stacked layouts have no wires
  if (g.l < i.r || a.l < g.r) {
    wires.value = null
    return
  }
  const bend = (tx: number, ty: number) => {
    const mx = (g.r + tx) / 2
    const dy = ty - g.cy
    const k = Math.min(12, Math.abs(dy) / 2, mx - g.r)
    const s1 = Math.sign(dy)
    if (!k) return `M${g.r} ${g.cy}H${tx}`
    return `M${g.r} ${g.cy}H${mx - k}Q${mx} ${g.cy} ${mx} ${g.cy + s1 * k}V${ty - s1 * k}Q${mx} ${ty} ${mx + k} ${ty}H${tx}`
  }
  wires.value = {
    in: `M${i.r} ${i.cy}H${g.l}`,
    auto: bend(a.l, a.cy),
    review: bend(v.l, v.cy),
    ports: [[i.r, i.cy], [g.l, i.cy], [g.r, g.cy], [a.l, a.cy], [v.l, v.cy]],
  }
}

const comet = { in: useTemplateRef<SVGGElement>('cometIn'), auto: useTemplateRef<SVGGElement>('cometAuto'), review: useTemplateRef<SVGGElement>('cometReview') }
function run(which: 'in' | 'auto' | 'review') {
  nextTick(() => {
    const g = comet[which].value
    if (!g) return
    const paths = [...g.querySelectorAll('path')]
    const total = paths[0]?.getTotalLength() ?? 0
    const tail = COMET[0][0] * total
    paths.forEach((p, k) => {
      const len = COMET[k]![0] * total
      p.style.strokeDasharray = `${len} ${total + tail + 1}`
      p.animate(
        [{ strokeDashoffset: len }, { strokeDashoffset: len - total - tail }],
        { duration: T.run, easing: 'cubic-bezier(0.45, 0, 0.25, 1)', fill: 'both' },
      )
    })
  })
}

let ro: ResizeObserver | undefined
let mq: MediaQueryList | undefined
const onMq = () => { reduced.value = !!mq?.matches }
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  measure()
  ro = new ResizeObserver(measure)
  if (stage.value) ro.observe(stage.value)
  if (chart.value) ro.observe(chart.value)
})
onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  ro?.disconnect()
  mq?.removeEventListener('change', onMq)
})

</script>

<template>
  <div class="cgt">
    <span class="cgt-sr" aria-live="polite">{{ live }}</span>
    <div ref="stage" class="cgt-stage">
      <svg v-if="wires" class="cgt-wires" :width="size.w" :height="size.h" :viewBox="`0 0 ${size.w} ${size.h}`" aria-hidden="true">
        <path :d="wires.in" class="cgt-wire" :data-on="lit === 'in' || undefined" />
        <path :d="wires.auto" class="cgt-wire" :data-on="lit === 'auto' || undefined" />
        <path :d="wires.review" class="cgt-wire" data-dashed="" :data-on="lit === 'review' || undefined" />
        <g ref="cometIn" class="cgt-light" :data-run="lit === 'in' || undefined">
          <path v-for="(c, k) in COMET" :key="k" :d="wires.in" :style="{ opacity: c[1] }" />
        </g>
        <g ref="cometAuto" class="cgt-light" :data-run="lit === 'auto' || undefined">
          <path v-for="(c, k) in COMET" :key="k" :d="wires.auto" :style="{ opacity: c[1] }" />
        </g>
        <g ref="cometReview" class="cgt-light" :data-run="lit === 'review' || undefined">
          <path v-for="(c, k) in COMET" :key="k" :d="wires.review" :style="{ opacity: c[1] }" />
        </g>
      </svg>
      <svg v-if="wires" class="cgt-wires cgt-ports" :width="size.w" :height="size.h" :viewBox="`0 0 ${size.w} ${size.h}`" aria-hidden="true">
        <circle
          v-for="([x, y], k) in wires.ports"
          :key="k"
          :cx="x"
          :cy="y"
          r="3.5"
          class="cgt-port"
          :data-on="(k < 2 && lit === 'in') || (k === 2 && !!lit && lit !== 'in') || (k === 3 && lit === 'auto') || (k === 4 && lit === 'review') || undefined"
        />
      </svg>

      <!-- Input -->
      <div ref="inputCard" class="cgt-card cgt-input">
        <div class="cgt-swap" style="--cgt-d: 0ms">
          <Transition name="cgt-swap">
            <div :key="newest?.id" class="cgt-layer">
              <div class="cgt-head">
                <span class="cgt-logo">
                  <slot v-if="newest?.source" name="source-logo" :source="newest.source">
                    <UIcon v-if="newest.source.logo" :name="newest.source.logo" class="size-4" />
                  </slot>
                </span>
                <span class="cgt-who">
                  <b dir="auto">{{ newest?.source?.name }}</b>
                  <span>{{ arrivedLabel }}</span>
                </span>
              </div>
            </div>
          </Transition>
        </div>
        <div class="cgt-event">
          <div class="cgt-event-body">
            <div class="cgt-swap" style="--cgt-d: 70ms">
              <Transition name="cgt-swap">
                <div :key="newest?.id" class="cgt-layer">
                  <p class="cgt-event-title" dir="auto">{{ newest?.title }}</p>
                </div>
              </Transition>
            </div>
            <div class="cgt-swap" style="--cgt-d: 140ms">
              <Transition name="cgt-swap">
                <div :key="newest?.id" class="cgt-layer">
                  <p class="cgt-event-text" dir="auto">{{ newest?.text }}</p>
                </div>
              </Transition>
            </div>
          </div>
        </div>
        <div class="cgt-answer">
          <GatePixelMark :id="model.id ?? model.name" :busy="busyIn" />
          <div class="cgt-swap cgt-out-swap" style="--cgt-d: 210ms">
            <Transition name="cgt-swap">
              <div :key="newest?.id" class="cgt-layer">
                <code v-if="newest?.output" class="cgt-out" dir="auto"><span>{{ newest.output.name }}:</span> {{ newest.output.value }}</code>
              </div>
            </Transition>
          </div>
          <div class="cgt-swap" style="--cgt-d: 280ms">
            <Transition name="cgt-swap">
              <div :key="newest?.id" class="cgt-layer">
                <span v-if="newest" class="cgt-score" :data-side="isAuto(newest) ? 'auto' : 'review'">{{ newest.score.toFixed(2) }}</span>
              </div>
            </Transition>
          </div>
        </div>
      </div>

      <!-- Gate -->
      <div ref="gateCard" class="cgt-card cgt-gate">
        <div class="cgt-head">
          <span class="cgt-logo"><GatePixelMark :id="model.id ?? model.name" :busy="busyGate" /></span>
          <span class="cgt-who">
            <b dir="auto">{{ model.name }}</b>
            <span v-if="model.subtitle" dir="auto">{{ model.subtitle }}</span>
          </span>
          <span class="cgt-tag">{{ stats.total }} decisions</span>
        </div>
        <div class="cgt-plot">
          <div class="cgt-sides" aria-hidden="true">
            <span data-side="review" :title="review.label">{{ review.label }}</span>
            <span data-side="auto" :title="auto.label">{{ auto.label }}</span>
          </div>
          <div ref="chart" class="cgt-chart" :style="{ '--cgt-at': `${at}%`, '--cgt-sq': `${sq}px` }">
            <div class="cgt-cols" aria-hidden="true">
              <span v-for="(col, c) in columns" :key="c" class="cgt-colm">
                <i
                  v-for="d in col"
                  :key="d.id"
                  :data-side="isAuto(d) ? 'auto' : 'review'"
                  :data-wrong="d.correct === false || undefined"
                  :data-hidden="(d.id === newest?.id && landedId !== d.id) || undefined"
                  :data-slide="sliding === d.id || undefined"
                  :data-new="fresh === d.id || undefined"
                  :style="sliding === d.id ? { '--cgt-from': isAuto(d) ? '14px' : '-14px' } : undefined"
                />
              </span>
            </div>
            <span class="cgt-line" aria-hidden="true">
              <span class="cgt-flag">{{ threshold.toFixed(2) }}</span>
            </span>
            <input
              :id="`${uid}-range`"
              class="cgt-range"
              type="range"
              :min="min"
              max="1"
              step="0.01"
              :value="threshold"
              aria-label="Threshold – decisions at or above it run on their own"
              :aria-valuetext="valueText"
              @input="setThreshold(Number(($event.target as HTMLInputElement).value))"
            >
          </div>
          <div class="cgt-axis" aria-hidden="true">
            <span>{{ min.toFixed(2) }}</span>
            <span>{{ ((min + 1) / 2).toFixed(2) }}</span>
            <span>1.00</span>
          </div>
        </div>
        <dl class="cgt-stats">
          <div>
            <dt>Automated</dt>
            <dd><GateRoll :value="pct(stats.automated)" /><span class="cgt-sr">{{ pct(stats.automated) }}</span></dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd><GateRoll :value="pct(stats.accuracy)" /><span class="cgt-sr">{{ pct(stats.accuracy) }}</span></dd>
          </div>
          <div>
            <dt>Caught</dt>
            <dd>
              <GateRoll :value="String(stats.caught)" /><span class="cgt-of" aria-hidden="true"> of {{ stats.wrong }}</span>
              <span class="cgt-sr">{{ stats.caught }} of {{ stats.wrong }}</span>
            </dd>
          </div>
        </dl>
      </div>

      <!-- Ways out -->
      <div class="cgt-outs">
        <div ref="autoCard" class="cgt-card cgt-target">
          <div class="cgt-head">
            <span class="cgt-logo" data-side="auto">
              <slot name="auto-logo">
                <UIcon v-if="auto.logo" :name="auto.logo" class="size-4" />
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 2.6a.8.8 0 0 0-1.4-.5L4 12.6a.9.9 0 0 0 .7 1.4h6.2l-.5 7.4a.8.8 0 0 0 1.4.5L20 11.4a.9.9 0 0 0-.7-1.4h-6.2l.4-7.4Z" /></svg>
              </slot>
            </span>
            <span class="cgt-who">
              <b dir="auto">{{ auto.label }}</b>
              <span v-if="auto.via" dir="auto">{{ auto.via }}</span>
            </span>
            <span :key="`a${autoCount}`" class="cgt-count" data-side="auto" :data-lit="lit === 'auto' || undefined">{{ autoCount }}</span>
          </div>
        </div>
        <div ref="reviewCard" class="cgt-card cgt-target">
          <div class="cgt-head">
            <span class="cgt-logo" data-side="review">
              <slot name="review-logo">
                <UIcon v-if="review.logo" :name="review.logo" class="size-4" />
                <GatePixelMark v-else full />
              </slot>
            </span>
            <span class="cgt-who">
              <b dir="auto">{{ review.label }}</b>
              <span v-if="review.via" dir="auto">{{ review.via }}</span>
            </span>
            <span :key="`r${reviewCount}`" class="cgt-count" data-side="review" :data-lit="lit === 'review' || undefined">{{ reviewCount }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.cgt {
  --cgt-card: #fff;
  --cgt-fg: rgba(0, 0, 0, 0.61);
  --cgt-strong: #000;
  --cgt-title: rgba(0, 0, 0, 0.88);
  --cgt-muted: rgba(0, 0, 0, 0.45);
  --cgt-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --cgt-well: rgba(0, 0, 0, 0.03);
  --cgt-well-ring: rgba(0, 0, 0, 0.08);
  --cgt-tile-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.035), 0 1px 1px rgba(0, 0, 0, 0.035);
  --cgt-tag: rgba(0, 0, 0, 0.05);
  --cgt-accent: #0190fe;
  --cgt-accent-text: #0070d6;
  --cgt-accent-soft: rgba(1, 144, 254, 0.1);
  --cgt-pink: #ec3f75;
  --cgt-pink-text: #c92a5c;
  --cgt-pink-soft: rgba(236, 63, 117, 0.1);
  --cgt-wrong: #f04438;
  --cgt-sq-auto: color-mix(in srgb, var(--cgt-accent) 42%, var(--cgt-card));
  --cgt-sq-review: color-mix(in srgb, var(--cgt-pink) 56%, var(--cgt-card));
  --cgt-wire: rgba(1, 144, 254, 0.26);
  --cgt-pixel: rgba(0, 96, 226, 0.78);
  position: relative;
  width: 100%;
  max-width: 772px;
  margin-inline: auto;
  container-type: inline-size;
  font-family: Inter, InterVariable, ui-sans-serif, system-ui, sans-serif;
  font-size: 13px;
  line-height: 20px;
  color: var(--cgt-fg);
}
.dark .cgt {
  --cgt-card: #1c1c1e;
  --cgt-fg: rgba(255, 255, 255, 0.62);
  --cgt-strong: #fff;
  --cgt-title: rgba(255, 255, 255, 0.9);
  --cgt-muted: rgba(255, 255, 255, 0.46);
  --cgt-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.4);
  --cgt-well: rgba(255, 255, 255, 0.04);
  --cgt-well-ring: rgba(255, 255, 255, 0.14);
  --cgt-tile-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07), 0 1px 1px rgba(0, 0, 0, 0.3);
  --cgt-tag: rgba(255, 255, 255, 0.07);
  --cgt-accent: #4fb0fe;
  --cgt-accent-text: #4fb0fe;
  --cgt-accent-soft: rgba(79, 176, 254, 0.14);
  --cgt-pink: #ff6b98;
  --cgt-pink-text: #ff8db0;
  --cgt-pink-soft: rgba(255, 107, 152, 0.15);
  --cgt-wrong: #ff6b5f;
  --cgt-sq-auto: color-mix(in srgb, var(--cgt-accent) 68%, var(--cgt-card));
  --cgt-sq-review: color-mix(in srgb, var(--cgt-pink) 68%, var(--cgt-card));
  --cgt-wire: rgba(79, 176, 254, 0.32);
  --cgt-pixel: rgba(77, 141, 255, 0.85);
}
.cgt-sr {
  position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;
}
.cgt-stage {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1.118fr) minmax(0, 1.529fr) minmax(0, 1fr);
  column-gap: 36px;
  align-items: center;
}
.cgt-wires { position: absolute; inset: 0; z-index: 0; overflow: visible; pointer-events: none; }
.cgt-ports { z-index: 2; }
.cgt-wire { fill: none; stroke: var(--cgt-wire); stroke-width: 1.25; transition: stroke 0.3s; }
.cgt-wire[data-dashed] { stroke-dasharray: 4 4; }
.cgt-wire[data-on] { stroke: color-mix(in oklab, var(--cgt-accent) 55%, transparent); }
.cgt-port { fill: var(--cgt-card); stroke: color-mix(in srgb, var(--cgt-accent) 40%, transparent); stroke-width: 1.5; transition: stroke 0.3s; }
.cgt-port[data-on] { stroke: var(--cgt-accent); }
.cgt-light { filter: drop-shadow(0 0 3px color-mix(in srgb, var(--cgt-accent) 60%, transparent)); visibility: hidden; }
.cgt-light[data-run] { visibility: visible; }
.cgt-light path { fill: none; stroke: var(--cgt-accent); stroke-width: 2; stroke-linecap: round; stroke-dasharray: 0 10000; }

.cgt-card {
  position: relative;
  z-index: 1;
  display: grid;
  gap: 8px;
  padding: 6px;
  min-width: 0;
  border-radius: 12px;
  background: var(--cgt-card);
  box-shadow: var(--cgt-shadow);
}
.cgt-head { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 6px 6px 2px; }
.cgt-logo {
  display: grid; place-items: center; flex-shrink: 0;
  width: 28px; height: 28px; border-radius: 8px;
  background: var(--cgt-card); box-shadow: var(--cgt-shadow);
}
.cgt-logo[data-side='auto'] { background: var(--cgt-accent-soft); color: var(--cgt-accent); box-shadow: none; }
.cgt-logo[data-side='review'] { background: var(--cgt-pink-soft); color: var(--cgt-pink); box-shadow: none; }
.cgt-who { display: grid; flex: 1; min-width: 0; line-height: 16px; }
.cgt-who > * { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cgt-who b { font-weight: 500; color: var(--cgt-strong); }
.cgt-who span { font-size: 12px; color: var(--cgt-muted); }
.cgt-tag, .cgt-count {
  flex-shrink: 0; padding: 0 6px; border-radius: 5px;
  font-size: 11px; font-weight: 500; line-height: 18px;
  background: var(--cgt-tag); font-variant-numeric: tabular-nums;
}
.cgt-count { padding: 0 5px; animation: cgt-bump 0.36s cubic-bezier(0.32, 0.72, 0.24, 1); }
.cgt-count[data-lit][data-side='auto'] { background: var(--cgt-accent-soft); color: var(--cgt-accent-text); }
.cgt-count[data-lit][data-side='review'] { background: var(--cgt-pink-soft); color: var(--cgt-pink-text); }

/* Input */
.cgt-swap { display: grid; min-width: 0; }
.cgt-layer { grid-area: 1 / 1; min-width: 0; }
.cgt-swap-enter-active { animation: cgt-blur-in 0.46s cubic-bezier(0.32, 0.72, 0.24, 1) calc(0.12s + var(--cgt-d, 0ms)) both; }
.cgt-swap-leave-active { animation: cgt-blur-out 0.26s ease var(--cgt-d, 0ms) both; }
.cgt-event {
  padding: 10px 12px; border-radius: 8px;
  background: var(--cgt-well); box-shadow: inset 0 0 0 0.5px var(--cgt-well-ring);
}
.cgt-event-body { display: grid; gap: 4px; }
.cgt-event p { margin: 0; font-size: 12px; line-height: 18px; }
.cgt-event-title { font-weight: 500; color: var(--cgt-title); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cgt-event-text { height: 54px; overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; }
.cgt-answer {
  display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 10px; min-width: 0;
  border-radius: 8px; background: var(--cgt-card); box-shadow: var(--cgt-tile-shadow);
}
.cgt-out-swap { flex: 1; }
.cgt-out {
  display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 11px; line-height: 20px; color: var(--cgt-title);
}
.cgt-out span { color: var(--cgt-fg); }
.cgt-score {
  padding: 0 5px; border-radius: 5px; font-size: 11px; font-weight: 500; line-height: 18px;
  transition: background-color 0.2s, color 0.2s; font-variant-numeric: tabular-nums;
}
.cgt-score[data-side='auto'] { color: var(--cgt-accent-text); background: var(--cgt-accent-soft); }
.cgt-score[data-side='review'] { color: var(--cgt-pink-text); background: var(--cgt-pink-soft); }

/* Pixel mark */
.cgt-mark { display: grid; grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; justify-content: center; align-content: center; width: 16px; height: 16px; flex-shrink: 0; }
.cgt-mark i { border-radius: 0.75px; background: var(--cgt-pixel); opacity: 0; }
.cgt-mark[data-person] i { background: currentColor; }
.cgt-mark i[data-on] { opacity: 1; }
.cgt-mark[data-busy] i[data-on] { animation: cgt-pixel 1.2s ease-in-out infinite backwards; }

/* Gate */
.cgt-plot {
  display: grid; gap: 6px; padding: 10px 12px 8px; border-radius: 8px;
  background: var(--cgt-well); box-shadow: inset 0 0 0 0.5px var(--cgt-well-ring);
}
.cgt-sides { display: flex; justify-content: space-between; gap: 12px; font-size: 11px; font-weight: 500; line-height: 16px; }
.cgt-sides span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cgt-sides [data-side='review'] { color: var(--cgt-pink-text); }
.cgt-sides [data-side='auto'] { color: var(--cgt-accent-text); }
.cgt-chart { position: relative; height: 112px; }
.cgt-cols {
  position: absolute; inset: 0; padding-top: 22px; overflow: hidden;
  display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); align-items: end;
}
.cgt-colm {
  display: flex; flex-wrap: wrap-reverse; align-content: flex-start; gap: 2px;
  width: calc(3 * var(--cgt-sq) + 4px); justify-self: center;
}
.cgt-colm i { width: var(--cgt-sq); height: var(--cgt-sq); transition: background-color 0.22s; }
.cgt-colm i[data-side='auto'] { background: var(--cgt-sq-auto); }
.cgt-colm i[data-side='review'] { background: var(--cgt-sq-review); }
.cgt-colm i[data-wrong] { background: var(--cgt-wrong); }
.cgt-colm i[data-hidden] { visibility: hidden; }
.cgt-colm i[data-new][data-side='auto'] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--cgt-accent) 40%, transparent); }
.cgt-colm i[data-new][data-side='review'] { box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--cgt-pink) 40%, transparent); }
.cgt-colm i[data-slide] { animation: cgt-slide 0.42s cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.cgt-line {
  position: absolute; top: 0; bottom: 0; left: var(--cgt-at); width: 1px; margin-left: -0.75px;
  border-left: 1px solid var(--cgt-accent); pointer-events: none;
}
.cgt-flag {
  position: absolute; top: 0; left: 50%; translate: -50% 0;
  padding: 0 5px; border-radius: 5px; font-size: 11px; font-weight: 500; line-height: 18px;
  color: #fff; background: var(--cgt-accent); font-variant-numeric: tabular-nums; white-space: nowrap;
}
.cgt-chart:has(.cgt-range:focus-visible) .cgt-flag { outline: 2px solid var(--cgt-accent); outline-offset: 2px; }
.cgt-range {
  position: absolute; inset: 0; width: 100%; height: 100%; margin: 0;
  opacity: 0; cursor: ew-resize; -webkit-appearance: none; appearance: none; background: transparent;
}
.cgt-range::-webkit-slider-thumb { -webkit-appearance: none; width: 1px; height: 112px; }
.cgt-range::-moz-range-thumb { width: 1px; height: 112px; border: 0; }
.cgt-axis { display: flex; justify-content: space-between; font-size: 11px; line-height: 16px; color: var(--cgt-muted); font-variant-numeric: tabular-nums; }
.cgt-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin: 0; }
.cgt-stats > div {
  display: grid; gap: 2px; padding: 8px 12px; min-width: 0;
  border-radius: 8px; background: var(--cgt-card); box-shadow: var(--cgt-tile-shadow);
}
.cgt-stats dt { font-size: 12px; line-height: 16px; color: var(--cgt-muted); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.cgt-stats dd { margin: 0; font-size: 15px; font-weight: 500; line-height: 22px; color: var(--cgt-title); white-space: nowrap; }
.cgt-of { font-size: 12px; font-weight: 400; color: var(--cgt-muted); }
.cgt-roll { display: inline-flex; font-variant-numeric: tabular-nums; }
.cgt-roll-col { display: inline-block; height: 1lh; overflow: hidden; }
.cgt-roll-col > span { display: flex; flex-direction: column; transition: transform 0.52s cubic-bezier(0.32, 0.72, 0.24, 1); }

/* Ways out */
.cgt-outs { display: grid; gap: 28px; min-width: 0; }

@container (max-width: 759px) {
  .cgt-stage { grid-template-columns: minmax(0, 1fr); row-gap: 16px; }
  .cgt-outs { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
}
@container (max-width: 419px) {
  .cgt-outs { grid-template-columns: minmax(0, 1fr); }
}

@keyframes cgt-pixel { 0%, 100% { opacity: 1; } 50% { opacity: 0.2; } }
@keyframes cgt-blur-in { from { opacity: 0; filter: blur(6px); transform: translateY(6px); } }
@keyframes cgt-blur-out { to { opacity: 0; filter: blur(6px); transform: translateY(-6px); } }
@keyframes cgt-slide { from { opacity: 0; transform: translateX(var(--cgt-from)); } 60% { opacity: 1; } }
@keyframes cgt-bump { 40% { transform: scale(1.18); } }

@media (prefers-reduced-motion: reduce) {
  .cgt-swap-enter-active, .cgt-swap-leave-active, .cgt-colm i[data-slide], .cgt-count, .cgt-mark[data-busy] i[data-on] { animation: none; }
  .cgt-swap-leave-active { display: none; }
  .cgt-roll-col > span, .cgt-colm i, .cgt-wire, .cgt-port { transition: none; }
}
</style>
