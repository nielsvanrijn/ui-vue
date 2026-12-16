<script setup lang="ts">
import { markRaw, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import DeepResearchProgress, { type ResearchSection, type ResearchSource } from './DeepResearchProgress.vue'
import { PdfLogo } from './logos'

type Src = ResearchSource & { gain?: number, skip?: boolean }

const startSources = (): Src[] => [
  { id: 'stripe', title: 'Billing for AI products', domain: 'stripe.com', logo: 'i-selfhst-stripe', full: true, status: 'read', sections: ['s1', 's4'],
    quote: 'Most AI products now pair a platform fee with metered usage billed in credits.', mark: 'metered usage' },
  { id: 'github', title: 'Premium requests in Copilot', domain: 'github.blog', logo: 'i-simple-icons-github', status: 'read', sections: ['s1', 's2'],
    quote: 'Every plan includes a monthly allowance of premium requests.', mark: 'monthly allowance' },
  { id: 'figma', title: 'AI credits on every plan', domain: 'figma.com', logo: 'i-logos-figma', status: 'read', sections: ['s1'],
    quote: 'Each seat comes with AI credits that reset every month.', mark: 'AI credits' },
  { id: 'vercel', title: 'v0 moves to credits', domain: 'vercel.com', logo: 'i-simple-icons-vercel', status: 'read', sections: ['s1'],
    quote: 'Messages are replaced by credits that scale with the size of each generation.', mark: 'credits' },
  { id: 'salesforce', title: 'Agentforce pricing', domain: 'salesforce.com', logo: 'i-logos-salesforce', status: 'queued', sections: ['s2', 's3'], gain: 170,
    quote: 'Flex Credits are consumed per action an agent takes.', mark: 'per action' },
  { id: 'hubspot', title: 'Breeze agents and credits', domain: 'hubspot.com', logo: 'i-simple-icons-hubspot', color: '#FF7A59', status: 'queued', sections: ['s2'], gain: 140,
    quote: 'Breeze agents draw from a shared pool of HubSpot credits.', mark: 'shared pool' },
  { id: 'notion', title: 'Notion AI in Business', domain: 'notion.com', logo: 'i-simple-icons-notion', status: 'queued', sections: ['s2'], gain: 110,
    quote: 'Notion AI is now included in the Business plan.', mark: 'included' },
  { id: 'linear', title: 'Agents in Linear', domain: 'linear.app', logo: 'i-simple-icons-linear', color: '#5E6AD2', status: 'queued', sections: ['s2'], gain: 100,
    quote: 'Agents are free to install – you pay for the work they do.', mark: 'free to install' },
  { id: 'medium', title: '10 pricing hacks for AI', domain: 'medium.com', color: '#000', status: 'queued', sections: ['s3'], skip: true },
  { id: 'intercom', title: 'Fin\'s price per resolution', domain: 'intercom.com', logo: 'i-simple-icons-intercom', color: '#1F8DED', full: true, status: 'queued', sections: ['s3'], gain: 160,
    quote: 'Fin costs $0.99 per resolution – you only pay when it resolves the conversation.', mark: '$0.99 per resolution' },
  { id: 'gartner', title: 'Agentic pricing report 2026', domain: 'gartner.com · PDF', logo: markRaw(PdfLogo), full: true, status: 'queued', sections: ['s3', 's5'], gain: 190,
    quote: 'Fewer than one in ten vendors price on outcomes today.', mark: 'one in ten' },
  { id: 'openai', title: 'API pricing', domain: 'openai.com', logo: 'i-simple-icons-openai', status: 'queued', sections: ['s4'], gain: 120,
    quote: 'Cached input tokens are billed at a tenth of the regular price.', mark: 'a tenth' },
  { id: 'claude', title: 'Claude pricing', domain: 'claude.com', logo: 'i-logos-claude-icon', status: 'queued', sections: ['s4'], gain: 130,
    quote: 'Batch requests cost half as much as standard ones.', mark: 'half' },
  { id: 'gemini', title: 'Gemini API pricing', domain: 'ai.google.dev', logo: 'i-simple-icons-googlegemini', color: '#3186FF', status: 'queued', sections: ['s4'], gain: 110,
    quote: 'Flash models trade a little quality for a much lower price per token.', mark: 'lower price per token' },
  { id: 'yc', title: 'Pricing AI agents like labor', domain: 'ycombinator.com', logo: 'i-simple-icons-ycombinator', color: '#F26522', full: true, status: 'queued', sections: ['s5'], gain: 240,
    quote: 'Charge for the job the agent replaces, not the tokens it burns.', mark: 'the job' },
]

const SUMMARY: Record<string, string> = {
  s1: 'Seats give way to included credits plus usage',
  s2: 'Agents bundled into business plans, credits on top',
  s3: 'Per resolved task, still rare but growing',
  s4: 'Caching and batching keep model costs in check',
  s5: 'A base fee, credits included, outcomes on top',
}
const startSections = (): ResearchSection[] => [
  { id: 's1', title: 'Pricing models in use', status: 'writing', words: 580, cites: ['stripe', 'github', 'figma', 'vercel'] },
  { id: 's2', title: 'What the big platforms charge', status: 'queued', cites: ['github'] },
  { id: 's3', title: 'Paying per outcome', status: 'queued', cites: [] },
  { id: 's4', title: 'Model costs and margins', status: 'queued', cites: ['stripe'] },
  { id: 's5', title: 'What to recommend', status: 'queued', cites: [] },
]

// The search turns up six sources first, the rest a moment later
const sources = ref(startSources().slice(0, 6))
const sections = ref(startSections())
const elapsed = ref(74)
const status = ref<'running' | 'done' | 'stopped'>('running')

const pending = (secId: string) => sources.value.some(s => (s.status === 'queued' || s.status === 'reading') && !s.skip && s.sections?.includes(secId))

let timer: ReturnType<typeof setTimeout> | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined
const after = (ms: number, fn: () => void) => {
  timer = setTimeout(() => status.value === 'running' && fn(), ms)
}

function finish(id: string) {
  const sec = sections.value.find(x => x.id === id)
  if (sec) {
    sec.status = 'done'
    sec.summary = SUMMARY[id]
  }
}

// Start reading the next source, skipping the ones not worth it on the way
function next() {
  const n = sources.value.find(s => s.status === 'queued')
  if (!n) {
    after(640, () => (status.value = 'done'))
    return
  }
  if (n.skip) {
    n.status = 'skipped'
    after(350, next)
    return
  }
  const sec = sections.value.find(x => n.sections?.includes(x.id) && x.status !== 'done')
  if (sec && sec.status === 'queued' && !sections.value.some(x => x.status === 'writing')) sec.status = 'writing'
  n.status = 'reading'
  after(1700, () => read(n.id))
}

// The source is read: its words and citations land, then the section closes once nothing feeds it any more
function read(id: string) {
  const r = sources.value.find(s => s.id === id)
  if (!r) return
  r.status = 'read'
  const open = sections.value.filter(sec => r.sections?.includes(sec.id) && sec.status !== 'done')
  open.forEach(sec => (sec.cites = [...(sec.cites ?? []), r.id]))
  const into = open[0]
  if (into) into.words = (into.words ?? 0) + (r.gain ?? 0)
  const w = sections.value.find(sec => sec.status === 'writing')
  if (w && !pending(w.id)) {
    after(650, () => {
      finish(w.id)
      const n = sources.value.find(s => s.status === 'queued')
      after(n?.skip ? 690 : 350, next)
    })
  }
  else after(380, next)
}

function start() {
  clearTimeout(timer)
  clearInterval(clockTimer)
  sources.value = startSources().slice(0, 6)
  sections.value = startSections()
  elapsed.value = 74
  status.value = 'running'
  after(300, () => {
    finish('s1')
    after(640, () => {
      sources.value.push(...startSources().slice(6))
      after(400, next)
    })
  })
  setTimeout(() => {
    clockTimer = setInterval(() => status.value === 'running' && elapsed.value++, 1000)
    if (status.value === 'running') elapsed.value++
  }, 620)
}

watch(status, (s) => {
  if (s === 'done') timer = setTimeout(start, 5220)
})

onMounted(start)
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearInterval(clockTimer)
})

function deeper(id: string) {
  const sec = sections.value.find(s => s.id === id)
  if (sec) sec.deeper = !sec.deeper
}
</script>

<template>
  <div class="mx-auto grid w-full max-w-[756px] gap-3 py-8">
    <DeepResearchProgress
      question="How are SaaS companies pricing AI agents in 2026?"
      :agent="{ id: 'research', name: 'Research agent', model: 'Claude Opus 5.5', logo: 'i-logos-claude-icon' }"
      :sources="sources"
      :sections="sections"
      :elapsed="elapsed"
      :status="status"
      :on-stop="() => (status = 'stopped')"
      :on-deeper="deeper"
      :on-open="start"
    />
    <div class="flex h-8 justify-center">
      <UButton v-if="status === 'stopped'" label="Start over" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="sm" @click="start" />
    </div>
  </div>
</template>
