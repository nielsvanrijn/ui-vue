<script lang="ts">
export interface TicketDetail {
  label: string
  value: string
}

type TicketStatus = 'live' | 'holding' | 'busy' | 'error'

/** How long the ticket has to be held, about as long as the film takes to run out */
const HOLD = 1000
/** A finger that starts to scroll moves on within this time */
const TOUCH = 110
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import LiquidPool from '../../effects/liquid-pool/LiquidPool.vue'
import type { LiquidName } from '../../effects/liquid-pool/liquids'

const props = withDefaults(defineProps<{
  title: string
  /** Above the title, e.g. who plays */
  subtitle?: string
  /** Where it is, under the film */
  place?: string
  /** Facts for the visitor and the door: date, seat, name */
  details?: TicketDetail[]
  /** Registers the entry: resolving uses the ticket, rejecting leaves it valid and shows the error */
  admit?: () => Promise<unknown>
  liquid?: LiquidName
  hint?: string
  holdText?: string
  busyText?: string
  usedText?: string
  errorText?: string
  locale?: string
  disabled?: boolean
}>(), {
  subtitle: undefined,
  place: undefined,
  details: () => [],
  admit: undefined,
  liquid: 'petrol',
  hint: 'Hold to let in',
  holdText: 'Keep holding',
  busyText: 'Checking',
  usedText: 'Let in at',
  errorText: 'No answer. Hold again.',
  locale: 'en-GB',
  disabled: false,
})

/** When the ticket was used; empty while it is valid */
const used = defineModel<Date | undefined>('used', { default: undefined })

const emit = defineEmits<{
  admitted: [at: Date]
  error: [reason: unknown]
}>()

const id = useId()
const pool = useTemplateRef<InstanceType<typeof LiquidPool>>('pool')
const status = ref<TicketStatus>('live')
const film = ref(!used.value)
const said = ref('')
/** The running time, which proves the ticket is live where the film has to stand still */
const clock = ref<string>()

const time = computed(() => new Intl.DateTimeFormat(props.locale, { hour: '2-digit', minute: '2-digit' }))
const line = computed(() => {
  if (used.value) return `${props.usedText} ${time.value.format(used.value)}`
  if (status.value === 'holding') return props.holdText
  if (status.value === 'busy') return props.busyText
  return status.value === 'error' ? props.errorText : props.hint
})

let gone = false
let reduced = false
let held: ReturnType<typeof setTimeout> | undefined
let started: ReturnType<typeof setTimeout> | undefined
let ticking: ReturnType<typeof setInterval> | undefined
let at: { x: number, y: number } | undefined

onMounted(() => {
  reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!reduced) return
  const format = new Intl.DateTimeFormat(props.locale, { timeStyle: 'medium' })
  const tick = () => {
    clock.value = format.format(new Date())
  }
  tick()
  ticking = setInterval(tick, 1000)
})
onBeforeUnmount(() => {
  gone = true
  clearTimeout(held)
  clearTimeout(started)
  clearInterval(ticking)
})

watch(used, (now) => {
  status.value = 'live'
  if (!now) at = undefined
  flow(!now)
})

function flow(on: boolean) {
  if (film.value !== on) pool.value?.trigger(at, { filled: on })
}

function hold(from?: { x: number, y: number }, wait = 0) {
  if (used.value || props.disabled || status.value === 'busy' || held) return
  at = from
  said.value = ''
  started = setTimeout(() => {
    status.value = 'holding'
    if (!reduced) flow(false)
  }, wait)
  held = setTimeout(use, HOLD + wait)
}

function release() {
  if (!held) return
  clearTimeout(held)
  clearTimeout(started)
  held = undefined
  if (status.value !== 'holding') return
  status.value = 'live'
  flow(true)
}

async function use() {
  held = undefined
  if (used.value || props.disabled || status.value === 'busy') return
  status.value = 'busy'
  flow(false)
  try {
    await props.admit?.()
  }
  catch (reason) {
    if (gone) return
    status.value = 'error'
    said.value = props.errorText
    flow(true)
    emit('error', reason)
    return
  }
  if (gone) return
  const now = new Date()
  status.value = 'live'
  used.value = now
  said.value = `${props.title}: ${props.usedText} ${time.value.format(now)}`
  emit('admitted', now)
}

function onPointerdown(e: PointerEvent) {
  if (e.button) return
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  hold({ x: e.clientX, y: e.clientY }, e.pointerType === 'touch' ? TOUCH : 0)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key !== ' ' && e.key !== 'Enter') return
  // Without this a key held down also counts as a click
  e.preventDefault()
  if (!e.repeat) hold()
}

/** Screen readers and switch controls send a click without a press, and cannot hold */
function onClick(e: MouseEvent) {
  if (e.detail || held) return
  at = undefined
  use()
}
</script>

<template>
  <article class="ltk w-full" :aria-labelledby="`${id}-title`">
    <LiquidPool ref="pool" v-model:filled="film" class="w-full" :liquid="liquid" :drift="disabled ? 0 : 3">
      <template #default="{ liquid: wet }">
        <div class="ltk-film relative flex h-82 w-full flex-col justify-between p-6">
          <div>
            <p v-if="subtitle" class="text-[15px]/6 font-medium text-toned">{{ subtitle }}</p>
            <h3 :id="wet ? undefined : `${id}-title`" class="mt-1 max-w-64 text-[40px]/11 font-semibold tracking-[-0.03em] text-balance" :class="used ? 'text-muted' : 'text-highlighted'">{{ title }}</h3>
          </div>
          <p class="flex items-center justify-between gap-4 text-[15px]/6 font-medium text-toned tabular-nums">
            <span :id="wet ? undefined : `${id}-line`" class="flex items-center gap-2">
              <UIcon v-if="used" name="i-lucide-check" class="size-4.5" />
              <UIcon v-else-if="status === 'error'" name="i-lucide-circle-alert" class="size-4.5" />
              {{ line }}
            </span>
            <span v-if="clock && !used" aria-hidden="true">{{ clock }}</span>
          </p>
          <button
            v-if="!wet"
            type="button"
            class="ltk-press absolute inset-0"
            :aria-label="hint"
            :aria-describedby="`${id}-line`"
            :aria-disabled="!!used || status === 'busy' || undefined"
            :aria-busy="status === 'busy'"
            :disabled="disabled"
            @pointerdown="onPointerdown"
            @pointerup="release"
            @pointercancel="release"
            @keydown="onKeydown"
            @keyup="release"
            @blur="release"
            @click="onClick"
            @contextmenu.prevent
          />
        </div>
      </template>
    </LiquidPool>

    <div class="ltk-stub p-6">
      <p v-if="place" class="text-[15px]/6 font-medium" :class="used ? 'text-muted' : 'text-highlighted'">{{ place }}</p>
      <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
        <div v-for="d in details" :key="d.label" class="min-w-0">
          <dt class="text-[13px]/5 text-muted">{{ d.label }}</dt>
          <dd class="truncate text-[15px]/6 font-medium tabular-nums" :class="used ? 'text-muted' : 'text-highlighted'">{{ d.value }}</dd>
        </div>
      </dl>
    </div>
    <p class="sr-only" role="status">{{ said }}</p>
  </article>
</template>

<style>
/* Variables for the dark page: a heavier selector would also paint the pool's copy of the text */
.ltk {
  --ltk-bed: var(--ui-bg-elevated);
  --ltk-shade: rgb(0 0 0 / 0.18);
}

.dark .ltk {
  --ltk-bed: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 45%);
  --ltk-shade: rgb(0 0 0 / 0.7);
}

.ltk-film {
  border-radius: 28px 28px 10px 10px;
  background: var(--ltk-bed);
  box-shadow: inset 0 0 0 1px var(--ui-border), inset 0 16px 26px -18px var(--ltk-shade);
}

/* The lower part is attached along a line of holes */
.ltk-stub {
  position: relative;
  border-radius: 10px 10px 28px 28px;
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: inset 0 0 0 1px var(--ui-border);
}

.ltk-stub::before {
  content: '';
  position: absolute;
  inset: -1px 16px auto;
  border-top: 2px dotted var(--ui-border-accented);
}

.ltk-press {
  border-radius: inherit;
  cursor: pointer;
  touch-action: pan-y;
  user-select: none;
  outline: none;
  -webkit-touch-callout: none;
  -webkit-tap-highlight-color: transparent;
}

.ltk-press:focus-visible {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 3px;
}

.ltk-press:disabled {
  cursor: not-allowed;
}

.ltk-press[aria-disabled] {
  cursor: default;
}

.ltk-stub p,
.ltk-stub dd {
  transition: color 0.6s;
}
</style>
