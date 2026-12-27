<script setup lang="ts">
import { onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  hidden?: boolean
  /** The spot in client coordinates the smoke starts from, e.g. the button; nearby values go first */
  from?: () => { x: number, y: number } | undefined
  /** Any CSS colour for the smoke; defaults to the text colour */
  color?: string
  intensity?: number
  spread?: number
  /** Number of dots left behind; the same for every value, so its length stays private */
  dots?: number
  align?: 'start' | 'end'
  hiddenLabel?: string
}>(), {
  from: undefined,
  color: 'currentcolor',
  intensity: 1,
  spread: 72,
  dots: 4,
  align: 'start',
  hiddenLabel: 'Hidden',
})

defineSlots<{ default?: () => unknown }>()

const ink = useTemplateRef<InstanceType<typeof InkSmoke>>('ink')
const value = useTemplateRef<HTMLElement>('value')
/** Hidden from the start, so it never went up in smoke */
const covered = ref(props.hidden)
const masked = ref(props.hidden)

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

watch(() => props.hidden, (hidden) => {
  clearTimeout(timer)
  const el = value.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  const origin = props.from?.()
  const away = origin ? Math.hypot(rect.left + rect.width / 2 - origin.x, rect.top + rect.height / 2 - origin.y) : 0
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(() => {
    masked.value = hidden
    if (hidden) ink.value?.trigger(origin, { preset: 'vanish' })
    else {
      covered.value = false
      ink.value?.end()
    }
  }, still ? 0 : away * (hidden ? 1.1 : 0.5))
})
</script>

<template>
  <span class="ipa-value relative inline-flex" :class="align === 'end' ? 'justify-end' : 'justify-start'">
    <InkSmoke ref="ink" :color="color" :intensity="intensity" :spread="spread">
      <span ref="value" class="ipa-real rounded-full whitespace-nowrap" :class="covered && 'ipa-covered'" :aria-hidden="hidden || undefined"><slot /></span>
    </InkSmoke>
    <span class="ipa-dots pointer-events-none absolute inset-y-0 flex items-center" :class="align === 'end' ? 'right-0' : 'left-0'" :data-on="masked || undefined" aria-hidden="true">
      <i v-for="n in dots" :key="n" :style="{ '--ipa-n': n }" />
    </span>
    <span v-if="hidden" class="sr-only">{{ hiddenLabel }}</span>
  </span>
</template>

<style>
.ipa-real {
  transition: opacity 0.6s, filter 0.6s;
}

.ipa-covered {
  opacity: 0;
  filter: blur(7px);
  visibility: hidden;
}

.ipa-dots {
  gap: 0.24em;
}

.ipa-dots i {
  width: 0.3em;
  height: 0.3em;
  border-radius: 50%;
  background: var(--ui-text-dimmed);
  opacity: 0;
  scale: 0.4;
  transition: opacity 0.2s, scale 0.2s;
}

/* The dots settle as the smoke lifts */
.ipa-dots[data-on] i {
  opacity: 1;
  scale: 1;
  transition: opacity 0.5s, scale 0.5s cubic-bezier(0.3, 1.5, 0.5, 1);
  transition-delay: calc(0.95s + var(--ipa-n) * 0.06s);
}

@media (prefers-reduced-motion: reduce) {
  .ipa-real,
  .ipa-dots i,
  .ipa-dots[data-on] i {
    transition: none;
  }
}
</style>
