<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import LiquidPool from './LiquidPool.vue'
import { LIQUIDS, type LiquidName } from './liquids'
import type { LiquidPoolPreset } from './useLiquidPool'

type Plan = 'night' | 'now'

const PRESETS: { value: LiquidPoolPreset, label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'light', label: 'Light' },
  { value: 'grand', label: 'Grand' },
]
const PLANS: { value: Plan, label: string, cost: string, ready: string }[] = [
  { value: 'night', label: 'Overnight', cost: '€3.10', ready: 'Ready at 06:40' },
  { value: 'now', label: 'Right now', cost: '€7.80', ready: 'Ready at 21:15' },
]

const liquid = ref<LiquidName>('mercury')
const preset = ref<LiquidPoolPreset>('calm')
const seed = ref(3)

const charge = ref(42)
const plan = ref<Plan>('night')
const limit = ref(true)
const charging = ref(false)
/** The label changes once the liquid has covered it, not half way */
const started = ref(false)
const most = computed(() => limit.value ? 80 : 100)
let timer: ReturnType<typeof setInterval> | undefined

function toggle() {
  charging.value = !charging.value
  clearInterval(timer)
  if (!charging.value) return
  timer = setInterval(() => {
    charge.value = Math.min(most.value, charge.value + 4)
    if (charge.value < most.value) return
    clearInterval(timer)
    charging.value = false
  }, 2600)
}
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-14 pb-10">
      <section class="w-80 min-[641px]:w-96" aria-label="Car charger">
        <div class="flex items-baseline justify-between">
          <h3 class="text-lg font-semibold text-highlighted">
            Garage charger
          </h3>
          <p class="text-sm text-muted">
            {{ charging ? 'Charging' : 'Plugged in' }}
          </p>
        </div>

        <LiquidPool class="mt-4 w-full" :level="charge / 100" :liquid="liquid" :preset="preset" :seed="seed">
          <div class="flex h-40 w-full flex-col justify-between rounded-3xl bg-default p-5 ring ring-default ring-inset dark:bg-[#1c1c1f]">
            <p class="text-sm font-medium text-toned">
              Battery
            </p>
            <p class="flex items-baseline justify-between text-highlighted">
              <span class="text-4xl font-semibold tracking-tight tabular-nums">{{ charge }}%</span>
              <span class="text-sm font-medium tabular-nums">{{ Math.round(charge * 4.1) }} km</span>
            </p>
          </div>
        </LiquidPool>

        <div class="mt-3 grid grid-cols-2 gap-3" role="radiogroup" aria-label="When to charge">
          <LiquidPool v-for="(p, i) in PLANS" :key="p.value" class="w-full" :filled="plan === p.value" :liquid="liquid" :preset="preset" :seed="seed + i + 1">
            <template #default="{ liquid: wet }">
              <button
                type="button"
                role="radio"
                class="w-full cursor-pointer rounded-2xl bg-default p-4 text-left text-highlighted ring ring-default outline-offset-3 outline-inverted ring-inset focus-visible:outline-2 dark:bg-[#1c1c1f]"
                :aria-checked="plan === p.value"
                @click="plan = p.value"
              >
                <span class="flex items-center justify-between text-sm font-medium">
                  {{ p.label }}
                  <UIcon v-if="wet" name="i-lucide-check" class="size-4" />
                </span>
                <span class="mt-3 block text-xl font-semibold tabular-nums">{{ p.cost }}</span>
                <span class="mt-0.5 block text-xs text-muted">{{ p.ready }}</span>
              </button>
            </template>
          </LiquidPool>
        </div>

        <div class="mt-5 flex items-center justify-between">
          <span id="lpl-limit" class="text-sm text-toned">Stop at 80% to spare the battery</span>
          <LiquidPool :filled="limit" :liquid="liquid" :preset="preset" :seed="seed + 5">
            <button
              type="button"
              role="switch"
              class="relative h-7 w-12 cursor-pointer rounded-full bg-accented outline-offset-3 outline-inverted focus-visible:outline-2"
              :aria-checked="limit"
              aria-labelledby="lpl-limit"
              @click="limit = !limit"
            >
              <span class="absolute top-1 left-1 z-20 size-5 rounded-full bg-white shadow-sm ring-1 shadow-black/40 ring-black/10 transition-[left] duration-300 ease-out motion-reduce:transition-none" :class="limit && 'left-6'" />
            </button>
          </LiquidPool>
        </div>

        <LiquidPool class="mt-5 w-full" :filled="charging" :liquid="liquid" :preset="preset" :seed="seed + 7" @done="started = $event">
          <button
            type="button"
            class="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-inverted font-medium text-inverted outline-offset-3 outline-inverted focus-visible:outline-2"
            :aria-label="charging ? 'Stop charging' : 'Start charging'"
            @click="toggle"
          >
            <UIcon :name="started ? 'i-lucide-square' : 'i-lucide-zap'" class="size-4.5" />
            {{ started ? 'Stop charging' : 'Start charging' }}
          </button>
        </LiquidPool>
      </section>
    </div>

    <div class="flex flex-wrap items-center justify-center gap-x-8 gap-y-4 px-4 pb-8">
      <div class="flex flex-wrap items-center justify-center gap-1" role="group" aria-label="Liquid">
        <button
          v-for="l in LIQUIDS"
          :key="l.name"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="l.label"
          :title="l.label"
          :aria-pressed="liquid === l.name"
          @click="liquid = l.name"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="liquid === l.name && 'outline-2'" :style="{ background: l.swatch }" />
        </button>
      </div>
      <div class="flex items-center gap-2" role="group" aria-label="Preset">
        <UButton
          v-for="p in PRESETS"
          :key="p.value"
          :label="p.label"
          size="sm"
          color="neutral"
          :variant="p.value === preset ? 'solid' : 'outline'"
          :aria-pressed="p.value === preset"
          @click="preset = p.value"
        />
      </div>
      <label class="flex items-center gap-3 text-sm text-muted">
        Level
        <USlider v-model="charge" :min="0" :max="100" size="sm" color="neutral" class="w-32" aria-label="Level" />
      </label>
      <UButton icon="i-lucide-dices" size="sm" color="neutral" variant="ghost" aria-label="Other puddles" @click="seed += 10" />
    </div>
  </div>
</template>
