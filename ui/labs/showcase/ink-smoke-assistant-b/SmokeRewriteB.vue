<script lang="ts">
export interface RewriteTone {
  label: string
  /** Passed to `rewrite`; the label when left out */
  value?: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import { useOnScreen } from '../../../motion'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  /** Asks your model for a new version of the text */
  rewrite: (text: string, tone: string) => Promise<string>
  tones?: RewriteTone[]
  label?: string
  placeholder?: string
  /** Any CSS colour for the smoke */
  color?: string
  /** Amount of smoke, 0–2 */
  intensity?: number
  hint?: string
  busyLabel?: string
  undoLabel?: string
  errorLabel?: string
}>(), {
  tones: () => [{ label: 'Shorter' }, { label: 'Friendlier' }, { label: 'More formal' }],
  label: 'Message',
  placeholder: 'Write a message',
  color: 'var(--ui-text-dimmed)',
  intensity: 1,
  hint: 'Rewrite',
  busyLabel: 'Rewriting',
  undoLabel: 'Undo',
  errorLabel: 'That did not work, try again',
})

const text = defineModel<string>({ default: '' })
const emit = defineEmits<{ rewritten: [text: string, tone: string], undo: [text: string] }>()

const id = useId()
const smoke = useTemplateRef<InstanceType<typeof InkSmoke>>('smoke')
const spark = useTemplateRef<HTMLElement>('spark')
const card = useTemplateRef<HTMLElement>('card')
const page = useTemplateRef<HTMLElement>('page')
const old = useTemplateRef<HTMLElement>('old')
const fresh = useTemplateRef<HTMLElement>('fresh')

/** thinking: the text stays as it is; swapping: the old one goes up in smoke and the new one settles */
const phase = ref<'idle' | 'thinking' | 'swapping'>('idle')
const tone = ref<string>()
const failed = ref(false)
/** The old text per line, so each line goes up in smoke in its own shape */
const lines = ref<{ text: string, top: number }[]>([])
const history = ref<string[]>([])
const height = ref<number>()
const wait = ref(0)
/** Height of the smoke; it changes in steps and never while there is work, as a new size starts the smoke afresh */
const air = ref(320)
let sizes: ResizeObserver | undefined
onMounted(() => {
  sizes = new ResizeObserver(() => {
    if (phase.value === 'idle' && card.value) air.value = Math.max(320, Math.ceil(card.value.offsetHeight / 160) * 160)
  })
  if (card.value) sizes.observe(card.value)
})
/** Each word with the space after it, so the lines break as they do in the field */
const words = computed(() => text.value.match(/^\s+|\S+\s*/g) ?? [])

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

let turning: ReturnType<typeof setInterval> | undefined
let timer: ReturnType<typeof setTimeout> | undefined
let rising: ReturnType<typeof setTimeout>[] = []
let run = 0
onBeforeUnmount(() => {
  sizes?.disconnect()
  run++
  clearInterval(turning)
  clearTimeout(timer)
  rising.forEach(clearTimeout)
})

const onScreen = useOnScreen(spark)
const curl = () => spark.value && onScreen.value && smoke.value?.trigger(undefined, { preset: 'swirl', target: spark.value, intensity: 1.2 * props.intensity })

async function ask(t: RewriteTone) {
  if (phase.value !== 'idle' || !text.value.trim()) return
  const mine = ++run
  phase.value = 'thinking'
  tone.value = t.label
  failed.value = false
  if (!still()) {
    curl()
    turning = setInterval(curl, 800)
  }
  try {
    const next = await props.rewrite(text.value, t.value ?? t.label)
    if (mine !== run) return
    clearInterval(turning)
    history.value.push(text.value)
    await swap(next)
    emit('rewritten', next, t.value ?? t.label)
  }
  catch {
    if (mine !== run) return
    clearInterval(turning)
    failed.value = true
    phase.value = 'idle'
    tone.value = undefined
  }
}

async function undo() {
  const back = history.value.at(-1)
  if (back === undefined || phase.value !== 'idle') return
  history.value.pop()
  await swap(back)
  emit('undo', back)
}

/** The lines as the browser broke them */
function broken() {
  const out: { text: string, top: number }[] = []
  for (const el of fresh.value?.querySelectorAll<HTMLElement>('span') ?? []) {
    const row = out.at(-1)
    if (row && el.offsetTop < row.top + 4) row.text += el.textContent
    else out.push({ text: el.textContent ?? '', top: el.offsetTop })
  }
  return out
}

async function swap(next: string) {
  const from = spark.value?.getBoundingClientRect()
  if (!page.value || still()) {
    text.value = next
    phase.value = 'idle'
    tone.value = undefined
    return
  }
  height.value = page.value.offsetHeight
  lines.value = broken()
  phase.value = 'swapping'
  text.value = next
  await nextTick()
  const rows = [...old.value?.children ?? []] as HTMLElement[]
  rows.forEach((target, i) => rising.push(setTimeout(() => {
    const at = spark.value?.getBoundingClientRect()
    smoke.value?.trigger(at && { x: at.left + at.width / 2, y: at.top }, { preset: 'vanish', target, intensity: props.intensity })
  }, (rows.length - 1 - i) * 90)))
  // The new words settle in the order in which the old ones gave way
  let last = 0
  for (const el of fresh.value?.querySelectorAll<HTMLElement>('span') ?? []) {
    const r = el.getBoundingClientRect()
    const away = from ? Math.hypot(r.left + r.width / 2 - from.left, r.top - from.top) : 0
    const delay = 620 + away * 1.6
    last = Math.max(last, delay)
    el.style.animationDelay = `${delay}ms`
  }
  const to = fresh.value?.offsetHeight ?? 0
  // Room for more text comes first, but the old text is gone before the card gets smaller
  wait.value = to > (height.value ?? 0) ? 0.1 : 1.05
  height.value = to
  timer = setTimeout(() => {
    phase.value = 'idle'
    tone.value = undefined
    height.value = undefined
    for (const el of rows) smoke.value?.end(el)
    // They come back unseen, and then make way
    rising = [setTimeout(() => phase.value === 'idle' && (lines.value = []), 700)]
  }, last + 900)
}
</script>

<template>
  <div ref="card" class="isr relative w-full max-w-112 rounded-2xl p-5 min-[480px]:p-6" :data-phase="phase">
    <div class="flex h-6 items-center justify-between">
      <label :for="`${id}-text`" class="relative z-20 text-sm/5 font-medium text-toned">{{ label }}</label>
      <button v-if="history.length" type="button" class="isr-undo relative z-20 -mr-2 flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium" :disabled="phase !== 'idle'" @click="undo">
        <UIcon name="i-lucide-undo-2" class="size-3.5" />{{ undoLabel }}
      </button>
    </div>

    <div class="isr-page mt-2" :style="{ 'height': height ? `${height}px` : undefined, '--isr-wait': `${wait}s` }">
      <div ref="page" class="relative">
        <!-- Beneath the smoke -->
        <p ref="old" class="isr-text absolute inset-x-0 top-0" :class="phase !== 'swapping' && 'invisible'" aria-hidden="true">
          <span v-for="(l, i) in lines" :key="i" class="absolute left-0 rounded-full whitespace-pre" :style="{ top: `${l.top}px` }">{{ l.text.trimEnd() }}</span>
        </p>
        <!-- On top of it; also holds the height of the field -->
        <p ref="fresh" class="isr-text relative z-20 min-h-14" :class="phase !== 'swapping' && 'invisible'" aria-hidden="true">
          <span v-for="(w, i) in words" :key="`${run}-${history.length}-${i}`" class="isr-word">{{ w }}</span>{{ ' ' }}
        </p>
        <textarea
          :id="`${id}-text`"
          v-model="text"
          class="isr-text isr-field absolute inset-0 z-20 size-full"
          :class="phase === 'swapping' && 'opacity-0'"
          :placeholder="placeholder"
          :readonly="phase !== 'idle'"
          :aria-busy="phase !== 'idle'"
        />
      </div>
    </div>

    <p v-if="failed" class="relative z-20 mt-2 text-[13px]/5 text-error">
      {{ errorLabel }}
    </p>
    <div role="group" :aria-label="hint" class="relative z-20 mt-6 flex min-h-10 min-w-0 flex-wrap items-center gap-1.5 pl-12 min-[480px]:pl-13">
      <button
        v-for="t in tones"
        :key="t.label"
        type="button"
        class="isr-tone h-9 cursor-pointer rounded-full px-3 text-[13px] font-medium min-[480px]:px-3.5"
        :data-on="tone === t.label || undefined"
        :aria-disabled="phase !== 'idle' || !text.trim()"
        @click="ask(t)"
      >
        {{ t.label }}
      </button>
    </div>
    <span class="sr-only" role="status">{{ phase === 'thinking' ? busyLabel : failed ? errorLabel : '' }}</span>

    <!-- The smoke hangs over the card from its lower edge, whatever happens to the height of the text -->
    <InkSmoke ref="smoke" :color="color" :intensity="intensity" :drift="phase === 'thinking' ? 0.5 : 0.3" :spread="48" target=".isr-spark" class="isr-smoke pointer-events-none absolute! inset-x-0 bottom-0 flex!" :style="{ height: `${air}px` }">
      <span class="block size-full">
        <span ref="spark" class="isr-spark absolute bottom-5 left-5 grid size-10 place-items-center rounded-full min-[480px]:bottom-6 min-[480px]:left-6" aria-hidden="true">
          <UIcon name="i-lucide-sparkles" class="size-4.5" />
        </span>
      </span>
    </InkSmoke>
  </div>
</template>

<style>
.isr {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04), 0 20px 44px -24px rgb(0 0 0 / 0.22);
}

.isr-page {
  transition: height 0.6s var(--isr-wait) cubic-bezier(0.4, 0, 0.2, 1);
}

.isr-text {
  margin: 0;
  font-size: 17px;
  line-height: 28px;
  color: var(--ui-text-highlighted);
  white-space: pre-wrap;
  overflow-wrap: break-word;
}

.isr-field {
  overflow: hidden;
  resize: none;
  background: none;
  outline: none;
}

.isr-field::placeholder {
  color: var(--ui-text-dimmed);
}

[data-phase='swapping'] .isr-word {
  animation: isr-settle 0.8s both cubic-bezier(0.2, 0.6, 0.2, 1);
}

@keyframes isr-settle {
  from { opacity: 0; filter: blur(8px); }
  to { opacity: 1; filter: blur(0); }
}

.isr-smoke > canvas {
  opacity: 0.9;
}

.isr-spark {
  color: var(--ui-bg);
  background: var(--ui-text-highlighted);
}

.isr-tone {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
  transition: background-color 0.2s, color 0.2s, scale 0.2s;
}

.isr-tone:hover,
.isr-undo:hover:enabled {
  background: var(--ui-bg-accented);
}

.isr-tone:active {
  scale: 0.96;
}

.isr-tone[aria-disabled='true'] {
  cursor: default;
}

.isr-tone[data-on] {
  color: var(--ui-bg);
  background: var(--ui-text-highlighted);
}

.isr-undo {
  color: var(--ui-text-muted);
}

.isr-tone:focus-visible,
.isr-undo:focus-visible {
  outline: 2px solid var(--ui-primary);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .isr-page,
  .isr-tone {
    transition: none;
  }
}
</style>
