<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { useStarlight } from '../../effects/starlight/useStarlight'
import FintechGoalScene from './FintechGoalScene.vue'
import { euro, euroShort, type Goal } from './data'

const props = defineProps<{
  goal: Goal
  saved: number
  /** What you put in, on top of your part in `goal` */
  added: number
  balance: number
  /** The goal is met and its star has landed */
  reached: boolean
}>()

const emit = defineEmits<{ add: [amount: number], reached: [] }>()

const left = computed(() => Math.max(0, props.goal.target - props.saved))
const options = computed(() => [...new Set([10, 20, left.value])].filter(n => n > 0 && n <= left.value))
const picked = ref(left.value)
const amount = computed(() => Math.min(picked.value, left.value))
const parts = computed(() => props.goal.parts.map((p, i) => i ? p : { ...p, amount: p.amount + props.added }))

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const card = useTemplateRef<HTMLElement>('card')
const button = useTemplateRef<HTMLElement>('button')
const title = useTemplateRef<HTMLElement>('title')
const starlight = useStarlight(canvas, () => card.value, { intensity: 1.8, onLand: land })
let fallback: ReturnType<typeof setTimeout> | undefined
let again: ReturnType<typeof setTimeout> | undefined

function land() {
  clearTimeout(fallback)
  if (props.reached) return
  emit('reached')
  // A second pinch, so the dust lies along the whole edge
  const r = card.value?.getBoundingClientRect()
  if (r && !matchMedia('(prefers-reduced-motion: reduce)').matches) again = setTimeout(() => starlight.trigger({ x: r.left + r.width * 0.74, y: r.top - 4 }, { preset: 'twinkle' }), 420)
}

async function add() {
  if (!left.value || amount.value > props.balance) return
  const from = button.value?.getBoundingClientRect()
  const last = amount.value >= left.value
  emit('add', amount.value)
  if (!last || !from) return
  await nextTick()
  // The button is gone now
  title.value?.focus({ preventScroll: true })
  fallback = setTimeout(land, 3000)
  starlight.trigger({ x: from.left + from.width / 2, y: from.top }, { preset: 'wish' })
}

onBeforeUnmount(() => {
  if (!left.value) land()
  clearTimeout(fallback)
  clearTimeout(again)
})
</script>

<template>
  <div class="fta-scroll h-full overflow-x-clip overflow-y-auto bg-default">
    <div class="relative min-h-full px-4 pt-11 pb-5">
      <h2 class="flex h-11 items-center px-1 text-[26px] font-semibold tracking-[-0.02em] text-highlighted">Savings</h2>

      <div ref="card" class="relative mt-8 h-[196px] overflow-hidden rounded-3xl">
        <FintechGoalScene :lit="reached" />
      </div>

      <div class="mt-5 px-1">
        <h3 ref="title" tabindex="-1" class="text-[22px]/7 font-semibold tracking-[-0.01em] text-highlighted outline-none">
          {{ reached ? `${goal.name} is paid for` : goal.name }}
        </h3>
        <p class="mt-0.5 text-[15px]/5 text-muted">{{ goal.detail }}</p>
      </div>

      <div class="mt-5 px-1">
        <div class="flex items-baseline justify-between text-[15px]/5">
          <span class="text-base font-semibold text-highlighted tabular-nums">{{ euroShort(saved) }}</span>
          <span class="text-muted tabular-nums">{{ left ? `${euroShort(left)} to go` : `of ${euroShort(goal.target)}` }}</span>
        </div>
        <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-accented" role="progressbar" :aria-label="goal.name" aria-valuemin="0" :aria-valuemax="goal.target" :aria-valuenow="saved">
          <div class="fta-bar h-full rounded-full" :data-full="reached || undefined" :style="{ width: `${Math.min(1, saved / goal.target) * 100}%` }" />
        </div>
        <ul v-if="left" class="mt-3 flex justify-between text-[14px]/5 text-muted">
          <li v-for="p in parts" :key="p.name">{{ p.name }} <span class="font-medium text-default tabular-nums">{{ euroShort(p.amount) }}</span></li>
        </ul>
        <ul v-else class="fta-parts mt-4">
          <li v-for="p in parts" :key="p.name" class="flex items-center gap-3 py-2 text-base/5">
            <img :src="p.photo" alt="" class="size-10 rounded-full object-cover">
            <span class="flex-1 font-medium text-highlighted">{{ p.name }}</span>
            <span class="font-medium text-highlighted tabular-nums">{{ euroShort(p.amount) }}</span>
          </li>
        </ul>
      </div>

      <div v-if="left" class="mt-7">
        <fieldset>
          <legend class="sr-only">Amount to add</legend>
          <div class="grid grid-flow-col auto-cols-fr gap-2">
            <label v-for="n in options" :key="n" class="fta-chip">
              <input type="radio" name="fta-add" :value="n" :checked="n === amount" class="sr-only" @change="picked = n">
              {{ euroShort(n) }}
            </label>
          </div>
        </fieldset>
        <button ref="button" type="button" class="fta-main mt-3 h-14 w-full" :disabled="amount > balance" @click="add">Add {{ euroShort(amount) }}</button>
        <p class="mt-2.5 text-center text-[14px]/5 text-muted">{{ euro(balance) }} in your everyday account</p>
      </div>
      <p class="sr-only" role="status">{{ reached ? `${goal.name} reached. ${euroShort(goal.target)} saved.` : '' }}</p>

      <canvas ref="canvas" width="0" height="0" aria-hidden="true" class="pointer-events-none absolute inset-0 z-10 size-full" />
    </div>
  </div>
</template>

<style>
.fta-bar {
  background: var(--ui-primary);
  transition: width 0.7s cubic-bezier(0.3, 0, 0.1, 1), background-color 0.8s;
}
.fta-bar[data-full] { background: var(--fta-gold); }

.fta-parts li { animation: fta-rise 0.45s cubic-bezier(0.2, 0.8, 0.2, 1) backwards; }
.fta-parts li:nth-child(2) { animation-delay: 70ms; }
.fta-parts li:nth-child(3) { animation-delay: 140ms; }
@keyframes fta-rise { from { opacity: 0; translate: 0 12px; } }
@media (prefers-reduced-motion: reduce) {
  .fta-parts li { animation: none; }
}

.fta-chip {
  display: grid;
  height: 46px;
  place-items: center;
  border-radius: 14px;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-highlighted);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.fta-chip:has(:checked) { background: var(--fta-tint); color: var(--fta-tint-ink); box-shadow: inset 0 0 0 2px var(--ui-primary); }
.fta-chip:has(:focus-visible) { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
</style>
