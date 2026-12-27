<script lang="ts">
export type AchievementRarity = 'common' | 'rare' | 'epic' | 'legendary'

const RARITY: Record<AchievementRarity, { label: string, color: string }> = {
  common: { label: 'Common', color: 'var(--ui-success)' },
  rare: { label: 'Rare', color: 'var(--ui-info)' },
  epic: { label: 'Epic', color: 'var(--color-violet-500, #8b5cf6)' },
  legendary: { label: 'Legendary', color: 'var(--ui-warning)' },
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue'
import Fireworks from '../../effects/fireworks/Fireworks.vue'
import type { FireworksEngine } from '../../effects/fireworks/Fireworks.vue'

const props = withDefaults(defineProps<{
  title: string
  description?: string
  /** Small line above the title */
  label?: string
  icon?: string
  /** Shown at the end as `+points unit` */
  points?: number
  unit?: string
  /** Sets the colour and how big the fireworks are, from a pop to a full show */
  rarity?: AchievementRarity
  /** Any CSS colour, instead of the rarity's */
  color?: string
  open?: boolean
  defaultOpen?: boolean
  /** Folds away after this many ms, paused while hovered or focused; 0 keeps it open */
  duration?: number
  engine?: FireworksEngine | 'random'
  /** Room in px around the toast for the fireworks */
  spread?: number
}>(), {
  description: undefined,
  label: 'Achievement unlocked',
  icon: 'i-lucide-trophy',
  points: undefined,
  unit: 'XP',
  rarity: 'rare',
  color: undefined,
  open: undefined,
  defaultOpen: false,
  duration: 6000,
  engine: 'random',
  spread: 230,
})

const emit = defineEmits<{ 'update:open': [open: boolean], 'closed': [] }>()

defineSlots<{
  /** The medal's artwork */
  icon?: () => unknown
  /** Replaces the points and rarity at the end */
  trailing?: () => unknown
}>()

// closed → medal (drops in) → open (unfolds) → folding (back to the medal) → closed
type Phase = 'closed' | 'medal' | 'open' | 'folding'
const phase = ref<Phase>('closed')
const localOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? localOpen.value)
const color = computed(() => props.color ?? RARITY[props.rarity].color)
const announcement = ref('')

const fireworks = useTemplateRef<InstanceType<typeof Fireworks>>('fireworks')
const toast = useTemplateRef<HTMLElement>('toast')
const medal = useTemplateRef<HTMLElement>('medal')

let timers: ReturnType<typeof setTimeout>[] = []
const after = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))
function clear() {
  timers.forEach(clearTimeout)
  timers = []
}

/** A point on the toast's top edge, `f` along its width */
function edge(f: number) {
  const r = toast.value?.getBoundingClientRect()
  return r && { x: r.left + r.width * f, y: r.top + 1 }
}

function show() {
  clear()
  phase.value = 'medal'
  announcement.value = [props.label, props.title, props.description].filter(Boolean).join('. ')
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  after(calm ? 0 : 300, () => {
    const r = medal.value?.getBoundingClientRect()
    if (r) fireworks.value?.trigger({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, { preset: 'pop', intensity: 1.7 })
  })
  after(calm ? 0 : 520, () => (phase.value = 'open'))
  after(calm ? 100 : 820, salute)
}

function salute() {
  if (props.rarity === 'rare') fireworks.value?.trigger(edge(0.5), { preset: 'rocket' })
  if (props.rarity === 'epic') {
    fireworks.value?.trigger(edge(0.24), { preset: 'rocket' })
    after(280, () => fireworks.value?.trigger(edge(0.76), { preset: 'rocket' }))
  }
  if (props.rarity === 'legendary') fireworks.value?.trigger(undefined, { preset: 'celebrate', intensity: 1.3 })
}

function hide() {
  clear()
  if (phase.value === 'closed') return
  phase.value = 'folding'
  announcement.value = ''
  after(620, () => {
    phase.value = 'closed'
    emit('closed')
  })
}

function close() {
  localOpen.value = false
  emit('update:open', false)
}

onMounted(() => isOpen.value && show())
watch(isOpen, on => on ? show() : hide())
onBeforeUnmount(clear)
</script>

<template>
  <Fireworks
    ref="fireworks"
    class="w-full max-w-100 align-top"
    :color="color"
    :palette="[color, 'var(--ui-warning)', 'var(--color-rose-500, #f43f5e)', 'var(--ui-info)']"
    :spread="spread"
    :engine="engine"
    target=".aat-pill"
  >
    <div
      ref="toast"
      class="aat flex h-18 w-full justify-center"
      :data-phase="phase"
      :style="{ '--aat-color': color, '--aat-duration': `${duration}ms` }"
      @keydown.esc="close"
    >
      <div
        v-if="phase !== 'closed'"
        class="aat-pill relative h-full overflow-hidden rounded-[22px] bg-default shadow-xl shadow-black/10 ring ring-default dark:shadow-black/40"
      >
        <div class="aat-row flex h-full items-center">
          <div class="aat-medal relative grid size-18 shrink-0 place-items-center">
            <svg class="absolute inset-1.5 -rotate-90" viewBox="0 0 60 60" fill="none" stroke-width="2.5" aria-hidden="true">
              <circle cx="30" cy="30" r="28" class="aat-track" />
              <circle
                v-if="phase === 'open' && duration > 0"
                cx="30"
                cy="30"
                r="28"
                pathLength="1"
                stroke-linecap="round"
                class="aat-timer"
                @animationend="close"
              />
            </svg>
            <div ref="medal" class="aat-face grid size-11.5 place-items-center rounded-full text-white">
              <slot name="icon">
                <UIcon :name="icon" class="size-5.5" />
              </slot>
            </div>
          </div>

          <div class="aat-text flex min-w-0 flex-1 items-center gap-3 pr-2 pl-1">
            <div class="min-w-0 flex-1">
              <p class="truncate text-xs text-muted">{{ label }}</p>
              <p class="mt-0.5 truncate text-[15px]/5 font-semibold text-highlighted">{{ title }}</p>
              <p v-if="description" class="truncate text-xs text-muted">{{ description }}</p>
            </div>
            <slot name="trailing">
              <div class="shrink-0 text-right">
                <p v-if="points" class="text-sm font-semibold tabular-nums text-highlighted">+{{ points }} <span class="font-normal text-muted">{{ unit }}</span></p>
                <p class="aat-rarity text-xs font-medium">{{ RARITY[rarity].label }}</p>
              </div>
            </slot>
            <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="xs" aria-label="Dismiss" class="shrink-0 rounded-full" @click="close" />
          </div>
        </div>
        <span class="aat-shine pointer-events-none absolute inset-y-0 left-0 w-1/3" aria-hidden="true" />
      </div>
    </div>
    <span class="sr-only" role="status">{{ announcement }}</span>
  </Fireworks>
</template>

<style>
.aat {
  container-type: inline-size;
}

.aat-pill {
  width: 72px;
  transition: width 0.42s cubic-bezier(0.5, 0, 0.2, 1);
}

.aat[data-phase='open'] .aat-pill {
  width: 100%;
  transition: width 0.55s cubic-bezier(0.25, 1.3, 0.45, 1);
}

/* Full width from the start, so the text is uncovered instead of reflowed */
.aat-row {
  width: 100cqw;
}

.aat[data-phase='medal'] .aat-pill {
  animation: aat-drop 0.5s cubic-bezier(0.25, 1.5, 0.45, 1) both;
}

.aat[data-phase='medal'] .aat-face {
  animation: aat-spin 0.5s cubic-bezier(0.2, 0.9, 0.3, 1) both;
}

.aat[data-phase='folding'] .aat-pill {
  animation: aat-leave 0.22s 0.4s ease-in forwards;
}

.aat-face {
  background: radial-gradient(circle at 32% 22%, color-mix(in oklab, var(--aat-color), white 45%), var(--aat-color) 52%, color-mix(in oklab, var(--aat-color), black 26%));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / 0.45),
    inset 0 0 0 1px rgb(255 255 255 / 0.12),
    0 3px 10px color-mix(in oklab, var(--aat-color) 40%, transparent);
}

.aat-track {
  stroke: color-mix(in oklab, var(--aat-color) 18%, transparent);
}

.aat-timer {
  stroke: var(--aat-color);
  stroke-dasharray: 1;
  animation: aat-timer var(--aat-duration) linear forwards;
}

.aat:hover .aat-timer,
.aat:focus-within .aat-timer {
  animation-play-state: paused;
}

.aat-rarity {
  color: color-mix(in oklab, var(--aat-color), var(--ui-text-highlighted) 25%);
}

.aat-text {
  opacity: 0;
  translate: -10px 0;
  transition: opacity 0.2s, translate 0.35s;
}

.aat[data-phase='open'] .aat-text {
  opacity: 1;
  translate: none;
  transition-delay: 0.16s;
}

.aat-shine {
  background: linear-gradient(90deg, transparent, color-mix(in oklab, var(--aat-color) 26%, transparent), transparent);
  translate: -130% 0;
  transform: skewX(-18deg);
}

.aat[data-phase='open'] .aat-shine {
  animation: aat-shine 0.9s 0.3s ease-out;
}

@keyframes aat-drop {
  from { opacity: 0; translate: 0 36px; scale: 0.4; }
  50% { opacity: 1; }
}

@keyframes aat-spin {
  from { rotate: -140deg; }
}

@keyframes aat-leave {
  to { opacity: 0; translate: 0 16px; scale: 0.6; }
}

@keyframes aat-shine {
  to { translate: 320% 0; }
}

@keyframes aat-timer {
  to { stroke-dashoffset: 1; }
}

@media (prefers-reduced-motion: reduce) {
  .aat .aat-pill,
  .aat .aat-face,
  .aat .aat-shine {
    animation: none;
  }

  .aat .aat-pill,
  .aat .aat-text {
    transition: opacity 0.2s;
    translate: none;
  }

  .aat[data-phase='folding'] .aat-pill {
    opacity: 0;
  }
}
</style>
