<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { useTicker } from '../../../motion'
import AgentCrew from './AgentCrew.vue'
import type { CrewHelper } from './crew'

/** Seconds of the job per real second */
const SPEED = 9
const END = 189
/** Seconds of the job the finished card waits before the demo starts over */
const REST = 45
const MOMENTS = 60

interface Part { until: number, icon: string, text: string }
interface Plan extends Pick<CrewHelper, 'id' | 'name' | 'icon' | 'task'> {
  from: number
  parts: Part[]
  said: { at: number, from: string, text: string }[]
  /** Squares per moment */
  work: string
}
const PLAN: Plan[] = [
  {
    id: 'gpt',
    name: 'GPT',
    icon: 'i-simple-icons-openai',
    task: 'Redirect map',
    from: 0,
    parts: [
      { until: 28, icon: 'i-simple-icons-github', text: 'Reading sitemap.ts' },
      { until: 54, icon: 'i-simple-icons-vercel', text: 'Listing the old addresses' },
      { until: 77, icon: 'i-simple-icons-github', text: 'Writing the redirects' },
      { until: 104, icon: 'i-simple-icons-github', text: 'Trying 312 links' },
    ],
    said: [
      { at: 0, from: 'Claude', text: 'Keep every old link alive, please.' },
      { at: 104, from: 'GPT', text: 'All 312 links land on a page.' },
    ],
    work: '032332221123333211123432222111143211',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    icon: 'i-logos-google-gemini-icon',
    task: 'Page templates',
    from: 0,
    parts: [
      { until: 57, icon: 'i-logos-figma', text: 'Reading the page designs' },
      { until: 97, icon: 'i-simple-icons-github', text: 'Building article.vue' },
      { until: 140, icon: 'i-logos-figma', text: 'Matching the side menu' },
    ],
    said: [
      { at: 0, from: 'Gemini', text: 'Does the menu stay open on phones?' },
      { at: 60, from: 'Claude', text: 'Close it after a tap on phones.' },
    ],
    work: '00011221222110112221110112221111111121100110111',
  },
  {
    id: 'mistral',
    name: 'Mistral',
    icon: 'i-logos-mistral-ai-icon',
    task: 'Copy the articles',
    from: 105,
    parts: [
      { until: 126, icon: 'i-logos-postgresql', text: 'Counting old articles' },
      { until: 147, icon: 'i-logos-notion-icon', text: 'Copying 640 articles' },
      { until: 168, icon: 'i-logos-postgresql', text: 'Moving the pictures' },
      { until: END, icon: 'i-logos-notion-icon', text: 'Comparing the word counts' },
    ],
    said: [
      { at: 0, from: 'Claude', text: 'Start when the redirects are in.' },
      { at: END, from: 'Mistral', text: 'All 640 articles match.' },
    ],
    work: '000000000000000000000000000000000001211223212111232111121123',
  },
]
const LEAD = [
  { until: 104, doing: 'Moving the docs over' },
  { until: 140, doing: 'Checking the redirects' },
  { until: END, doing: 'Reviewing the templates' },
]

const root = useTemplateRef<HTMLElement>('root')
const clock = ref(62)
useTicker(root, (dt) => {
  clock.value = clock.value > END + REST ? 0 : clock.value + (dt / 1000) * SPEED
}, { fps: 12 })

const time = computed(() => Math.min(END, clock.value))
const second = computed(() => Math.floor(time.value))
const lead = computed(() => ({
  name: 'Claude',
  icon: 'i-logos-claude-icon',
  doing: LEAD.find(l => time.value < l.until)?.doing ?? 'The docs have moved',
}))
const helpers = computed(() => PLAN.map((h): CrewHelper => {
  const t = time.value
  const i = h.parts.findIndex(x => t < x.until)
  const part = h.parts[i]
  const start = i > 0 ? h.parts[i - 1]!.until : h.from
  return {
    id: h.id,
    name: h.name,
    icon: h.icon,
    task: h.task,
    steps: h.parts.length,
    done: part ? i + Math.max(0, (t - start) / (part.until - start)) : h.parts.length,
    action: part,
    waitsFor: t < h.from ? 'GPT' : undefined,
    message: h.said.filter(m => t >= m.at).at(-1),
  }
}))
const stats = computed(() => [
  `${Math.floor(second.value / 60)}:${String(second.value % 60).padStart(2, '0')}`,
  `$${(0.58 * (1 - (1 - second.value / END) ** 1.6)).toFixed(2)}`,
])
const moment = computed(() => Math.floor((time.value / END) * MOMENTS))
const activity = computed(() => Array.from({ length: moment.value }, (_, i) => Object.fromEntries(PLAN.map(h => [h.id, Number(h.work[i] ?? 0)]))))
</script>

<template>
  <div ref="root" class="flex w-full justify-center">
    <AgentCrew :lead="lead" :helpers="helpers" :stats="stats" :activity="activity" :moments="MOMENTS" :on-run-again="() => { clock = 0 }" />
  </div>
</template>
