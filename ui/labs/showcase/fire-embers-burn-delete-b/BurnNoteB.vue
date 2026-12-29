<script lang="ts">
export type BurnNoteState = 'sealed' | 'open' | 'burning' | 'burned'
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { levelOf } from '../../../device'
import { useTicker } from '../../../motion'
import FireEmbers from '../../effects/fire-embers/FireEmbers.vue'
import { FIRE_SUPPORT } from '../../effects/fire-embers/support'
import { burnEdge, type BurnEdge } from './burn'

const props = withDefaults(defineProps<{
  /** The text to read once; it only reaches the DOM after revealing and leaves it with the fire */
  secret: string
  title?: string
  description?: string
  /** Seconds between revealing and the fire; 0 waits for the button */
  duration?: number
  /** Strength of the fire, 0–2 */
  intensity?: number
  /** Any CSS colour to tint the fire with; defaults to a fire palette */
  color?: string
  revealLabel?: string
  burnLabel?: string
  /** In front of the time left */
  timerLabel?: string
  goneTitle?: string
  goneText?: string
}>(), {
  title: 'One-time secret',
  description: 'Opens once, then burns.',
  duration: 12,
  intensity: 0.6,
  color: undefined,
  revealLabel: 'Reveal and light the fuse',
  burnLabel: 'Burn now',
  timerLabel: 'Burns in',
  goneTitle: 'Burned after reading',
  goneText: 'Nobody can open this again.',
})

const state = defineModel<BurnNoteState>('state', { default: 'sealed' })

const emit = defineEmits<{
  reveal: []
  copy: []
  /** The note is gone; the moment to erase the secret for good */
  burned: []
}>()

defineSlots<{
  /** The revealed content */
  default?: (props: { secret: string }) => unknown
  /** Shown where the note was */
  gone?: () => unknown
}>()

const BURN_TIME = 2.6
/** Stretches of the front that burn, and the least time in ms between two pictures of it */
const FULL = { segments: 26, every: 0 }
const LIGHT = { segments: 16, every: 28 }
const look = shallowRef(FULL)

const root = useTemplateRef<HTMLElement>('root')
const note = useTemplateRef<HTMLElement>('note')
const gone = useTemplateRef<HTMLElement>('gone')
const front = useTemplateRef<HTMLElement[]>('front')
const fire = useTemplateRef<InstanceType<typeof FireEmbers>>('fire')
const fuse = useTemplateRef<InstanceType<typeof FireEmbers>>('fuse')

/** What is left of the fuse, 1–0 */
const left = ref(1)
const edge = shallowRef<BurnEdge>()
const copied = ref(false)
const seconds = computed(() => Math.ceil(left.value * props.duration))
const timed = computed(() => props.duration > 0)
// The edge of the note starts to glow over the last stretch of the fuse
const warmth = computed(() => state.value === 'open' && timed.value ? Math.max(0, 1 - left.value / 0.3) * 0.24 : 0)
const clock = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`)

let raf = 0
let timer: ReturnType<typeof setTimeout> | undefined
function halt() {
  cancelAnimationFrame(raf)
  clearTimeout(timer)
}
onBeforeUnmount(halt)

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Calls `step` with 0–1 every frame for `length` seconds */
function run(length: number, step: (t: number) => void, done: () => void) {
  cancelAnimationFrame(raf)
  const start = performance.now()
  let last = 0
  const tick = (now: number) => {
    const t = Math.min(1, Math.max(0, now - start) / (length * 1000))
    if (t === 1 || now - last >= look.value.every) {
      last = now
      step(t)
    }
    if (t < 1) raf = requestAnimationFrame(tick)
    else done()
  }
  raf = requestAnimationFrame(tick)
}

let start = 0
function light() {
  left.value = 1
  if (!timed.value) return
  start = performance.now()
  timer = setTimeout(() => {
    left.value = 0
    burn()
  }, props.duration * 1000)
}

// Only the picture of the fuse waits while it is out of view, the time does not
const onScreen = useTicker(root, (_, now) => {
  left.value = Math.min(1, Math.max(0, 1 - (now - start) / (props.duration * 1000)))
}, { fps: 60, active: () => state.value === 'open' && timed.value })

async function reveal() {
  if (state.value !== 'sealed') return
  state.value = 'open'
  emit('reveal')
  await nextTick()
  note.value?.querySelector<HTMLElement>('[data-copy]')?.focus({ preventScroll: true })
  fuse.value?.trigger(undefined, { preset: 'flare', intensity: 0.4 })
}

async function copy() {
  try {
    await navigator.clipboard.writeText(props.secret)
    copied.value = true
    emit('copy')
  }
  catch {
    copied.value = false
  }
}

// The burning note is inert, so whether it held focus has to be known before the fire
let held = false
function burn() {
  if (state.value !== 'open') return
  held = !!root.value?.contains(document.activeElement)
  state.value = 'burning'
}

function placeFront(e: BurnEdge, w: number, h: number) {
  front.value?.forEach((el, i) => {
    const { segments } = look.value
    const x = ((i + 0.5) / segments) * w
    el.style.transform = `translate(${(x - w / segments / 2).toFixed(1)}px, ${Math.max(0, Math.min(h - 2, e.at(x))).toFixed(1)}px)`
  })
}

function consume() {
  const el = note.value
  if (!el) return
  if (!onScreen.value) return finish()
  const { offsetWidth: w, offsetHeight: h } = el
  if (still()) {
    fire.value?.trigger(undefined, { target: el, preset: 'ignite' })
    timer = setTimeout(finish, 600)
    return
  }
  look.value = levelOf(FIRE_SUPPORT) === 'full' ? FULL : LIGHT
  const seed = Math.random() * 100
  /** When each stretch is due for its next burst */
  const lit = new Map<number, number>()
  run(BURN_TIME, (t) => {
    const e = burnEdge(w, h, t, seed)
    edge.value = e
    placeFront(e, w, h)
    // Each stretch burns while the edge crosses the note, relit before its burst dies down
    front.value?.forEach((target, i) => {
      const y = e.at(((i + 0.5) / look.value.segments) * w)
      const now = t * BURN_TIME
      if (y < -4 || y > h - 16 || now < (lit.get(i) ?? 0)) return
      lit.set(i, now + 0.45 + Math.random() * 0.3)
      fire.value?.trigger(undefined, { target, preset: 'blaze', intensity: props.intensity * (0.35 + 0.65 * ((i * 7) % 5) / 4) })
    })
  }, finish)
}

function finish() {
  state.value = 'burned'
  edge.value = undefined
  emit('burned')
  if (held) nextTick(() => gone.value?.focus({ preventScroll: true }))
  held = false
}

// Out of view there is no fire to wait for
watch(onScreen, (on) => {
  if (on || state.value !== 'burning') return
  halt()
  finish()
})

watch(state, (now) => {
  halt()
  if (now === 'open') light()
  else if (now === 'burning') consume()
  else edge.value = undefined
  if (now === 'sealed') copied.value = false
}, { flush: 'post' })
onMounted(() => {
  if (state.value === 'open') light()
  else if (state.value === 'burning') consume()
})

defineExpose({
  reveal,
  burn,
  /** Seals the note again, e.g. for a new secret */
  reset: () => (state.value = 'sealed'),
})
</script>

<template>
  <div ref="root" class="bnb w-full max-w-88" :style="{ '--bnb-hue': color ?? '#ff7a1a' }">
    <FireEmbers ref="fire" :smoulder="warmth" :color="color" :spread="68" target=".bnb-note" class="w-full">
      <div class="relative h-66 w-full">
        <div
          ref="gone"
          class="bnb-gone absolute inset-0 flex flex-col items-center justify-center rounded-2xl border border-dashed border-accented px-6 text-center outline-none"
          :class="state === 'burned' ? 'opacity-100' : 'opacity-0'"
          tabindex="-1"
          :inert="state !== 'burned' || undefined"
        >
          <slot name="gone">
            <span class="grid size-10 place-items-center rounded-full bg-elevated text-muted">
              <UIcon name="i-lucide-flame-kindling" class="size-5" />
            </span>
            <p class="mt-3 text-sm font-medium text-highlighted">
              {{ goneTitle }}
            </p>
            <p class="mt-0.5 text-sm text-muted">
              {{ goneText }}
            </p>
          </slot>
        </div>

        <article
          v-if="state !== 'burned'"
          ref="note"
          class="bnb-note absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-default p-5"
          :style="edge && { clipPath: `path('${edge.clip}')` }"
          :inert="state === 'burning' || undefined"
          :aria-label="title"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h3 class="text-sm/5 font-semibold text-highlighted">
                {{ title }}
              </h3>
              <p class="mt-0.5 text-sm/5 text-muted">
                {{ description }}
              </p>
            </div>
            <UIcon :name="state === 'sealed' ? 'i-lucide-lock' : 'i-lucide-lock-open'" class="mt-0.5 size-4.5 shrink-0 text-dimmed" />
          </div>

          <div class="bnb-secret relative mt-4 flex min-h-0 flex-1 items-center rounded-xl px-4">
            <span v-if="state === 'sealed'" class="bnb-dots w-full text-center" aria-hidden="true">••••••••••••••••</span>
            <div v-else class="bnb-text flex w-full items-center gap-2">
              <div class="min-w-0 flex-1">
                <slot :secret="secret">
                  <span class="block font-mono text-sm break-all text-highlighted">{{ secret }}</span>
                </slot>
              </div>
              <UButton data-copy :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'" :aria-label="copied ? 'Copied' : 'Copy secret'" size="sm" color="neutral" variant="ghost" @click="copy" />
            </div>
          </div>

          <div class="mt-4 flex h-10 items-center">
            <UButton v-if="state === 'sealed'" :label="revealLabel" icon="i-lucide-flame" color="neutral" size="lg" block @click="reveal" />
            <div v-else class="flex w-full items-center justify-between gap-4">
              <span v-if="timed" class="text-sm text-muted" aria-hidden="true">{{ timerLabel }} <span class="font-medium text-highlighted tabular-nums">{{ clock }}</span></span>
              <UButton :label="burnLabel" icon="i-lucide-flame" color="neutral" variant="soft" class="ml-auto" @click="burn" />
            </div>
          </div>

          <svg v-if="edge" class="bnb-char pointer-events-none absolute inset-0 size-full" fill="none" aria-hidden="true">
            <path v-for="n in 14" :key="n" :d="edge.line" stroke="#3b1a0a" :stroke-width="104 - n * 6" :opacity="0.02 + n * 0.009" />
            <path :d="edge.line" stroke="#0c0503" stroke-width="15" opacity="0.8" />
            <path :d="edge.line" class="bnb-ember" stroke-width="6" />
            <path :d="edge.line" stroke="#ffe3a3" stroke-width="2.5" />
          </svg>
        </article>

        <div v-if="timed && (state === 'open' || state === 'sealed')" class="bnb-fuse absolute inset-x-6 -top-1 flex h-2" :class="state === 'sealed' && 'opacity-0'" aria-hidden="true">
          <FireEmbers ref="fuse" :smoulder="state === 'open' ? 1 : 0" :color="color" :spread="28" target=".bnb-tip" class="w-full">
            <span class="relative block h-2 w-full">
              <span class="bnb-ash absolute inset-x-0 top-1/2" />
              <span class="bnb-cord absolute top-1/2 left-0" :style="{ width: `${left * 100}%` }" />
              <span class="bnb-tip absolute top-1/2" :style="{ left: `${left * 100}%` }" />
            </span>
          </FireEmbers>
        </div>

        <span v-for="n in look.segments" :key="n" ref="front" class="pointer-events-none absolute top-0 left-0 h-0.5" :style="{ width: `${130 / look.segments}%` }" aria-hidden="true" />
      </div>
    </FireEmbers>
    <p class="sr-only" role="status">
      {{ state === 'open' && timed ? `Secret revealed. It burns in ${duration} seconds.` : state === 'burned' ? `${goneTitle}. ${goneText}` : '' }}
    </p>
  </div>
</template>

<style>
.bnb-note {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 12px 32px -16px rgb(0 0 0 / 0.18);
}

.bnb-gone {
  transition: opacity 0.6s 0.35s;
}

.bnb-gone.opacity-0 {
  transition: none;
}

.bnb-fuse {
  transition: opacity 0.3s;
}

.bnb-secret {
  background: var(--ui-bg-elevated);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.bnb-dots {
  color: var(--ui-text-dimmed);
  letter-spacing: 0.18em;
}

.bnb-text {
  animation: bnb-in 0.45s ease-out;
}

.bnb-cord,
.bnb-ash {
  height: 4px;
  translate: 0 -50%;
  border-radius: 2px;
}

.bnb-cord {
  background: repeating-linear-gradient(115deg, #b98a57 0 3px, #8d6238 3px 5px);
}

.bnb-ash {
  height: 2px;
  background: repeating-linear-gradient(to right, var(--ui-border-accented) 0 3px, transparent 3px 6px);
}

.bnb-tip {
  width: 8px;
  height: 8px;
  margin-left: -4px;
  translate: 0 -50%;
  border-radius: 50%;
  background: var(--bnb-hue);
}

.bnb-char {
  stroke-linejoin: round;
}

.bnb-ember {
  stroke: var(--bnb-hue);
}

@keyframes bnb-in {
  from { opacity: 0; filter: blur(8px); }
}

@media (prefers-reduced-motion: reduce) {
  .bnb-gone,
  .bnb-fuse {
    transition: none;
  }

  .bnb-text {
    animation: none;
  }
}
</style>
