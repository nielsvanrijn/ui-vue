<script lang="ts">
export interface VanishMessage {
  id: string | number
  text: string
  mine?: boolean
  /** Seconds on screen before it goes up in smoke; 0 or nothing keeps it */
  ttl?: number
}
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  message: VanishMessage
  color?: string
  intensity?: number
  nowLabel?: string
}>(), {
  color: undefined,
  intensity: 1,
  nowLabel: 'Vanish now',
})

const emit = defineEmits<{
  /** The message is no longer on screen; `held` when it had the focus */
  gone: [held: boolean]
  /** Its last smoke has cleared, so the row can go */
  clear: []
}>()

/** Seconds before the end at which the bubble starts to smoke */
const WARN = 2.2
const DISSOLVE = 1300
const SMOKE = 3200

const row = useTemplateRef<HTMLElement>('row')
const bubble = useTemplateRef<HTMLElement>('bubble')
const ink = useTemplateRef<InstanceType<typeof InkSmoke>>('ink')
const phase = ref<'idle' | 'counting' | 'smoking' | 'vanishing' | 'gone'>('idle')
const height = ref<number>()
const size = ref<{ width: string, height: string }>()

const timers: ReturnType<typeof setTimeout>[] = []
const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
let observer: IntersectionObserver | undefined

function count() {
  const { ttl } = props.message
  if (!ttl || phase.value !== 'idle') return
  phase.value = 'counting'
  after(Math.max(0, ttl - WARN) * 1000, () => (phase.value = 'smoking'))
  after(ttl * 1000, vanish)
}

function vanish(e?: MouseEvent) {
  if (phase.value === 'vanishing' || phase.value === 'gone') return
  timers.forEach(clearTimeout)
  phase.value = 'vanishing'
  ink.value?.trigger(e?.detail ? { x: e.clientX, y: e.clientY } : undefined, { preset: 'vanish' })
  after(DISSOLVE, leave)
}

/** The text leaves the page and the row closes, while the smoke keeps its place */
async function leave() {
  const el = bubble.value
  if (!el || !row.value) return
  size.value = { width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px` }
  height.value = row.value.offsetHeight
  phase.value = 'gone'
  emit('gone', row.value.contains(document.activeElement))
  await nextTick()
  void row.value?.offsetHeight
  height.value = 0
  after(SMOKE, () => emit('clear'))
}

// Unread messages wait: the time starts once the bubble is on screen
onMounted(() => {
  observer = new IntersectionObserver(([entry]) => {
    if (!entry?.isIntersecting) return
    observer?.disconnect()
    count()
  }, { threshold: 0.8 })
  if (bubble.value) observer.observe(bubble.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  timers.forEach(clearTimeout)
})

defineExpose({ vanish })
</script>

<template>
  <li ref="row" class="ipb-row relative" :style="height === undefined ? undefined : { height: `${height}px` }" :inert="phase === 'gone' || undefined">
    <div class="ipb-enter flex items-center gap-2 pb-2" :class="[message.mine && 'flex-row-reverse', phase === 'gone' && 'pointer-events-none absolute inset-x-0 bottom-0']">
      <InkSmoke
        ref="ink"
        preset="vanish"
        :color="color ?? (message.mine ? 'var(--ui-text-highlighted)' : 'var(--ui-text-toned)')"
        :intensity="intensity"
        :drift="phase === 'smoking' ? 0.7 : 0"
        :spread="84"
        class="max-w-[80%] min-w-0"
      >
        <div ref="bubble" class="rounded-[18px] px-3.5 py-2 text-sm/5 wrap-anywhere" :class="message.mine ? 'bg-inverted text-inverted' : 'bg-elevated text-highlighted'" :style="size">
          <template v-if="phase !== 'gone'">
            {{ message.text }}
          </template>
        </div>
      </InkSmoke>
      <button
        v-if="message.ttl && phase !== 'gone'"
        type="button"
        class="ipb-timer relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-muted outline-primary transition-opacity hover:text-highlighted focus-visible:outline-2"
        :class="phase === 'vanishing' && 'opacity-0'"
        :aria-label="`${nowLabel}: ${message.text}`"
        :title="nowLabel"
        @click="vanish"
      >
        <svg viewBox="0 0 24 24" class="absolute inset-0 size-full -rotate-90" fill="none" stroke-width="2" aria-hidden="true">
          <circle cx="12" cy="12" r="7" stroke="var(--ui-border-accented)" />
          <circle cx="12" cy="12" r="7" stroke="currentColor" pathLength="1" stroke-dasharray="1 1" class="ipb-left" :data-run="phase !== 'idle' || undefined" :style="{ animationDuration: `${message.ttl}s` }" />
        </svg>
      </button>
    </div>
  </li>
</template>

<style>
.ipb-row {
  transition: height 0.45s cubic-bezier(0.4, 0, 0.2, 1);
}

.ipb-enter {
  animation: ipb-enter 0.35s cubic-bezier(0.2, 0.9, 0.3, 1);
}

.ipb-left[data-run] {
  animation: ipb-left linear both;
}

.ipb-timer:hover circle:first-child {
  fill: var(--ui-bg-accented);
}

@keyframes ipb-left {
  to { stroke-dashoffset: 1; }
}

@keyframes ipb-enter {
  from { opacity: 0; translate: 0 10px; }
}

@media (prefers-reduced-motion: reduce) {
  .ipb-row {
    transition: none;
  }

  .ipb-enter {
    animation: none;
  }
}
</style>
