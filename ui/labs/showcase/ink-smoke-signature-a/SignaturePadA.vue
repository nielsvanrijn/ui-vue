<script lang="ts">
export interface Signature {
  kind: 'drawn' | 'typed'
  /** Drawn signatures: standalone SVG markup in `currentColor` */
  svg?: string
  /** Typed signatures */
  text?: string
  signedAt: Date
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, useTemplateRef } from 'vue'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'
import { bounds, extend, PAD, segments, toSvg, type SignatureStroke } from './strokes'

const props = withDefaults(defineProps<{
  title?: string
  description?: string
  /** Who signs; shown once signed */
  signer?: string
  /** Any CSS colour for the ink; defaults to fountain pen blue */
  color?: string
  /** Offer typing the name next to drawing; also the way in for keyboards */
  typing?: boolean
  /** Ink that comes off the pen while writing, 0–1 */
  trail?: number
  /** Locale of the time of signing */
  locale?: string
  hint?: string
  drawLabel?: string
  typeLabel?: string
  clearLabel?: string
  signLabel?: string
  redoLabel?: string
  signedLabel?: string
}>(), {
  title: 'Your signature',
  description: undefined,
  signer: undefined,
  color: undefined,
  typing: true,
  trail: 0.8,
  locale: 'en',
  hint: 'Sign here',
  drawLabel: 'Draw',
  typeLabel: 'Type',
  clearLabel: 'Clear',
  signLabel: 'Sign document',
  redoLabel: 'Redo',
  signedLabel: 'Signed',
})

const emit = defineEmits<{
  sign: [signature: Signature]
  /** The signature was wiped, before or after signing */
  clear: []
}>()

defineSlots<{
  /** Small print above the buttons */
  default?: () => unknown
}>()

interface Ghost { id: number, strokes: SignatureStroke[], text: string }

const id = useId()
const mode = ref<'draw' | 'type'>('draw')
const strokes = ref<SignatureStroke[]>([])
const text = ref('')
const signedAt = ref<Date>()
const drawing = ref(false)
const calm = ref(false)
const ghosts = ref<Ghost[]>([])
/** The point of the pen in px on the pad; the ink comes off this spot */
const nib = reactive({ x: 0, y: 0 })

const ink = useTemplateRef<InstanceType<typeof InkSmoke>>('ink')
const pad = useTemplateRef<HTMLElement>('pad')
const field = useTemplateRef<HTMLInputElement>('field')
const measure = useTemplateRef<HTMLElement>('measure')
const main = useTemplateRef<{ $el: HTMLElement }>('main')

const filled = computed(() => mode.value === 'draw' ? strokes.value.length > 0 : text.value.trim() !== '')
const time = computed(() => signedAt.value && new Intl.DateTimeFormat(props.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(signedAt.value))
const receipt = computed(() => time.value ? `${props.signedLabel}${props.signer ? ` by ${props.signer}` : ''}` : '')

let moved = 0
function add(e: PointerEvent) {
  const rect = pad.value!.getBoundingClientRect()
  const k = PAD.w / rect.width
  const x = Math.min(PAD.w, Math.max(0, (e.clientX - rect.left) * k))
  const y = Math.min(PAD.h, Math.max(0, (e.clientY - rect.top) * k))
  extend(strokes.value.at(-1)!, x, y, e.timeStamp - moved, e.pointerType === 'pen' ? e.pressure : undefined)
  moved = e.timeStamp
  nib.x = x / k
  nib.y = y / k
}

function down(e: PointerEvent) {
  if (mode.value !== 'draw' || signedAt.value || e.button !== 0 || !e.isPrimary) return
  calm.value = matchMedia('(prefers-reduced-motion: reduce)').matches
  pad.value?.setPointerCapture(e.pointerId)
  strokes.value.push([])
  drawing.value = true
  moved = e.timeStamp
  add(e)
}

function move(e: PointerEvent) {
  if (!drawing.value || !e.isPrimary) return
  const steps = e.getCoalescedEvents?.() ?? []
  for (const step of steps.length ? steps : [e]) add(step)
}

function up() {
  drawing.value = false
}

const timers = new Set<ReturnType<typeof setTimeout>>()
onBeforeUnmount(() => timers.forEach(clearTimeout))

let ghostId = 0
/** Hands the signature to a copy that goes up in smoke, so the pad is free right away */
async function wipe() {
  if (!filled.value) return
  const ghost: Ghost = { id: ++ghostId, strokes: mode.value === 'draw' ? strokes.value : [], text: mode.value === 'type' ? text.value : '' }
  ghosts.value.push(ghost)
  strokes.value = []
  text.value = ''
  signedAt.value = undefined
  emit('clear')
  await nextTick()
  const target = pad.value?.querySelector<HTMLElement>(`[data-ghost="${ghost.id}"]`)
  if (target) ink.value?.trigger(undefined, { preset: 'vanish', target, intensity: 1.2 })
  const timer = setTimeout(() => {
    timers.delete(timer)
    ghosts.value = ghosts.value.filter(g => g.id !== ghost.id)
  }, 1500)
  timers.add(timer)
}

async function clear() {
  await wipe()
  if (mode.value === 'type') field.value?.focus()
}

async function choose(next: 'draw' | 'type') {
  if (next === mode.value) return
  await wipe()
  mode.value = next
  if (next === 'type') {
    await nextTick()
    field.value?.focus({ preventScroll: true })
  }
}

async function sign() {
  if (!filled.value || signedAt.value) return
  const drawn = mode.value === 'draw'
  if (!drawn && pad.value && measure.value) {
    const box = pad.value.getBoundingClientRect()
    const word = measure.value.getBoundingClientRect()
    nib.x = Math.min(box.width - 24, word.right - box.left)
    nib.y = word.top + word.height * 0.55 - box.top
  }
  signedAt.value = new Date()
  emit('sign', drawn
    ? { kind: 'drawn', svg: toSvg(strokes.value), signedAt: signedAt.value }
    : { kind: 'typed', text: text.value.trim(), signedAt: signedAt.value })
  await nextTick()
  main.value?.$el.focus({ preventScroll: true })
  // The pen is lifted and leaves a drop behind
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  ink.value?.trigger(undefined, { preset: 'drop', intensity: 2, target: still ? pad.value ?? undefined : undefined })
}

function ghostStyle(g: Ghost) {
  if (!g.strokes.length) return undefined
  const b = bounds(g.strokes)
  return { left: `${b.x / PAD.w * 100}%`, top: `${b.y / PAD.h * 100}%`, width: `${b.w / PAD.w * 100}%`, height: `${b.h / PAD.h * 100}%` }
}

function ghostBox(g: Ghost) {
  const b = bounds(g.strokes)
  return `${b.x} ${b.y} ${b.w} ${b.h}`
}

defineExpose({ clear, sign })
</script>

<template>
  <section class="isa w-full max-w-118 rounded-2xl border border-default p-4 min-[480px]:p-5" :style="color ? { '--isa-ink': color } : undefined" :aria-labelledby="`${id}-title`">
    <header class="flex items-start justify-between gap-4">
      <div class="min-w-0">
        <h3 :id="`${id}-title`" class="text-base/6 font-semibold text-highlighted">
          {{ title }}
        </h3>
        <p v-if="description" class="text-sm/5 text-muted">
          {{ description }}
        </p>
      </div>
      <div v-if="typing" class="flex shrink-0 rounded-lg bg-elevated p-0.5 transition-opacity" :class="signedAt && 'opacity-0'" role="group" :aria-label="title" :inert="!!signedAt || undefined">
        <button
          v-for="m in (['draw', 'type'] as const)"
          :key="m"
          type="button"
          class="h-7 cursor-pointer rounded-md px-2.5 text-xs font-medium outline-offset-1 outline-primary transition-colors focus-visible:outline-2"
          :class="mode === m ? 'isa-on text-highlighted' : 'text-muted hover:text-default'"
          :aria-pressed="mode === m"
          @click="choose(m)"
        >
          {{ m === 'draw' ? drawLabel : typeLabel }}
        </button>
      </div>
    </header>

    <InkSmoke ref="ink" target=".isa-nib" preset="drop" color="var(--isa-ink)" :drift="drawing && !calm ? trail : 0" :spread="96" class="mt-4 w-full align-top">
      <div
        ref="pad"
        class="isa-pad relative w-full rounded-xl select-none"
        :class="mode === 'draw' && !signedAt && 'cursor-crosshair touch-none'"
        :style="{ aspectRatio: `${PAD.w} / ${PAD.h}` }"
        @pointerdown="down"
        @pointermove="move"
        @pointerup="up"
        @pointercancel="up"
        @lostpointercapture="up"
      >
        <span class="isa-line pointer-events-none absolute inset-x-[6%] bottom-[24%]" aria-hidden="true" />
        <span class="pointer-events-none absolute bottom-[8%] left-[6%] text-xs text-dimmed transition-opacity duration-300" :class="filled && 'opacity-0'" aria-hidden="true">{{ hint }}</span>

        <!-- Above the ink, so the signature stays readable in the bloom -->
        <svg
          v-if="mode === 'draw'"
          class="isa-ink pointer-events-none absolute inset-0 z-20 size-full"
          :viewBox="`0 0 ${PAD.w} ${PAD.h}`"
          role="img"
          :aria-label="filled ? title : `${title}, empty`"
        >
          <g v-for="(stroke, i) in strokes" :key="i" v-memo="[stroke.length, stroke]">
            <path v-for="(s, j) in segments(stroke)" :key="j" :d="s.d" :stroke-width="s.w" />
          </g>
        </svg>
        <template v-else>
          <input
            ref="field"
            v-model="text"
            class="isa-script absolute inset-x-[6%] bottom-[24%] z-20 bg-transparent outline-none"
            :readonly="!!signedAt"
            :aria-label="title"
            maxlength="40"
            autocomplete="name"
            autocapitalize="words"
            spellcheck="false"
            @keydown.enter.prevent="sign"
          >
          <span ref="measure" class="isa-script invisible absolute bottom-[24%] left-[6%] whitespace-pre" aria-hidden="true">{{ text }}</span>
        </template>

        <div v-for="g in ghosts" :key="g.id" :data-ghost="g.id" class="pointer-events-none absolute rounded-full" :class="g.text && 'isa-script bottom-[24%] left-[6%] whitespace-pre'" :style="ghostStyle(g)" aria-hidden="true">
          <template v-if="g.text">
            {{ g.text }}
          </template>
          <svg v-else class="isa-ink size-full" :viewBox="ghostBox(g)">
            <template v-for="(stroke, i) in g.strokes" :key="i">
              <path v-for="(s, j) in segments(stroke)" :key="j" :d="s.d" :stroke-width="s.w" />
            </template>
          </svg>
        </div>

        <span class="isa-nib pointer-events-none absolute top-0 left-0 size-1 rounded-full" :style="{ transform: `translate(${nib.x - 2}px, ${nib.y - 2}px)` }" aria-hidden="true" />
      </div>
    </InkSmoke>

    <div v-if="$slots.default" class="relative z-20 mt-4 text-xs/5 text-pretty text-muted">
      <slot />
    </div>

    <footer class="relative z-20 mt-4 flex min-h-9 items-center justify-between gap-3">
      <div v-if="signedAt" class="isa-in flex min-w-0 items-center gap-2.5">
        <span class="grid size-7 shrink-0 place-items-center rounded-full bg-success/10 text-success"><UIcon name="i-lucide-check" class="size-4" /></span>
        <span class="min-w-0 text-xs/4">
          <span class="block truncate font-medium text-highlighted">{{ receipt }}</span>
          <span class="block text-muted tabular-nums">{{ time }}</span>
        </span>
      </div>
      <UButton v-else :label="clearLabel" icon="i-lucide-eraser" color="neutral" variant="ghost" class="-ml-2.5" :disabled="!filled" @click="clear" />
      <UButton
        ref="main"
        :label="signedAt ? redoLabel : signLabel"
        :icon="signedAt ? 'i-lucide-rotate-ccw' : 'i-lucide-pen-line'"
        color="neutral"
        :variant="signedAt ? 'ghost' : 'solid'"
        :class="signedAt && '-mr-2.5'"
        :disabled="!filled"
        @click="signedAt ? clear() : sign()"
      />
    </footer>
    <p class="sr-only" role="status">
      {{ receipt && `${receipt}, ${time}` }}
    </p>
  </section>
</template>

<style>
.isa {
  --isa-ink: #1d3fa6;
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.04), 0 16px 40px -20px rgb(0 0 0 / 0.16);
}

.dark .isa {
  --isa-ink: #a9c1ff;
}

.isa-on {
  background: var(--ui-bg);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.12);
}

.dark .isa-on {
  background: var(--ui-bg-accented);
}

.isa-pad {
  container-type: inline-size;
  background: var(--ui-bg-muted);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.dark .isa-pad {
  background: color-mix(in oklab, var(--ui-bg-elevated), transparent 55%);
}

.isa-line {
  border-bottom: 1px solid var(--ui-border-accented);
}

.isa-ink {
  overflow: visible;
  fill: none;
  stroke: var(--isa-ink);
  stroke-linecap: round;
}

.isa-script {
  color: var(--isa-ink);
  font-family: 'Mrs Saint Delafield', 'Snell Roundhand', 'Segoe Script', cursive;
  font-size: 17cqw;
  line-height: 1;
  translate: 0 0.3em;
}

.isa-in {
  animation: isa-in 0.5s 0.3s ease-out both;
}

@keyframes isa-in {
  from { opacity: 0; translate: 0 4px; }
}

@media (prefers-reduced-motion: reduce) {
  .isa-in {
    animation: none;
  }
}
</style>
