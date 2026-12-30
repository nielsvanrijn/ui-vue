<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useTicker } from '../../../motion'
import MultiAgentRun from './MultiAgentRun.vue'
import type { AgentRun, RunIcon, RunState } from './run'

const LOGOS: Record<string, { name: string, logo: RunIcon }> = {
  claude: { name: 'Claude', logo: 'i-logos-claude-icon' },
  chatgpt: { name: 'ChatGPT', logo: 'i-simple-icons-openai' },
  gemini: { name: 'Gemini', logo: { icon: 'i-simple-icons-googlegemini', color: '#2b6bff' } },
  cursor: { name: 'Cursor', logo: 'i-simple-icons-cursor' },
  grok: { name: 'Grok', logo: { icon: 'i-selfhst-grok', class: 'dark:invert' } },
  perplexity: { name: 'Perplexity', logo: { icon: 'i-simple-icons-perplexity', color: '#1fb8cd' } },
  mistral: { name: 'Mistral', logo: { icon: 'i-simple-icons-mistralai', color: '#fa520f' } },
}
const who = (id: string) => ({ id, ...LOGOS[id]! })

/** When a lead arrives and its subagents are handed out, start and finish, in seconds */
interface Part { id: string, title: string, lead: string, at: number, split: number, result: string, agents: [id: string, task: string, start: number, end: number][] }
const PARTS: Part[] = [
  { id: 'docs', title: 'Docs refresh', lead: 'claude', at: 0.5, split: 1.1, result: '14 pages updated, links checked', agents: [['grok', 'Find outdated pages', 1.5, 3.9], ['chatgpt', 'Rewrite the quick start', 1.8, 5.2], ['cursor', 'Fix the code samples', 2.6, 5.9], ['gemini', 'Redraw the diagrams', 3, 6.6]] },
  { id: 'notes', title: 'Release notes', lead: 'chatgpt', at: 1.8, split: 2.5, result: 'Notes in English and Dutch', agents: [['claude', 'Sum up 62 commits', 2.9, 5.6], ['perplexity', 'Look up the issues', 3.2, 6.1], ['mistral', 'Translate to Dutch', 3.6, 7.2]] },
  { id: 'clip', title: 'Demo clip', lead: 'gemini', at: 3.4, split: 4, result: '40 second clip, captions added', agents: [['grok', 'Pick the best moments', 4.5, 7.4], ['claude', 'Write the captions', 4.9, 8.1], ['cursor', 'Render the clip', 5.4, 9]] },
  { id: 'tests', title: 'Flaky tests', lead: 'cursor', at: 5, split: 5.6, result: '7 tests fixed, 1 left for you', agents: [['claude', 'Reproduce the failures', 6, 9.6], ['chatgpt', 'Fix the date checks', 6.6, 10.8], ['gemini', 'Compare the screenshots', 7, 11.4], ['grok', 'Read the CI logs', 7.3, 10.2]] },
  { id: 'forum', title: 'Forum replies', lead: 'grok', at: 6.6, split: 7.2, result: '18 answers ready to post', agents: [['perplexity', 'Collect open questions', 7.7, 10.4], ['chatgpt', 'Draft the answers', 8.1, 12], ['gemini', 'Add screenshots', 8.6, 13.1]] },
]
const END = 13.1
const REST = 4500

const clock = ref(0)
const state = ref<RunState>('running')
const startedAt = ref<number>()
const endedAt = ref<number>()
const host = ref<HTMLElement>()
let again: ReturnType<typeof setTimeout> | undefined

function halt(at: number, how: RunState) {
  clock.value = at
  endedAt.value = startedAt.value! + at * 1000
  state.value = how
}
function start() {
  clearTimeout(again)
  clock.value = 0
  state.value = 'running'
  startedAt.value = Date.now()
  endedAt.value = undefined
}
useTicker(host, () => {
  clock.value = (Date.now() - startedAt.value!) / 1000
  if (clock.value < END) return
  halt(END, 'done')
  again = setTimeout(start, REST)
}, { fps: 10, active: () => startedAt.value != null && endedAt.value == null })
const stop = () => halt(clock.value, 'stopped')
onMounted(start)
onBeforeUnmount(() => clearTimeout(again))

// The agents only change at these moments; in between just the clock and the tokens run on
const BEATS = [...new Set(PARTS.flatMap(p => [p.at, p.split, ...p.agents.flatMap(a => [a[2], a[3]])]))].sort((a, b) => a - b)
const beat = computed(() => BEATS.findLast(b => b <= clock.value) ?? 0)
const runs = computed<AgentRun[]>(() => PARTS.filter(p => beat.value >= p.at).map(p => ({
  id: p.id,
  title: p.title,
  lead: who(p.lead),
  result: p.result,
  agents: beat.value < p.split
    ? []
    : p.agents.map(([id, task, from, to]) => ({ ...who(id), task, state: beat.value >= to ? 'done' as const : beat.value >= from ? 'working' as const : 'queued' as const })),
})))
const stats = computed(() => [{ label: 'Tokens', icon: 'i-lucide-coins', value: `${(clock.value * 3.4).toFixed(1)}k` }])
</script>

<template>
  <div ref="host" class="mx-auto w-full max-w-[380px]">
    <MultiAgentRun
      title="Autumn release"
      :runs="runs"
      :state="state"
      :started-at="startedAt"
      :ended-at="endedAt"
      :stats="stats"
      @stop="stop"
      @restart="start"
    />
  </div>
</template>
