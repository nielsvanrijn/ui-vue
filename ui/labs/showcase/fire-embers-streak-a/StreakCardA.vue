<script lang="ts">
export interface StreakTier {
  /** Streak length this tier starts at */
  at: number
  label: string
  /** How hard the card burns from here, 0–1; rises towards the next tier's */
  heat: number
}

const defaultTiers = (): StreakTier[] => [
  { at: 1, label: 'Spark', heat: 0.14 },
  { at: 3, label: 'Ember', heat: 0.26 },
  { at: 7, label: 'Flame', heat: 0.5 },
  { at: 14, label: 'Blaze', heat: 0.72 },
  { at: 30, label: 'Inferno', heat: 1 },
]
const defaultDays = () => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, useTemplateRef, watch } from 'vue'
import FireEmbers from '../../effects/fire-embers/FireEmbers.vue'

const props = withDefaults(defineProps<{
  /** Index of today in `days` */
  today: number
  title?: string
  /** Day names of the strip, first day of the week first */
  days?: string[]
  /** Heat levels, lowest first */
  tiers?: StreakTier[]
  icon?: string
  checkLabel?: string
  checkedLabel?: string
  /** Any CSS colour to tint the fire with; defaults to a fire palette */
  color?: string
  disabled?: boolean
}>(), {
  title: 'Daily streak',
  days: defaultDays,
  tiers: defaultTiers,
  icon: 'i-lucide-flame',
  checkLabel: 'Check in',
  checkedLabel: 'Done for today',
  color: undefined,
  disabled: false,
})

/** Days in a row, today included once checked in */
const streak = defineModel<number>('streak', { default: 0 })
const checked = defineModel<boolean>('checked', { default: false })

const emit = defineEmits<{
  checkIn: [streak: number]
  /** The check-in reached a new tier */
  tierUp: [tier: StreakTier]
}>()

defineSlots<{
  title?: () => unknown
  action?: (props: { checked: boolean, checkIn: () => void }) => unknown
}>()

const card = useTemplateRef<InstanceType<typeof FireEmbers>>('card')
const token = shallowRef<InstanceType<typeof FireEmbers> | null>(null)
function setToken(el: unknown, isToday: boolean) {
  if (isToday) token.value = el as InstanceType<typeof FireEmbers> | null
}

const tierIndex = computed(() => props.tiers.findLastIndex(t => streak.value >= t.at))
const tier = computed(() => props.tiers[tierIndex.value])
const next = computed(() => props.tiers[tierIndex.value + 1])
const toNext = computed(() => {
  if (!next.value) return 1
  const from = tier.value?.at ?? 0
  return (streak.value - from) / (next.value.at - from)
})
const heat = computed(() => {
  const from = tier.value?.heat ?? 0
  return streak.value ? from + ((next.value?.heat ?? from) - from) * toNext.value * 0.8 : 0
})

const nextText = computed(() => {
  if (!streak.value) return 'Light it with a first check-in'
  if (!next.value) return 'As hot as it gets'
  const left = next.value.at - streak.value
  return `${left} ${left === 1 ? 'day' : 'days'} to ${next.value.label}`
})

/** Days of this week that belong to the running streak */
const strip = computed(() => {
  const before = streak.value - (checked.value ? 1 : 0)
  return props.days.map((name, i) => ({
    name,
    today: i === props.today,
    done: i === props.today ? checked.value : i < props.today && props.today - i <= before,
  }))
})

// Today's token lights first; the card catches fire from it a moment later
const lighting = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

function checkIn() {
  if (checked.value || lighting.value || props.disabled) return
  lighting.value = true
  const el = token.value?.$el as HTMLElement | undefined
  const box = el?.getBoundingClientRect()
  token.value?.trigger(box && { x: box.left + box.width / 2, y: box.bottom }, { preset: 'ignite', intensity: 1.2 })
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  timer = setTimeout(() => {
    lighting.value = false
    const was = tierIndex.value
    checked.value = true
    streak.value++
    const up = props.tiers.findLastIndex(t => streak.value >= t.at) > was
    card.value?.trigger(box && { x: box.left + box.width / 2, y: box.top }, { preset: up ? 'ignite' : 'blaze', intensity: up ? 1.7 : 0.7 + heat.value * 0.7 })
    if (up) card.value?.trigger(undefined, { preset: 'blaze', intensity: 1.4 })
    emit('checkIn', streak.value)
    if (up && props.tiers[was + 1]) emit('tierUp', props.tiers[was + 1]!)
  }, still ? 0 : 340)
}

watch(streak, (now, before) => {
  if (!now && before) card.value?.trigger(undefined, { preset: 'douse' })
})

defineExpose({ checkIn })
</script>

<template>
  <FireEmbers ref="card" :smoulder="heat" :color="color" :disabled="disabled" class="w-full max-w-85">
    <section
      class="skc relative w-full rounded-2xl border border-default p-5"
      :style="{ '--skc-heat': heat, '--skc-hue': color ?? '#f97316' }"
      :aria-label="title"
    >
      <div class="flex h-6 items-center justify-between">
        <h3 class="text-sm font-medium text-muted">
          <slot name="title">
            {{ title }}
          </slot>
        </h3>
        <Transition name="skc-pop" mode="out-in">
          <span :key="tier?.label ?? 'out'" class="skc-chip inline-flex items-center gap-1 rounded-full py-1 pr-2.5 pl-1.5 text-xs font-medium" :class="tier ? 'skc-chip-lit' : 'bg-elevated text-dimmed'">
            <UIcon :name="icon" class="size-3.5" />
            {{ tier?.label ?? 'Out' }}
          </span>
        </Transition>
      </div>

      <div class="mt-4 flex items-end gap-2.5">
        <span class="skc-count text-7xl/16 font-semibold tracking-[-0.05em] tabular-nums" :class="!streak && 'text-dimmed'">
          <Transition name="skc-roll">
            <span :key="streak" class="skc-digit" :class="{ 'skc-hot': streak > 0 }">{{ streak }}</span>
          </Transition>
        </span>
        <span class="pb-1 text-base/5 font-medium text-highlighted">{{ streak === 1 ? 'day' : 'days' }}</span>
      </div>

      <div class="mt-5">
        <div class="h-1 overflow-hidden rounded-full bg-accented">
          <div class="skc-bar h-full rounded-full" :style="{ width: `${toNext * 100}%` }" />
        </div>
        <p class="mt-2 text-xs text-muted tabular-nums">
          {{ nextText }}
        </p>
      </div>

      <ol class="mt-5 grid grid-cols-7" :style="{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }">
        <li v-for="(day, i) in strip" :key="day.name" class="relative flex flex-col items-center gap-2" :aria-current="day.today ? 'date' : undefined">
          <span class="text-[11px]/4" :class="day.today ? 'font-semibold text-highlighted' : 'text-dimmed'" aria-hidden="true">{{ day.name.charAt(0) }}</span>
          <span class="sr-only">{{ day.name }}: {{ day.done ? 'done' : day.today ? 'open' : i < today ? 'missed' : 'to come' }}</span>
          <span v-if="i && day.done && strip[i - 1]?.done" class="skc-link" aria-hidden="true" />
          <component :is="day.today ? FireEmbers : 'span'" :ref="(el: unknown) => setToken(el, day.today)" v-bind="day.today ? { spread: 22, color } : {}" class="relative inline-flex" aria-hidden="true">
            <span
              class="skc-token grid size-8 place-items-center rounded-full"
              :class="[day.done ? 'skc-token-lit' : day.today ? 'skc-token-today' : 'bg-elevated', day.today && lighting && 'skc-token-lighting']"
            >
              <UIcon v-if="day.done" :name="icon" class="size-4" />
              <span v-else-if="day.today" class="skc-dot size-1.5 rounded-full" />
            </span>
          </component>
        </li>
      </ol>

      <div class="mt-5">
        <slot name="action" :checked="checked" :check-in="checkIn">
          <UButton
            :label="checked ? checkedLabel : checkLabel"
            :icon="checked ? 'i-lucide-check' : undefined"
            size="lg"
            color="neutral"
            :variant="checked ? 'soft' : 'solid'"
            block
            :disabled="disabled"
            :aria-disabled="checked || undefined"
            :class="checked && 'cursor-default'"
            @click="checkIn"
          />
        </slot>
      </div>
      <p class="sr-only" aria-live="polite">
        {{ checked ? `${streak}-day streak, ${tier?.label}. ${nextText}` : '' }}
      </p>
    </section>
  </FireEmbers>
</template>

<style>
@property --skc-heat {
  syntax: "<number>";
  inherits: true;
  initial-value: 0;
}

.skc {
  --skc-warm: color-mix(in oklab, var(--skc-hue), var(--ui-bg) 8%);
  --skc-deep: color-mix(in oklab, var(--skc-hue), #b91c1c 45%);
  background:
    radial-gradient(110% 75% at 50% 0%, color-mix(in oklab, var(--skc-hue) calc(var(--skc-heat) * 20%), transparent), transparent),
    color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 12px 32px -16px rgb(0 0 0 / 0.18);
  transition: --skc-heat 0.9s ease-out;
}

.skc-chip-lit {
  color: color-mix(in oklab, var(--skc-deep), var(--ui-text-highlighted) 12%);
  background: color-mix(in oklab, var(--skc-hue) 14%, transparent);
}

.dark .skc-chip-lit {
  color: color-mix(in oklab, var(--skc-hue), #fff 45%);
}

.skc-count {
  display: inline-grid;
  padding-block: 4px;
  margin-block: -4px;
  overflow: clip;
  overflow-clip-margin: 2px;
}

.skc-digit {
  grid-area: 1 / 1;
  padding-right: 0.06em;
}

.skc-hot {
  color: transparent;
  background: linear-gradient(to top, color-mix(in oklab, var(--skc-hue) calc(var(--skc-heat) * 40% + 60%), var(--ui-text-highlighted)), var(--ui-text-highlighted) calc(30% + var(--skc-heat) * 50%));
  background-clip: text;
}

.skc-bar {
  background: linear-gradient(to right, var(--skc-deep), var(--skc-warm));
  transition: width 0.7s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.skc-token {
  transition: background-color 0.3s, color 0.3s, box-shadow 0.3s, scale 0.35s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.skc-token-lit {
  color: #fff;
  background: linear-gradient(to top, var(--skc-deep), var(--skc-warm));
}

.skc-token-today {
  box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--skc-hue) 70%, transparent);
}

.skc-dot {
  background: var(--skc-hue);
}

.skc-token-lighting {
  scale: 1.12;
  background: color-mix(in oklab, var(--skc-hue) 30%, transparent);
}

.skc-link {
  position: absolute;
  bottom: 13px;
  right: calc(50% + 16px);
  width: calc(100% - 32px);
  height: 6px;
  background: color-mix(in oklab, var(--skc-hue) 45%, transparent);
}

.skc-roll-enter-active,
.skc-roll-leave-active {
  transition: translate 0.5s cubic-bezier(0.2, 0.9, 0.2, 1), opacity 0.3s;
}

.skc-roll-enter-from {
  translate: 0 70%;
  opacity: 0;
}

.skc-roll-leave-to {
  translate: 0 -70%;
  opacity: 0;
}

.skc-pop-enter-active,
.skc-pop-leave-active {
  transition: scale 0.25s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.15s;
}

.skc-pop-enter-from,
.skc-pop-leave-to {
  scale: 0.85;
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .skc,
  .skc-bar,
  .skc-token,
  .skc [class*="skc-roll-"],
  .skc [class*="skc-pop-"] {
    transition: none;
  }

  .skc-token-lighting {
    scale: 1;
  }
}
</style>
