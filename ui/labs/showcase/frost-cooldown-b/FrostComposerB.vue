<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import Frost from '../../effects/frost/Frost.vue'

const props = withDefaults(defineProps<{
  /** Messages per window */
  limit?: number
  /** Seconds the limit lasts once it is reached */
  cooldown?: number
  placeholder?: string
  limitLabel?: string
  waitLabel?: string
  /** Any CSS colour for the ice */
  ice?: string
}>(), {
  limit: 4,
  cooldown: 60,
  placeholder: 'Ask anything',
  limitLabel: 'You’ve used all your messages',
  waitLabel: 'Back in',
  ice: '#7dd3fc',
})

const text = defineModel<string>({ default: '' })
/** Messages sent in this window */
const used = defineModel<number>('used', { default: 0 })
/** When the limit resets, in ms since the epoch; store it to survive a reload */
const until = defineModel<number>('until', { default: 0 })

const emit = defineEmits<{ send: [text: string], limit: [], reset: [] }>()
defineSlots<{
  /** Beside the send button */
  actions?: () => unknown
  /** Under the time left, e.g. an upgrade link */
  frozen?: () => unknown
}>()

const frost = useTemplateRef<InstanceType<typeof Frost>>('frost')
const field = useTemplateRef<HTMLTextAreaElement>('field')
const send = useTemplateRef<HTMLButtonElement>('send')
const left = ref(0)
const status = ref('')
const frozen = computed(() => left.value > 0)
const rest = computed(() => Math.max(0, props.limit - used.value))
const clock = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)
/** Bare at first, then a rim that closes in with every message */
const chill = computed(() => frozen.value ? 1 : used.value ? 0.1 + 0.42 * Math.min(1, used.value / props.limit) : 0)

let timer: ReturnType<typeof setInterval> | undefined
let renewed = 0
let mounted = false

function freeze(fromButton = false) {
  renewed = performance.now()
  const r = fromButton ? send.value?.getBoundingClientRect() : undefined
  frost.value?.trigger(r && { x: r.left + r.width / 2, y: r.top + r.height / 2 }, { preset: 'freeze' })
}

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
    if (was && performance.now() - renewed > 4000 && renewable(field.value)) freeze()
    return
  }
  clearInterval(timer)
  timer = undefined
  if (!was) return
  used.value = 0
  frost.value?.trigger(undefined, { preset: 'shatter' })
  status.value = `${props.limit} messages available again`
  emit('reset')
}

function start() {
  sync()
  if (!left.value) return
  freeze(true)
  status.value = `${props.limitLabel}. ${props.waitLabel} ${left.value} seconds`
  clearInterval(timer)
  timer = setInterval(sync, 200)
}

function submit() {
  const message = text.value.trim()
  if (!message || frozen.value || !rest.value) return
  text.value = ''
  used.value++
  emit('send', message)
  if (used.value < props.limit) {
    status.value = `${rest.value} messages left`
    return
  }
  until.value = Date.now() + props.cooldown * 1000
  emit('limit')
}

function onEnter(e: KeyboardEvent) {
  if (e.shiftKey || e.isComposing) return
  e.preventDefault()
  submit()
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

defineExpose({ focus: () => field.value?.focus() })
</script>

<template>
  <Frost ref="frost" :chill="chill" :color="ice" class="flex! w-full">
    <form class="fcm relative w-full rounded-3xl" :class="{ 'fcm-frozen': frozen }" @submit.prevent="submit">
      <div class="fcm-body p-3">
        <!-- Read-only instead of disabled, so focus survives the freeze -->
        <textarea
          ref="field"
          v-model="text"
          rows="2"
          class="block w-full resize-none bg-transparent px-2.5 pt-2 text-[15px]/6 text-highlighted outline-none placeholder:text-dimmed"
          :placeholder="placeholder"
          :aria-label="placeholder"
          :readonly="frozen"
          :aria-disabled="frozen || undefined"
          @keydown.enter="onEnter"
        />
        <div class="mt-1 flex items-center gap-3 pl-2.5">
          <slot name="actions" />
          <span class="ml-auto text-xs tabular-nums" :class="rest <= 1 ? 'font-medium text-highlighted' : 'text-muted'">{{ rest }} left</span>
          <button
            ref="send"
            type="submit"
            class="fcm-send grid size-10 place-items-center rounded-full outline-offset-2 outline-primary focus-visible:outline-2"
            aria-label="Send"
            :aria-disabled="frozen || !text.trim() || undefined"
          >
            <UIcon name="i-lucide-arrow-up" class="size-5" />
          </button>
        </div>
      </div>
      <!-- Above the canvas, so the time stays sharp in front of the ice -->
      <Transition name="fcm-note">
        <div v-if="frozen" class="absolute inset-0 z-20 flex flex-col items-center justify-center px-8 text-center">
          <p class="text-sm/5 font-medium text-highlighted">{{ limitLabel }}</p>
          <p class="mt-0.5 text-sm/5 text-default">{{ waitLabel }} <span class="font-semibold tabular-nums">{{ clock }}</span></p>
          <slot name="frozen" />
        </div>
      </Transition>
    </form>
    <span class="sr-only" role="status">{{ status }}</span>
  </Frost>
</template>

<style>
.fcm {
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 14px 32px -22px rgb(0 0 0 / 0.35);
  transition: box-shadow 0.2s;
}

.dark .fcm {
  background: var(--ui-bg-elevated);
}

.fcm:focus-within {
  box-shadow: 0 0 0 1px var(--ui-border-accented), 0 14px 32px -22px rgb(0 0 0 / 0.35);
}

.fcm-body {
  transition: opacity 0.35s;
}

.fcm-frozen .fcm-body {
  opacity: 0;
  pointer-events: none;
}

.fcm-send {
  color: var(--ui-text-inverted);
  background: var(--ui-bg-inverted);
  transition: opacity 0.2s, scale 0.15s;
}

.fcm-send[aria-disabled] {
  opacity: 0.35;
}

.fcm-send:not([aria-disabled]):active {
  scale: 0.94;
}

.fcm-note-enter-active {
  transition: opacity 0.5s 0.6s;
}

.fcm-note-leave-active {
  transition: opacity 0.2s;
}

.fcm-note-enter-from,
.fcm-note-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .fcm,
  .fcm-body,
  .fcm-send,
  .fcm-note-enter-active,
  .fcm-note-leave-active {
    transition: none;
  }
}
</style>
