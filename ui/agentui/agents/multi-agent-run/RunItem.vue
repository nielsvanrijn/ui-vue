<script setup lang="ts">
import { computed } from 'vue'
import GlintText from '../_shared/GlintText.vue'
import RunAvatar from './RunAvatar.vue'
import { plural, type AgentRun, type RunAgent, type RunState } from './run'

// One lead with its subagents. Apart from the card, whose clock and numbers change many times a second
const props = defineProps<{
  run: AgentRun
  state: RunState
  folded: boolean
  /** Ids of what doesn't animate in */
  still: Set<string>
  listId: string
}>()
const emit = defineEmits<{ toggle: [] }>()

const running = computed(() => props.state === 'running')
const atWork = computed(() => (running.value ? props.run.agents.filter(a => a.state === 'working').length : 0))
const statusOf = (a: RunAgent) => (a.state === 'working' && !running.value ? (props.state === 'done' ? 'done' : 'stopped') : a.state ?? 'queued')
const SPOKEN = { queued: 'queued', working: 'at work', done: 'done', stopped: 'stopped' }
const spoken = (a: RunAgent) => `${a.name}, ${SPOKEN[statusOf(a)]}${a.task ? `: ${a.task}` : ''}`
const result = computed(() => (props.run.result && props.run.agents.length && props.run.agents.every(a => a.state === 'done') ? props.run.result : undefined))
</script>

<template>
  <li class="mar-run" :data-still="still.has(run.id) || undefined">
    <div class="mar-clip">
      <button
        type="button"
        class="mar-lead"
        :aria-expanded="run.agents.length ? !folded : undefined"
        :aria-controls="run.agents.length ? listId : undefined"
        :aria-disabled="!run.agents.length || undefined"
        @click="emit('toggle')"
      >
        <RunAvatar :agent="run.lead" :size="24" />
        <span class="mar-about">
          <span class="mar-title mar-cut" dir="auto" :title="run.title">{{ run.title }}</span>
          <span class="mar-sub mar-second">
            <span v-if="result" key="result" class="mar-cut mar-swap" dir="auto" :title="result">{{ result }}</span>
            <span v-else-if="run.agents.length" key="leads" class="mar-cut mar-swap" dir="auto"><bdi>{{ run.lead.name }}</bdi> leads {{ plural(run.agents.length, 'subagent') }}</span>
            <span v-else key="plans" class="mar-cut" dir="auto"><bdi>{{ run.lead.name }}</bdi> {{ running ? 'plans the work' : 'has no subagents' }}</span>
            <span v-if="atWork" class="mar-tag mar-mini" data-blue dir="ltr">{{ atWork }} at work</span>
          </span>
        </span>
        <svg v-if="run.agents.length" class="mar-chevron" :data-folded="folded || undefined" viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3.8 5.5 7 8.7l3.2-3.2" />
        </svg>
      </button>
      <div v-if="run.agents.length" :id="listId" class="mar-subs" :data-folded="folded || undefined" :inert="folded">
        <ul class="mar-clip mar-agents" :aria-label="`Subagents of ${run.lead.name}`">
          <li
            v-for="(a, i) in run.agents"
            :key="a.id"
            class="mar-agent"
            :data-state="statusOf(a)"
            :data-still="still.has(`${run.id}/${a.id}`) || undefined"
            :style="{ '--mar-delay': `${Math.min(i, 12) * 45}ms` }"
          >
            <span class="mar-sr">{{ spoken(a) }}</span>
            <i class="mar-wire" aria-hidden="true" />
            <span class="mar-row" aria-hidden="true">
              <RunAvatar :agent="a" :size="20" />
              <span class="mar-name" dir="auto" :title="a.name">{{ a.name }}</span>
              <span class="mar-task mar-cut" dir="auto" :title="a.task"><GlintText v-if="statusOf(a) === 'working'">{{ a.task }}</GlintText><span v-else>{{ a.task }}</span></span>
              <span :key="statusOf(a)" class="mar-status">
                <svg viewBox="0 0 16 16">
                  <circle v-if="statusOf(a) === 'queued'" class="mar-dashed" cx="8" cy="8" r="6" pathLength="36" stroke-dasharray="1.6 1.4" />
                  <circle v-else-if="statusOf(a) === 'working'" class="mar-track" cx="8" cy="8" r="5.75" />
                  <template v-else>
                    <circle class="mar-disc" cx="8" cy="8" r="7" />
                    <path v-if="statusOf(a) === 'done'" class="mar-check" d="M5.3 8.3l1.9 1.9 3.5-3.9" />
                    <rect v-else class="mar-square" x="5.6" y="5.6" width="4.8" height="4.8" rx="1" />
                  </template>
                </svg>
                <svg v-if="statusOf(a) === 'working'" class="mar-turn" viewBox="0 0 16 16"><circle class="mar-arc" cx="8" cy="8" r="5.75" pathLength="100" stroke-dasharray="28 72" /></svg>
              </span>
            </span>
          </li>
        </ul>
      </div>
    </div>
  </li>
</template>
