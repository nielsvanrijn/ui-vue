<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import AgentTaskCard from './AgentTaskCard.vue'
import type { CardIcon, TaskActivity, TaskAgent, TaskSubtask } from './task-card'

const CLAUDE: CardIcon = 'i-logos-claude-icon'
const OPENAI: CardIcon = 'i-simple-icons-openai'
const GEMINI: CardIcon = { icon: 'i-simple-icons-googlegemini', color: '#2b6bff' }

const agents: TaskAgent[] = [
  { id: 'claude', name: 'Claude', logo: CLAUDE },
  { id: 'codex', name: 'Codex', logo: OPENAI },
  { id: 'gemini', name: 'Gemini', logo: GEMINI },
]

interface Step { id: string, label: string, agent: string, activity: TaskActivity[], retries?: { at: number, reason: string, line: string }[] }

const STEPS: Step[] = [
  { id: 'interviews', label: 'Sum up the user interviews', agent: 'gemini', activity: [{ text: 'Reading 12 transcripts', icon: GEMINI }, 'Grouping the drop-off points', 'Noting the top requests'] },
  {
    id: 'copy',
    label: 'Write the welcome copy',
    agent: 'claude',
    activity: [{ text: 'Drafting four steps', icon: CLAUDE }],
    retries: [
      { at: 0.36, reason: 'Reading level', line: 'Reads too formal – writing it again' },
      { at: 0.72, reason: 'Reading level', line: 'Still too long – trying again' },
    ],
  },
  { id: 'build', label: 'Build the setup steps', agent: 'codex', activity: [{ text: 'Scaffolding the step cards', icon: OPENAI }, 'Wiring the skip and back buttons', 'Running the type check'] },
  { id: 'a11y', label: 'Check it with a keyboard', agent: 'claude', activity: [{ text: 'Tabbing through every step', icon: CLAUDE }, 'Checking contrast and focus', 'Testing at 200% zoom'] },
]
const EACH = 4.8
const TOTAL = STEPS.length * EACH
const REST = 4

const clock = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  const start = performance.now()
  timer = setInterval(() => (clock.value = ((performance.now() - start) / 1000) % (TOTAL + REST)), 200)
})
onBeforeUnmount(() => clearInterval(timer))

const subtasks = computed<TaskSubtask[]>(() => STEPS.map((s, i) => {
  const at = clock.value / EACH - i
  const failed = (s.retries ?? []).filter(r => at >= r.at)
  const last = failed.at(-1)
  return {
    id: s.id,
    label: s.label,
    agent: s.agent,
    done: at >= 1,
    working: clock.value > 0 && at >= 0 && at < 1,
    progress: Math.min(1, Math.max(0, at)),
    activity: last ? [last.line] : s.activity,
    retry: last?.reason,
    retries: failed.length || undefined,
  }
}))

const menu = [
  { id: 'link', label: 'Copy link' },
  { id: 'duplicate', label: 'Duplicate' },
  { id: 'archive', label: 'Archive', danger: true },
]
</script>

<template>
  <div class="mx-auto min-h-[440px] w-full max-w-[392px] px-4 pt-7 sm:min-h-[430px] sm:pt-12">
    <AgentTaskCard
      title="Onboarding Flow"
      :agents="agents"
      :subtasks="subtasks"
      priority="urgent"
      status="in-progress"
      :runtime="Math.min(TOTAL, clock)"
      :menu="menu"
      default-open
    />
  </div>
</template>
