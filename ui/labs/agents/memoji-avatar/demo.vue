<script setup lang="ts">
import { computed, ref } from 'vue'
import MemojiAvatar from './MemojiAvatar.vue'
import type { MemojiAvatarState } from './types'

const models = import.meta.glob<string>('./models/*.glb', { query: '?url', import: 'default', eager: true })

const STATES: { value: MemojiAvatarState, label: string, dot: string }[] = [
  { value: 'idle', label: 'Idle', dot: 'bg-info' },
  { value: 'thinking', label: 'Thinking', dot: 'bg-violet-400' },
  { value: 'working', label: 'Working', dot: 'bg-success' },
  { value: 'working-hard', label: 'Working hard', dot: 'bg-warning' },
  { value: 'sleeping', label: 'Sleeping', dot: 'bg-accented' },
]

const agents = ref([
  { name: 'Assistant', src: models['./models/default.glb'], state: 'working' as MemojiAvatarState, task: 'Sorting the inbox', heavy: 'Clearing 2,140 emails' },
  { name: 'Builder', src: models['./models/builder.glb'], state: 'working-hard' as MemojiAvatarState, task: 'Fixing a flaky test', heavy: 'Rebuilding the search index' },
  { name: 'Researcher', src: models['./models/researcher.glb'], state: 'thinking' as MemojiAvatarState, task: 'Checking three sources', heavy: 'Reading 48 papers' },
])
const picked = ref(0)
const agent = computed(() => agents.value[picked.value]!)

type Agent = (typeof agents.value)[number]
const status = (a: Agent) => ({ 'idle': 'Ready for something new', 'thinking': 'Working out a plan', 'working': a.task, 'working-hard': a.heavy, 'sleeping': 'Off until 08:00' })[a.state]
</script>

<template>
  <div class="mx-auto grid w-full max-w-4xl items-center gap-x-12 gap-y-8 lg:grid-cols-[19rem_minmax(0,1fr)]">
    <ul class="order-last rounded-3xl bg-default p-2 shadow-xl shadow-black/5 ring ring-default lg:order-first dark:bg-[#1c1c1f] dark:shadow-black/30" aria-label="Agents">
      <li v-for="(a, i) in agents" :key="a.name">
        <button
          type="button"
          class="flex w-full cursor-pointer items-center gap-4 rounded-2xl px-3 py-3 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inverted"
          :class="i === picked ? 'bg-elevated' : 'hover:bg-elevated/50'"
          :aria-pressed="i === picked"
          @click="picked = i"
        >
          <MemojiAvatar v-if="a.src" :src="a.src" :state="a.state" :size="64" :speed="1 + (i - 1) * 0.08" aria-hidden="true" />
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

    <div class="flex min-w-0 flex-col items-center gap-6">
      <MemojiAvatar v-if="agent.src" :src="agent.src" :state="agent.state" size="min(320px, 80vw)" :label="agent.name" />
      <div class="flex flex-wrap justify-center gap-1.5" role="group" aria-label="State">
        <UButton
          v-for="s in STATES"
          :key="s.value"
          :label="s.label"
          size="sm"
          color="neutral"
          :variant="agent.state === s.value ? 'solid' : 'outline'"
          :aria-pressed="agent.state === s.value"
          @click="agent.state = s.value"
        />
      </div>
    </div>
  </div>
</template>
