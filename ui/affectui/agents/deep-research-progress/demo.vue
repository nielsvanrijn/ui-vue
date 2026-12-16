<script setup lang="ts">
import { markRaw, onBeforeUnmount, onMounted, ref } from 'vue'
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
  { id: 'medium', title: '10 pricing hacks for AI', domain: 'medium.com', color: '#4b4b4b', status: 'queued', sections: ['s3'], skip: true },
  { id: 'intercom', title: 'Fin\'s price per resolution', domain: 'intercom.com', logo: 'i-simple-icons-intercom', color: '#1F8DED', full: true, status: 'queued', sections: ['s3'], gain: 160,
    quote: 'Fin costs $0.99 per resolution – you only pay when it resolves the conversation.', mark: '$0.99 per resolution' },
  { id: 'gartner', title: 'Agentic pricing report 2026', domain: 'gartner.com · PDF', logo: markRaw(PdfLogo), full: true, status: 'queued', sections: ['s3', 's5'], gain: 190,
    quote: 'Fewer than one in ten vendors price on outcomes today.', mark: 'one in ten' },
  { id: 'openai', title: 'API pricing', domain: 'openai.com', logo: 'i-simple-icons-openai', status: 'queued', sections: ['s4'], gain: 120,
    quote: 'Cached input tokens are billed at a tenth of the regular price.', mark: 'a tenth' },
  { id: 'claude', title: 'Claude pricing', domain: 'claude.com', logo: 'i-logos-claude-icon', status: 'queued', sections: ['s4'], gain: 130,
    quote: 'Batch requests cost half as much as standard ones.', mark: 'half' },
  { id: 'gemini', title: 'Gemini API pricing', domain: 'ai.google.dev', logo: 'i-logos-google-gemini-icon', status: 'queued', sections: ['s4'], gain: 110,
    quote: 'Flash models trade a little quality for a much lower price per token.', mark: 'lower price per token' },
  { id: 'yc', title: 'Pricing AI agents like labor', domain: 'ycombinator.com', color: '#F26522', status: 'queued', sections: ['s5'], gain: 240,
    quote: 'Charge for the job the agent replaces, not the tokens it burns.', mark: 'the job' },
]

const SUMMARY: Record<string, string> = {
  s2: 'Agents bundled into business plans, credits on top',
  s3: 'Per resolved task, still rare but growing',
  s4: 'Caching and batching keep model costs in check',
  s5: 'Start with credits, add outcomes where they are countable',
}
const startSections = (): ResearchSection[] => [
  { id: 's1', title: 'Pricing models in use', status: 'done', words: 580, cites: ['stripe', 'github', 'figma', 'vercel'], summary: 'Seats give way to included credits plus usage' },
  { id: 's2', title: 'What the big platforms charge', status: 'queued', cites: ['github'] },
  { id: 's3', title: 'Paying per outcome', status: 'queued', cites: [] },
  { id: 's4', title: 'Model costs and margins', status: 'queued', cites: ['stripe'] },
  { id: 's5', title: 'What to recommend', status: 'queued', cites: [] },
]

const sources = ref(startSources())
const sections = ref(startSections())
const elapsed = ref(74)
const status = ref<'running' | 'done' | 'stopped'>('running')

const pending = (secId: string) => sources.value.some(s => (s.status === 'queued' || s.status === 'reading') && !s.skip && s.sections?.includes(secId))

// One beat of the run: finish the source being read, close a section once its sources are in, start the next source
function beat() {
  const r = sources.value.find(s => s.status === 'reading')
  if (r) {
    r.status = 'read'
    const open = sections.value.filter(sec => r.sections?.includes(sec.id) && sec.status !== 'done')
    open.forEach(sec => (sec.cites = [...(sec.cites ?? []), r.id]))
    const into = open[0]
    if (into) into.words = (into.words ?? 0) + (r.gain ?? 0)
    if (into && into.status === 'writing' && !pending(into.id)) return
  }
  const w = sections.value.find(sec => sec.status === 'writing')
  if (w && !pending(w.id)) {
    w.status = 'done'
    w.summary = SUMMARY[w.id]
  }
  let next = sources.value.find(s => s.status === 'queued')
  while (next?.skip) {
    next.status = 'skipped'
    next = sources.value.find(s => s.status === 'queued')
  }
  if (next) {
    next.status = 'reading'
    const sec = sections.value.find(x => next!.sections?.includes(x.id) && x.status !== 'done')
    if (sec && sec.status === 'queued' && !sections.value.some(x => x.status === 'writing')) sec.status = 'writing'
  }
  else if (sections.value.every(sec => sec.status === 'done')) {
    status.value = 'done'
    restart = setTimeout(reset, 6000)
  }
}

function reset() {
  sources.value = startSources()
  sections.value = startSections()
  elapsed.value = 74
  status.value = 'running'
}

let beatTimer: ReturnType<typeof setInterval> | undefined
let clockTimer: ReturnType<typeof setInterval> | undefined
let restart: ReturnType<typeof setTimeout> | undefined
onMounted(() => {
  beatTimer = setInterval(() => status.value === 'running' && beat(), 1700)
  clockTimer = setInterval(() => status.value === 'running' && elapsed.value++, 1000)
})
onBeforeUnmount(() => {
  clearInterval(beatTimer)
  clearInterval(clockTimer)
  clearTimeout(restart)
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
      :on-open="reset"
    />
    <div class="flex h-8 justify-center">
      <UButton v-if="status === 'stopped'" label="Start over" icon="i-lucide-rotate-ccw" color="neutral" variant="ghost" size="sm" @click="reset" />
    </div>
  </div>
</template>
