<script setup lang="ts">
import { computed, ref } from 'vue'
import BotAvatar from './BotAvatar.vue'
import { botAvatarPalette, botAvatarPresets, botAvatarTypes } from './presets'
import { SHAPE_PARTS, SHAPE_PATHS } from './shapes'
import type { BotAvatarFace, BotAvatarProps, BotAvatarShading, BotAvatarState, BotAvatarType } from './types'

interface Agent {
  name: string
  task: string
  type: BotAvatarType
  state: BotAvatarState
  face: BotAvatarFace
  shading: BotAvatarShading
  wear: string
  color?: string
}

const STATES: { value: BotAvatarState, label: string, dot: string }[] = [
  { value: 'default', label: 'Idle', dot: 'bg-info' },
  { value: 'working', label: 'Working', dot: 'bg-success' },
  { value: 'sleeping', label: 'Sleeping', dot: 'bg-accented' },
]
const FACES: { value: BotAvatarFace, label: string }[] = [{ value: 'eyes', label: 'Eyes' }, { value: 'mouth', label: 'Eyes and mouth' }]
const MATERIALS: { value: BotAvatarShading, label: string }[] = [{ value: 'fabric', label: 'Fur' }, { value: 'plastic', label: 'Plastic' }]
const COLORS = ['#ff6b5e', '#ffb454', '#5fcf80', '#3aa9ff', '#a878ff', '#f7f5f2', '#2b2b33']
const WEAR: { value: string, label: string, props: Partial<BotAvatarProps> }[] = [
  { value: 'none', label: 'Nothing on', props: {} },
  { value: 'beret', label: 'Beret', props: { hat: 'beret', accessoryColor: '#b3392f' } },
  { value: 'beanie', label: 'Beanie', props: { hat: 'beanie', accessoryColor: '#d98a2b' } },
  { value: 'party', label: 'Party hat', props: { hat: 'party', accessoryColor: '#e2508f' } },
  { value: 'crown', label: 'Crown', props: { hat: 'crown' } },
  { value: 'round', label: 'Round glasses', props: { glasses: 'round' } },
  { value: 'square', label: 'Square glasses', props: { glasses: 'square' } },
  { value: 'shades', label: 'Sunglasses', props: { glasses: 'shades' } },
  { value: 'headphones', label: 'Headphones', props: { headphones: true } },
  { value: 'bow', label: 'Bow tie', props: { bowTie: true, accessoryColor: '#b3392f' } },
]

const team = ref<Agent[]>([
  { name: 'Juno', task: 'Sorting 214 support emails', type: 'clover', state: 'working', face: 'eyes', shading: 'fabric', wear: 'none' },
  { name: 'Bram', task: 'Rebuilding the search index', type: 'mech', state: 'working', face: 'eyes', shading: 'plastic', wear: 'none' },
  { name: 'Wren', task: 'Transcribing the Monday call', type: 'flower', state: 'working', face: 'mouth', shading: 'fabric', wear: 'headphones' },
  { name: 'Pip', task: 'Checking invoices', type: 'cat', state: 'default', face: 'eyes', shading: 'fabric', wear: 'none' },
  { name: 'Otto', task: 'Watching the backups', type: 'ghost', state: 'sleeping', face: 'eyes', shading: 'fabric', wear: 'none' },
])
const picked = ref(0)
const agent = computed(() => team.value[picked.value]!)

const status = (a: Agent) => ({ working: a.task, default: 'Ready for something new', sleeping: 'Off until 08:00' })[a.state]
const looks = (a: Agent): BotAvatarProps => ({
  type: a.type,
  state: a.state,
  face: a.face,
  shading: a.shading,
  color: a.color,
  ...WEAR.find(w => w.value === a.wear)?.props,
})
</script>

<template>
  <div class="mx-auto grid w-full max-w-4xl items-center gap-x-12 gap-y-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
    <ul class="order-last rounded-3xl bg-default p-2 shadow-xl shadow-black/5 ring ring-default lg:order-first dark:bg-[#1c1c1f] dark:shadow-black/30" aria-label="Team">
      <li v-for="(a, i) in team" :key="a.name">
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-4 rounded-2xl px-3 py-3.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inverted"
          :class="i === picked ? 'bg-elevated' : 'hover:bg-elevated/50'"
          :aria-pressed="i === picked"
          @click="picked = i"
        >
          <!-- Their own pace, so the ones at work do not hop in step -->
          <BotAvatar v-bind="looks(a)" :size="44" :speed="1 + (i % 3 - 1) * 0.12" aria-hidden="true" />
          <span class="min-w-0 flex-1">
            <span class="flex items-center gap-2 text-sm font-medium text-highlighted">
              {{ a.name }}
              <span class="size-1.5 rounded-full" :class="STATES.find(s => s.value === a.state)!.dot" />
            </span>
            <span class="mt-0.5 block truncate text-sm text-muted">{{ status(a) }}</span>
          </span>
        </button>
      </li>
    </ul>

    <div class="flex min-w-0 flex-col items-center">
      <div class="pt-10 pb-6">
        <BotAvatar v-bind="looks(agent)" :size="200" :aria-label="`${agent.name}: ${status(agent)}`" />
      </div>

      <div class="grid w-full max-w-md gap-4">
        <div class="grid grid-cols-9 gap-1" role="group" aria-label="Shape">
          <button
            v-for="t in botAvatarTypes"
            :key="t"
            type="button"
            class="grid aspect-square cursor-pointer place-items-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inverted"
            :class="agent.type === t ? 'bg-inverted text-inverted' : 'text-dimmed hover:bg-elevated hover:text-default'"
            :aria-label="botAvatarPresets[t].label"
            :aria-pressed="agent.type === t"
            @click="agent.type = t"
          >
            <svg viewBox="0 0 100 100" fill="currentColor" class="size-6" aria-hidden="true"><path :d="SHAPE_PATHS[t] + (SHAPE_PARTS[t] ?? '')" /></svg>
          </button>
        </div>

        <div class="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
          <div v-for="group in ([['State', 'state', STATES], ['Material', 'shading', MATERIALS], ['Face', 'face', FACES]] as const)" :key="group[1]" class="flex gap-1.5" role="group" :aria-label="group[0]">
            <UButton
              v-for="o in group[2]"
              :key="o.value"
              :label="o.label"
              size="sm"
              color="neutral"
              :variant="agent[group[1]] === o.value ? 'solid' : 'outline'"
              :aria-pressed="agent[group[1]] === o.value"
              @click="Object.assign(agent, { [group[1]]: o.value })"
            />
          </div>
          <USelect v-model="agent.wear" :items="WEAR" size="sm" class="w-36" aria-label="Wearing" />
        </div>

        <div class="flex items-center justify-center gap-1" role="group" aria-label="Colour">
          <button
            v-for="c in [undefined, ...COLORS]"
            :key="c ?? 'own'"
            type="button"
            class="grid size-7 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-inverted"
            :aria-label="c ?? 'The shape\'s own colour'"
            :aria-pressed="agent.color === c"
            @click="agent.color = c"
          >
            <span class="grid size-4.5 place-items-center rounded-full ring ring-black/10 outline-offset-2 outline-inverted ring-inset dark:ring-white/15" :class="agent.color === c && 'outline-2'" :style="{ background: c ?? botAvatarPalette[agent.type] }">
              <span v-if="!c" class="size-1.5 rounded-full bg-white shadow-sm" />
            </span>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
