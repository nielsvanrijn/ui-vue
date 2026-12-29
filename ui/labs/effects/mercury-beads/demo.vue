<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import MercuryBeads from './MercuryBeads.vue'
import { LIQUIDS, type LiquidName } from './liquids'
import type { MercuryBeadsPreset } from './useMercuryBeads'

const PRESETS: { value: MercuryBeadsPreset, label: string }[] = [
  { value: 'calm', label: 'Calm' },
  { value: 'light', label: 'Light' },
  { value: 'grand', label: 'Grand' },
]
const OWN: { label: string, color?: string, colors?: string[], dot: string }[] = [
  { label: 'Primary colour', color: 'var(--ui-primary)', dot: 'var(--ui-primary)' },
  { label: 'Two colours of your own', colors: ['#7de8ff', '#ff5fa8'], dot: 'linear-gradient(160deg, #7de8ff 30%, #ff5fa8 70%)' },
]
const BERTHS = [
  { name: 'Upper berth', price: 89 },
  { name: 'Lower berth', price: 104 },
]

const liquid = ref<LiquidName>('mercury')
const own = ref<number>()
const preset = ref<MercuryBeadsPreset>('calm')
const paint = computed(() => ({ liquid: liquid.value, color: undefined, colors: undefined, ...(own.value === undefined ? {} : { color: OWN[own.value]!.color, colors: OWN[own.value]!.colors }) }))

const back = ref(false)
const berth = ref(0)
const booked = ref(false)
const from = computed(() => back.value ? 'Vienna' : 'Zurich')
const to = computed(() => back.value ? 'Zurich' : 'Vienna')

const book = useTemplateRef<InstanceType<typeof MercuryBeads>>('book')
const swap = useTemplateRef<InstanceType<typeof MercuryBeads>>('swap')
// An array, as it sits in a v-for
const chosen = useTemplateRef<InstanceType<typeof MercuryBeads>[]>('chosen')

function pick(name: LiquidName) {
  own.value = undefined
  liquid.value = name
}

function play(next: MercuryBeadsPreset) {
  preset.value = next
  book.value?.trigger(undefined, { preset: next })
}

function gather() {
  for (const one of [swap.value, ...chosen.value ?? [], book.value]) one?.gather({ preset: preset.value })
}
</script>

<template>
  <div class="stage-bleed flex min-h-(--stage-h-p) flex-col min-[641px]:min-h-(--stage-h)">
    <div class="flex flex-1 items-center justify-center px-4 pt-14 pb-10">
      <section class="w-80 min-[641px]:w-100" aria-label="Night train">
        <p class="text-sm text-muted">
          Night train, Friday 21:40
        </p>
        <div class="mt-3 flex items-center justify-between gap-4">
          <div>
            <h3 class="text-2xl font-semibold tracking-tight text-highlighted">
              {{ from }}
            </h3>
            <p class="mt-0.5 text-2xl font-semibold tracking-tight text-muted">
              {{ to }}
            </p>
          </div>
          <MercuryBeads ref="swap" v-bind="paint" preset="light" :seed="7">
            <button type="button" class="grid size-13 cursor-pointer place-items-center rounded-full" aria-label="Swap direction" @click="back = !back">
              <UIcon name="i-lucide-arrow-up-down" class="size-5" />
            </button>
          </MercuryBeads>
        </div>

        <div class="mt-9 grid grid-cols-2 gap-4" role="group" aria-label="Berth">
          <template v-for="(b, i) in BERTHS" :key="b.name">
            <MercuryBeads v-if="i === berth" ref="chosen" v-bind="paint" :preset="preset" :seed="21 + i" class="w-full">
              <button type="button" aria-pressed="true" class="w-full cursor-pointer rounded-2xl px-4 py-3.5 text-left">
                <span class="block text-sm font-medium">{{ b.name }}</span>
                <span class="mt-0.5 block text-sm tabular-nums">€{{ b.price }}</span>
              </button>
            </MercuryBeads>
            <button v-else type="button" aria-pressed="false" class="w-full cursor-pointer rounded-2xl px-4 py-3.5 text-left ring ring-accented outline-offset-3 outline-inverted ring-inset hover:bg-elevated/50 focus-visible:outline-2" @click="berth = i">
              <span class="block text-sm font-medium text-highlighted">{{ b.name }}</span>
              <span class="mt-0.5 block text-sm text-muted tabular-nums">€{{ b.price }}</span>
            </button>
          </template>
        </div>

        <MercuryBeads ref="book" v-bind="paint" :preset="preset" :seed="4" class="mt-9 w-full">
          <button type="button" class="inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-full text-base font-semibold" :aria-pressed="booked" @click="booked = !booked">
            <UIcon :name="booked ? 'i-lucide-check' : 'i-lucide-moon'" class="size-5" />
            {{ booked ? 'Berth reserved' : 'Reserve berth' }}
          </button>
        </MercuryBeads>
        <p class="mt-7 text-center text-sm text-muted">
          Breakfast included. Free to cancel until Thursday.
        </p>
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
          :aria-pressed="own === undefined && liquid === l.name"
          @click="pick(l.name)"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="own === undefined && liquid === l.name && 'outline-2'" :style="{ background: l.swatch }" />
        </button>
        <span class="mx-1 h-4 w-px bg-accented max-[640px]:hidden" />
        <button
          v-for="(o, i) in OWN"
          :key="o.label"
          type="button"
          class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
          :aria-label="o.label"
          :title="o.label"
          :aria-pressed="own === i"
          @click="own = i"
        >
          <span class="size-4.5 rounded-full outline-offset-2 outline-inverted" :class="own === i && 'outline-2'" :style="{ background: o.dot }" />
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
          @click="play(p.value)"
        />
      </div>
      <UButton label="Gather" icon="i-lucide-shrink" size="sm" color="neutral" variant="ghost" @click="gather" />
    </div>
  </div>
</template>
