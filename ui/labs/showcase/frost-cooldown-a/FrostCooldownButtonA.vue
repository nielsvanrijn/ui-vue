<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import Frost from '../../effects/frost/Frost.vue'
import type { FrostOrigin } from '../../effects/frost/useFrost'

const props = withDefaults(defineProps<{
  label?: string
  /** Text before the time left */
  waitLabel?: string
  icon?: string
  /** Seconds before it can be used again */
  cooldown?: number
  /** Runs on press; the button freezes once it resolves and stays usable when it rejects */
  action?: () => Promise<unknown>
  /** Any CSS colour for the ice */
  ice?: string
  disabled?: boolean
}>(), {
  label: 'Resend code',
  waitLabel: 'Resend in',
  icon: 'i-lucide-send',
  cooldown: 30,
  action: undefined,
  ice: '#7dd3fc',
  disabled: false,
})

/** When the cooldown ends, in ms since the epoch; store it to survive a reload */
const until = defineModel<number>('until', { default: 0 })

const emit = defineEmits<{ press: [], ready: [], error: [reason: unknown] }>()

const frost = useTemplateRef<InstanceType<typeof Frost>>('frost')
const button = useTemplateRef<HTMLButtonElement>('button')
const left = ref(0)
const busy = ref(false)
const status = ref('')
const frozen = computed(() => left.value > 0)
const clock = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)

let timer: ReturnType<typeof setInterval> | undefined
let renewed = 0
let mounted = false

/** Reduced motion already gets a still picture, and off-screen ice may retreat */
function renewable(el?: HTMLElement | null) {
  const r = el?.getBoundingClientRect()
  return !!r && r.bottom > 0 && r.top < innerHeight && !document.hidden && !matchMedia('(prefers-reduced-motion: reduce)').matches
}

function sync() {
  const was = left.value
  left.value = Math.max(0, Math.ceil((until.value - Date.now()) / 1000))
  if (left.value) {
    // A freeze retreats by itself after a few seconds; renewing it keeps the ice closed
    if (was && performance.now() - renewed > 4000 && renewable(button.value)) freeze()
    return
  }
  clearInterval(timer)
  timer = undefined
  if (!was) return
  frost.value?.trigger(undefined, { preset: 'shatter' })
  status.value = `${props.label}: available again`
  emit('ready')
}

function freeze(origin?: FrostOrigin) {
  renewed = performance.now()
  frost.value?.trigger(origin, { preset: 'freeze' })
}

let origin: FrostOrigin | undefined
function start() {
  sync()
  if (!left.value) return
  freeze(origin)
  origin = undefined
  status.value = `${props.waitLabel} ${left.value} seconds`
  clearInterval(timer)
  timer = setInterval(sync, 200)
}

async function onClick(e: MouseEvent) {
  if (busy.value) return
  if (frozen.value) return knock()
  // Keyboard clicks have no detail: the ice then grows evenly
  const at = e.detail ? { x: e.clientX, y: e.clientY } : undefined
  emit('press')
  if (props.action) {
    busy.value = true
    try {
      await props.action()
    }
    catch (reason) {
      emit('error', reason)
      return
    }
    finally {
      busy.value = false
    }
    if (!mounted) return
  }
  origin = at
  until.value = Date.now() + props.cooldown * 1000
}

function knock() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  // The canvas sits beside the button, so the ice shivers along with it
  button.value?.parentElement?.animate(
    [{ translate: '0' }, { translate: '-2.5px' }, { translate: '2px' }, { translate: '-1.5px' }, { translate: '1px' }, { translate: '0' }],
    { duration: 280 },
  )
}

watch(until, () => {
  if (mounted) start()
}, { flush: 'post' })
onMounted(() => {
  mounted = true
  if (until.value) start()
})
onBeforeUnmount(() => {
  mounted = false
  clearInterval(timer)
})
</script>

<template>
  <Frost ref="frost" :chill="frozen ? 1 : 0" :color="ice" class="flex! w-full">
    <button
      ref="button"
      type="button"
      class="fcb h-13 w-full rounded-2xl px-5 text-[15px] font-medium outline-offset-4 outline-primary select-none focus-visible:outline-2 disabled:cursor-not-allowed disabled:opacity-60"
      :class="{ 'fcb-frozen': frozen }"
      :disabled="disabled"
      :aria-disabled="frozen || busy || undefined"
      :aria-busy="busy"
      @click="onClick"
    >
      <!-- Above the canvas, so the time stays sharp in front of the ice -->
      <span :key="String(frozen)" class="fcb-label relative z-20 flex items-center justify-center gap-2">
        <template v-if="frozen">
          <span>{{ waitLabel }}</span>
          <span class="min-w-9 text-left font-semibold tabular-nums">{{ clock }}</span>
        </template>
        <template v-else>
          <UIcon :name="busy ? 'i-lucide-loader-circle' : icon" class="size-4.5" :class="{ 'animate-spin': busy }" />
          <span>{{ label }}</span>
        </template>
      </span>
    </button>
    <span class="sr-only" role="status">{{ status }}</span>
  </Frost>
</template>

<style>
.fcb {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
  transition: background-color 0.5s, color 0.3s, scale 0.2s;
}

.fcb:not([aria-disabled], :disabled):hover {
  background: color-mix(in oklab, var(--ui-bg-inverted), var(--ui-bg) 14%);
}

.fcb:not([aria-disabled], :disabled):active {
  scale: 0.985;
}

.fcb-frozen {
  cursor: default;
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
}

.fcb-label {
  animation: fcb-in 0.3s both;
}

@keyframes fcb-in {
  from { opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .fcb {
    transition: none;
  }

  .fcb-label {
    animation: none;
  }
}
</style>
