<script lang="ts">
export type FindingSeverity = 'critical' | 'warning' | 'note'

export interface FindingAgent {
  id: string
  name: string
  /** Shown in the row's tooltip next to the name */
  model?: string
  /** Iconify name for the agent's tile; the `avatar` slot overrides it */
  avatar?: string
  /** What it is checking right now */
  step?: string
  done: number
  total: number
  /** Defaults to "running" until done reaches total */
  status?: 'running' | 'done' | 'failed' | 'idle'
}

export interface Finding {
  id: string
  agentId: string
  title: string
  severity: FindingSeverity
  /** e.g. "Vault.sol:142" – shown in mono */
  location?: string
  /** When it was found, epoch ms */
  at: number
}

const SEVERITY_LABEL: Record<FindingSeverity, string> = { critical: 'Critical', warning: 'Warning', note: 'Note' }

// Opacity of the four squares per severity: the more solid, the more severe
const MARK: Record<FindingSeverity, number[]> = {
  critical: [1, 1, 1, 0.6],
  warning: [1, 0.6, 0.6, 0.3],
  note: [0.6, 0.3, 0.3, 0.3],
}
const SQUARES = [[0, 0], [5.5, 0], [0, 5.5], [5.5, 5.5]] as const

const ROW = 40

function ago(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  if (s < 5) return 'now'
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

export interface AgentFindingsProps {
  agents: FindingAgent[]
  /** Newest first in the feed, whatever order they come in */
  findings: Finding[]
  title?: string
  /** How many findings the feed shows at most */
  rows?: number
  /** A clock you control for the "2m" times – without it they follow real time */
  now?: number
}

const props = withDefaults(defineProps<AgentFindingsProps>(), {
  title: 'Verification',
  rows: 4,
})
const emit = defineEmits<{ open: [finding: Finding] }>()
defineSlots<{ avatar?: (props: { agent: FindingAgent }) => unknown }>()

// Times only render on the client, so server and first client render agree
const clock = ref<number | null>(null)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  watch(() => props.now, (now) => {
    clearInterval(timer)
    if (now != null) {
      clock.value = now
      return
    }
    clock.value = Date.now()
    timer = setInterval(() => (clock.value = Date.now()), 1000)
  }, { immediate: true })
})
onBeforeUnmount(() => clearInterval(timer))

const filter = ref<string | null>(null)
function toggleFilter(id: string) {
  filter.value = filter.value === id ? null : id
}

const doneChecks = computed(() => props.agents.reduce((t, a) => t + Math.min(a.done, a.total), 0))
const totalChecks = computed(() => props.agents.reduce((t, a) => t + a.total, 0))

function countBy(severity: FindingSeverity, agentId?: string) {
  return props.findings.filter(f => f.severity === severity && (!agentId || f.agentId === agentId)).length
}
const critical = computed(() => countBy('critical'))
const warnings = computed(() => countBy('warning'))

const agentName = computed(() => Object.fromEntries(props.agents.map(a => [a.id, a.name])))
const visibleRows = computed(() => Math.max(1, props.rows))
// One extra row stays mounted below the fold so the oldest fades out instead of vanishing
const feed = computed(() =>
  [...props.findings]
    .filter(f => !filter.value || f.agentId === filter.value)
    .sort((a, b) => b.at - a.at)
    .slice(0, visibleRows.value + 1),
)
const feedHeight = computed(() => Math.min(feed.value.length, visibleRows.value) * ROW + 8)

function statusOf(a: FindingAgent) {
  return a.status ?? (a.done >= a.total ? 'done' : 'running')
}
function progress(a: FindingAgent) {
  return (Math.min(a.done, a.total) / Math.max(1, a.total)) * 100
}
function stepOf(a: FindingAgent) {
  return statusOf(a) === 'done' ? 'All checks done' : a.step
}
</script>

<template>
  <section class="afd @container relative min-w-0 text-[13px] leading-5">
    <div class="afd-card overflow-hidden rounded-[10px]">
      <header class="afd-line-b flex items-center gap-2.5 px-4 py-3.5">
        <span class="afd-note flex h-3.5 w-4 shrink-0 items-center justify-center" aria-hidden="true">
          <svg class="size-3.5" viewBox="0 0 14 14" fill="currentColor"><path d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8-.4-2.9-1.9-4.4-4.8-4.8 2.9-.4 4.4-1.9 4.8-4.8Z" /><circle cx="11.6" cy="11.4" r="1.1" opacity="0.55" /></svg>
        </span>
        <h3 class="afd-strong m-0 shrink-0 truncate text-[13px] leading-5 font-medium">
          {{ title }}
        </h3>
        <span class="afd-muted min-w-0 flex-1 truncate text-xs leading-4 tabular-nums">{{ doneChecks }} of {{ totalChecks }} checks</span>
        <span class="flex shrink-0 items-center gap-3 text-xs leading-4 tabular-nums">
          <span class="afd-total inline-flex items-center gap-1.5" :class="critical ? 'afd-critical' : 'afd-faint'">
            <b :key="critical" class="afd-roll font-medium">{{ critical }}</b>critical
          </span>
          <span class="afd-total inline-flex items-center gap-1.5" :class="warnings ? 'afd-warning' : 'afd-faint'">
            <b :key="warnings" class="afd-roll font-medium">{{ warnings }}</b>{{ warnings === 1 ? 'warning' : 'warnings' }}
          </span>
        </span>
      </header>

      <ul class="m-0 list-none p-0">
        <li v-for="agent in agents" :key="agent.id">
          <button
            type="button"
            class="afd-agent flex h-12 w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
            :class="filter === agent.id ? 'afd-pressed' : filter && 'opacity-45'"
            :aria-pressed="filter === agent.id"
            :title="agent.model ? `${agent.name} · ${agent.model}` : agent.name"
            :aria-label="`${agent.name}, ${agent.done} of ${agent.total} checks, ${statusOf(agent)}${agent.step ? `: ${agent.step}` : ''}. Show only its findings`"
            @click="toggleFilter(agent.id)"
          >
            <span class="afd-card grid size-6 shrink-0 place-items-center overflow-hidden rounded-md" aria-hidden="true">
              <slot name="avatar" :agent="agent">
                <UIcon :name="agent.avatar ?? 'i-lucide-bot'" class="size-3.5" />
              </slot>
            </span>
            <span class="flex min-w-0 flex-1 flex-col" aria-hidden="true">
              <span class="afd-ink truncate text-[13px] leading-[18px] font-medium">{{ agent.name }}</span>
              <span :key="stepOf(agent)" class="afd-swap afd-muted truncate text-xs leading-4" :class="statusOf(agent) === 'failed' && 'text-error'">{{ stepOf(agent) }}</span>
            </span>
            <span class="afd-track relative h-1.5 w-32 shrink-0 overflow-hidden rounded-[3px] max-sm:w-16" aria-hidden="true">
              <!-- The right edge slides while what lies under it stands still -->
              <span class="afd-fill absolute inset-0 overflow-hidden rounded-[3px]" :data-status="statusOf(agent)" :style="{ transform: `translateX(${progress(agent) - 100}%)` }">
                <span class="afd-still absolute inset-0 overflow-hidden rounded-[3px]" :style="{ transform: `translateX(${100 - progress(agent)}%)` }">
                  <i v-if="statusOf(agent) === 'running'" class="afd-sheen" />
                </span>
                <i v-if="statusOf(agent) === 'running'" class="afd-breathe" />
              </span>
            </span>
            <span class="afd-muted min-w-10 shrink-0 text-right text-xs leading-4 tabular-nums @max-[480px]:hidden" aria-hidden="true">{{ agent.done }}/{{ agent.total }}</span>
            <span class="flex min-w-[60px] shrink-0 items-center justify-end gap-2.5 text-xs leading-4 tabular-nums @max-[480px]:hidden" aria-hidden="true">
              <span
                v-for="sev in (['critical', 'warning'] as const)"
                :key="sev"
                class="inline-flex min-w-[22px] items-center gap-1"
                :class="countBy(sev, agent.id) ? `afd-${sev}` : 'afd-zero'"
              >
                <svg class="size-2.5 shrink-0" viewBox="0 0 10 10"><rect v-for="([x, y], i) in SQUARES" :key="i" :x="x" :y="y" width="4.5" height="4.5" rx="1" fill="currentColor" :opacity="MARK[sev][i]" /></svg>
                <b :key="countBy(sev, agent.id)" class="afd-roll font-medium">{{ countBy(sev, agent.id) }}</b>
              </span>
            </span>
          </button>
        </li>
      </ul>

      <div class="afd-line-t mt-1 flex h-10 items-center gap-2 px-4">
        <span class="afd-muted text-[10px] leading-4 font-medium tracking-[0.5px] uppercase">Latest findings</span>
        <button
          v-if="filter && agentName[filter]"
          type="button"
          class="afd-chip afd-ink inline-flex h-5 cursor-pointer items-center gap-1 rounded-md px-1.5 text-xs leading-4 outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :aria-label="`Clear filter: ${agentName[filter]}`"
          @click="filter = null"
        >
          {{ agentName[filter] }}<UIcon name="i-lucide-x" class="afd-muted size-3" />
        </button>
      </div>
      <ol class="afd-feed relative m-0 list-none overflow-hidden p-0" :style="{ height: `${feedHeight}px` }" role="log" aria-live="polite" aria-label="Latest findings">
        <li
          v-for="(f, i) in feed"
          :key="f.id"
          class="afd-slot absolute inset-x-0 top-0 h-10"
          :style="{ transform: `translateY(${i * ROW}px)`, opacity: i < visibleRows ? 1 : 0 }"
          :aria-hidden="i >= visibleRows || undefined"
        >
          <button
            type="button"
            class="afd-agent block h-10 w-full cursor-pointer rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset"
            :tabindex="i >= visibleRows ? -1 : undefined"
            @click="emit('open', f)"
          >
            <span class="afd-in flex h-10 items-center gap-2.5 px-2.5">
              <svg class="size-2.5 shrink-0" :class="`afd-${f.severity}`" viewBox="0 0 10 10" aria-hidden="true"><rect v-for="([x, y], j) in SQUARES" :key="j" :x="x" :y="y" width="4.5" height="4.5" rx="1" fill="currentColor" :opacity="MARK[f.severity][j]" /></svg>
              <span class="sr-only">{{ SEVERITY_LABEL[f.severity] }}:</span>
              <span class="afd-ink min-w-0 shrink truncate">{{ f.title }}</span>
              <span class="afd-muted flex min-w-0 flex-1 shrink-[2] items-center gap-1.5 overflow-hidden text-xs leading-4">
                <span class="truncate">{{ agentName[f.agentId] }}</span>
                <template v-if="f.location">
                  <span class="afd-faint @max-[480px]:hidden" aria-hidden="true">·</span>
                  <code class="truncate font-mono text-[11.5px] @max-[480px]:hidden">{{ f.location }}</code>
                </template>
              </span>
              <span class="afd-faint min-w-7 shrink-0 text-right text-xs leading-4 tabular-nums">{{ clock != null ? ago(clock - f.at) : '' }}</span>
            </span>
          </button>
        </li>
      </ol>
      <p v-if="!feed.length" class="afd-muted m-0 px-4 pb-3">
        Nothing found yet.
      </p>
    </div>
  </section>
</template>

<style>
.afd {
  --afd-card: #fff;
  --afd-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --afd-line: rgb(0 0 0 / 0.06);
  --afd-strong: #000;
  --afd-ink: rgb(0 0 0 / 0.88);
  --afd-text: rgb(0 0 0 / 0.61);
  --afd-muted: rgb(0 0 0 / 0.45);
  --afd-faint: rgb(0 0 0 / 0.27);
  --afd-wash: rgb(0 0 0 / 0.04);
  --afd-track: rgb(0 0 0 / 0.06);
  --afd-done-line: rgb(0 0 0 / 0.1);
  --afd-critical: rgb(196 50 10);
  --afd-warning: rgb(178 94 0);
  --afd-note: rgb(0 96 226 / 0.765);
  --afd-fill: rgb(0 96 226 / 0.1);
  --afd-fill-line: rgb(0 96 226 / 0.32);
  --afd-sheen: #fff;
  color: var(--afd-text);
}
.dark .afd {
  --afd-card: #1c1c1f;
  --afd-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
  --afd-line: rgb(255 255 255 / 0.08);
  --afd-strong: #fff;
  --afd-ink: rgb(255 255 255 / 0.9);
  --afd-text: rgb(255 255 255 / 0.62);
  --afd-muted: rgb(255 255 255 / 0.45);
  --afd-faint: rgb(255 255 255 / 0.28);
  --afd-wash: rgb(255 255 255 / 0.05);
  --afd-track: rgb(255 255 255 / 0.08);
  --afd-done-line: rgb(255 255 255 / 0.14);
  --afd-critical: rgb(255 138 122);
  --afd-warning: rgb(255 179 92);
  --afd-note: rgb(79 176 254);
  --afd-fill: rgb(79 176 254 / 0.18);
  --afd-fill-line: rgb(79 176 254 / 0.5);
  --afd-sheen: rgb(255 255 255 / 0.14);
}
.afd-card { background: var(--afd-card); box-shadow: var(--afd-shadow); }
.afd-line-b { border-bottom: 1px solid var(--afd-line); }
.afd-line-t { border-top: 1px solid var(--afd-line); }
.afd-strong { color: var(--afd-strong); }
.afd-ink { color: var(--afd-ink); }
.afd-muted { color: var(--afd-muted); }
.afd-faint { color: var(--afd-faint); }
.afd-critical { color: var(--afd-critical); }
.afd-warning { color: var(--afd-warning); }
.afd-note { color: var(--afd-note); }
.afd-zero { opacity: 0.28; color: var(--afd-faint); }
.afd-zero b { color: var(--afd-muted); }
.afd-total { transition: color 0.3s; }
.afd-total::before {
  content: "";
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
.afd-track { background: var(--afd-track); }
.afd-agent { transition: background-color 0.16s, opacity 0.22s; }
.afd-agent:hover,
.afd-pressed { background: var(--afd-wash); }
.afd-chip { background: var(--afd-wash); }
.afd-fill, .afd-still { transition: transform 0.7s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.3s; }
.afd-fill { box-shadow: inset -0.5px 0 0 0 var(--afd-fill-line); }
.afd-still {
  background: var(--afd-fill);
  box-shadow: inset 0 0 0 0.5px var(--afd-fill-line);
}
.afd-fill[data-status="done"] { box-shadow: inset -0.5px 0 0 0 var(--afd-done-line); }
.afd-fill[data-status="done"] > .afd-still {
  background: var(--afd-track);
  box-shadow: inset 0 0 0 0.5px var(--afd-done-line);
}
.afd-sheen, .afd-breathe { position: absolute; inset-block: 0; }
.afd-sheen {
  left: 0;
  width: 40px;
  opacity: 0.7;
  background: linear-gradient(90deg, transparent, var(--afd-sheen), transparent);
  animation: afd-sheen 1.5s linear infinite;
}
.afd-breathe {
  right: 0;
  width: 18px;
  background: linear-gradient(90deg, transparent, var(--afd-fill-line));
  animation: afd-breathe 1.1s ease-in-out infinite alternate;
}
.afd-feed { transition: height 0.52s cubic-bezier(0.22, 1, 0.36, 1); }
.afd-slot { transition: transform 0.52s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s; }
.afd-in { animation: afd-in 0.56s cubic-bezier(0.22, 1, 0.36, 1); }
.afd-swap { animation: afd-swap 0.36s cubic-bezier(0.22, 1, 0.36, 1); }
.afd-roll { animation: afd-roll 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes afd-sheen { from { transform: translateX(-40px); } to { transform: translateX(160px); } }
@keyframes afd-breathe { from { opacity: 0.45; } to { opacity: 1; } }
@keyframes afd-in { from { opacity: 0; filter: blur(2px); transform: translateY(-10px); } }
@keyframes afd-swap { from { opacity: 0; transform: translateY(3px); } }
@keyframes afd-roll { from { opacity: 0; transform: translateY(-5px); } }
@media (prefers-reduced-motion: reduce) {
  .afd-fill,
  .afd-still,
  .afd-feed,
  .afd-slot,
  .afd-total,
  .afd-agent { transition: none; }
  .afd-in,
  .afd-swap,
  .afd-roll,
  .afd-sheen,
  .afd-breathe { animation: none; }
}
</style>
