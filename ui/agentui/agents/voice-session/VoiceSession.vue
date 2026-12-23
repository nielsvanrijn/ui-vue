<script lang="ts">
const STATUS = {
  connecting: { label: 'Connecting', tone: 'neutral' },
  listening: { label: 'Listening', tone: 'green' },
  thinking: { label: 'Thinking', tone: 'blue' },
  speaking: { label: 'Speaking', tone: 'blue' },
  ended: { label: 'Ended', tone: 'neutral' },
} as const

function clock(s: number) {
  const h = Math.floor(s / 3600)
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import VoiceLanes from './VoiceLanes.vue'
import VoiceMark from './VoiceMark.vue'
import VoiceMenu from './VoiceMenu.vue'
import { PARTS, fmtMs, median, partColor, totalOf } from './voice-session'
import type { LatencyPart, VoiceAgent, VoiceLatency, VoiceLevels, VoiceSettingsSection, VoiceStatus, VoiceTurn } from './voice-session'

export interface VoiceSessionProps {
  /** Who is on the call – its pixel mark is drawn from the id, its voice in color (blue by default) */
  agent: VoiceAgent
  /** Heading of the card – the agent's name by default */
  title?: string
  /** What the call is about, next to the heading */
  subtitle?: string
  personName?: string
  /** Photo before the person's name – their initial in a circle without one */
  personAvatar?: string
  status?: VoiceStatus
  /** Oldest first – the last exchange is the transcript, every agent turn counts toward the P50 */
  turns?: VoiceTurn[]
  /** How loud each side is right now, 0 to 1 – sampled every 90ms into the lanes */
  levels?: VoiceLevels
  /** The last seconds before the card opened, one entry per 90ms */
  initialLevels?: VoiceLevels[]
  /** Date.now() when the call started – the footer counts from here */
  startedAt?: number
  /** Voice to voice above this is over budget */
  budgetMs?: number
  /** Controlled, for v-model:paused – the lanes stand still and the call time stops */
  paused?: boolean
  /** Shows Barge in – take over from the agent */
  onBargeIn?: () => void
  /** What the settings icon opens */
  settings?: VoiceSettingsSection[]
  /** The words of the turn above the lanes */
  showTranscript?: boolean
}

const props = withDefaults(defineProps<VoiceSessionProps>(), {
  personName: 'You',
  turns: () => [],
  budgetMs: 800,
  paused: undefined,
  showTranscript: true,
})
const emit = defineEmits<{ 'update:paused': [paused: boolean] }>()

const uid = useId()
const pausedState = ref(false)
const isPaused = computed(() => props.paused ?? pausedState.value)
function togglePause() {
  const next = !isPaused.value
  if (props.paused === undefined) pausedState.value = next
  emit('update:paused', next)
}

const status = computed<VoiceStatus>(() => props.status ?? 'connecting')
const badge = computed(() => STATUS[status.value])
const working = computed(() => status.value === 'thinking' || status.value === 'speaking')

// The last exchange, oldest first
const lines = computed(() => props.turns.slice(-2).map((t) => {
  const words = t.text.split(/\s+/).filter(Boolean)
  const spoken = t.spoken ?? words.length
  return { turn: t, words: words.map((w, i) => ({ w, on: i < spoken })) }
}))

const agentTurns = computed(() => props.turns.filter(t => t.speaker === 'agent'))
const exchanges = computed(() => props.turns.filter(t => t.speaker === 'person').length)
const p50 = computed(() => median(agentTurns.value.map(t => t.responseMs ?? totalOf(t.latency)).filter(ms => ms > 0)))

// The turn the latency card shows: the newest agent turn with numbers
const shown = computed(() => [...agentTurns.value].reverse().find(t => t.latency || t.responseMs))
const shownTotal = computed(() => totalOf(shown.value?.latency) || shown.value?.responseMs || 0)
const measuring = computed(() => status.value === 'thinking')

// Live counter while the agent thinks, from the moment the person went quiet
const liveMs = ref(0)
let thinkStart = 0
let lastSound = 0
let liveTimer: ReturnType<typeof setInterval> | undefined
watch(() => props.levels?.person ?? 0, (lv) => {
  if (lv >= 0.05) lastSound = performance.now()
})
watch(status, (s, prev) => {
  clearInterval(liveTimer)
  if (s !== 'thinking') return
  if (prev !== 'thinking') {
    const now = performance.now()
    thinkStart = now - lastSound < 1500 ? lastSound : now
    liveMs.value = Math.round(now - thinkStart)
  }
  liveTimer = setInterval(() => {
    if (!isPaused.value) liveMs.value = Math.round(performance.now() - thinkStart)
  }, 47)
})

const bigNumber = computed(() => (measuring.value ? liveMs.value : shownTotal.value))
const delta = computed(() => shownTotal.value - props.budgetMs)
const scale = computed(() => Math.max(props.budgetMs * 1.25, shownTotal.value))
const segments = computed(() => {
  const l = shown.value?.latency
  if (!l) return []
  const on = PARTS.filter(p => (l[p.key] ?? 0) > 0)
  // The 2px gaps come out of the segments, so the bar keeps its scale
  const gap = (2 * (on.length - 1)) / on.length
  return on.map(p => ({ ...p, ms: l[p.key]!, width: `calc(${(l[p.key]! / scale.value) * 100}% - ${gap}px)` }))
})
const reduced = ref(false)

// Legend numbers count over to a new answer
const partMs = ref<VoiceLatency>({})
let tweenRaf = 0
watch(() => shown.value?.latency, (to, from) => {
  if (!to || !from || typeof window === 'undefined' || reduced.value) {
    partMs.value = { ...to }
    return
  }
  cancelAnimationFrame(tweenRaf)
  const t0 = performance.now()
  const run = () => {
    const k = Math.min(1, (performance.now() - t0) / 320)
    const e = 1 - (1 - k) ** 3
    partMs.value = Object.fromEntries(PARTS.map(p => [p.key, (from[p.key] ?? 0) + ((to[p.key] ?? 0) - (from[p.key] ?? 0)) * e]))
    if (k < 1) tweenRaf = requestAnimationFrame(run)
  }
  tweenRaf = requestAnimationFrame(run)
}, { immediate: true })
const partTotal = computed(() => totalOf(shown.value?.latency) || 1)
const hot = ref<LatencyPart | null>(null)
const barLabel = computed(() => shown.value?.latency
  ? `${fmtMs(shownTotal.value)} of a ${fmtMs(props.budgetMs)} budget: ${segments.value.map(s => `${s.label} ${fmtMs(s.ms)}`).join(', ')}`
  : 'No answer measured yet')

// Call time
const elapsed = ref(0)
let pausedFor = 0
let pausedSince: number | null = null
let clockTimer: ReturnType<typeof setInterval> | undefined
function updateClock() {
  if (!props.startedAt) return
  const now = Date.now()
  const held = pausedFor + (pausedSince ? now - pausedSince : 0)
  elapsed.value = Math.max(0, Math.floor((now - props.startedAt - held) / 1000))
}
watch(isPaused, (p) => {
  if (p) pausedSince = Date.now()
  else if (pausedSince) {
    pausedFor += Date.now() - pausedSince
    pausedSince = null
  }
})
watch(status, (s) => {
  if (s === 'ended') {
    updateClock()
    clearInterval(clockTimer)
  }
})

// Each turn is read out once it is over, never word by word
const announce = ref('')
const announced = new Set<string>()
function isOver(t: VoiceTurn, last: boolean) {
  if (!last) return true
  if (status.value === 'ended') return true
  const words = t.text.split(/\s+/).filter(Boolean).length
  const speaking = t.speaker === 'person' ? status.value === 'listening' : status.value === 'speaking'
  return !speaking && (t.spoken == null || t.spoken >= words)
}
watch([() => props.turns, status], () => {
  const fresh = props.turns.filter((t, i) => !announced.has(t.id) && isOver(t, i === props.turns.length - 1))
  for (const t of fresh) announced.add(t.id)
  if (fresh.length) announce.value = fresh.map(t => `${t.speaker === 'agent' ? props.agent.name : props.personName}: ${t.text}`).join(' ')
}, { deep: true })

let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)
onMounted(() => {
  props.turns.forEach((t, i) => isOver(t, i === props.turns.length - 1) && announced.add(t.id))
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  onMq()
  mq.addEventListener('change', onMq)
  updateClock()
  if (status.value !== 'ended') clockTimer = setInterval(updateClock, 250)
})
onBeforeUnmount(() => {
  clearInterval(clockTimer)
  clearInterval(liveTimer)
  cancelAnimationFrame(tweenRaf)
  mq?.removeEventListener('change', onMq)
})

const heading = computed(() => props.title ?? props.agent.name)
const initial = computed(() => props.personName.trim().charAt(0).toUpperCase() || '?')
</script>

<template>
  <section
    class="vsn @container w-full min-w-0 overflow-visible tabular-nums"
    :style="agent.color ? { '--vsn-voice': agent.color } : undefined"
    :aria-label="`Voice call with ${agent.name}`"
  >
    <header class="flex h-7 items-center gap-2 pt-0 pr-3.5 pl-5 [margin-top:16px]">
      <VoiceMark :id="agent.id" :working="working" />
      <h3 :id="`${uid}-title`" class="m-0 truncate text-[13px]/5 font-medium text-(--vsn-strong)">
        {{ heading }}
      </h3>
      <span v-if="subtitle" class="truncate text-[13px]/5 text-(--vsn-dimmed) @max-[380px]:hidden">{{ subtitle }}</span>
      <span class="ml-auto" />
      <VoiceMenu v-if="settings?.length" :sections="settings" />
    </header>

    <div class="px-5 pt-[18px] pb-[30px]">
      <div class="flex h-5 items-center gap-2">
        <b class="text-[13px]/5 font-medium text-(--vsn-strong)">Turn {{ Math.max(1, exchanges) }}</b>
        <span class="vsn-badge" :data-tone="badge.tone" role="status">{{ badge.label }}</span>
      </div>

      <div v-if="showTranscript" class="mt-3 grid min-h-16 content-start gap-1">
        <p v-for="l in lines" :key="l.turn.id" class="m-0 grid grid-cols-[72px_minmax(0,1fr)] text-[13px]/5 @max-[380px]:grid-cols-[22px_minmax(0,1fr)] @max-[380px]:[&>span:first-child>span:last-child]:hidden">
          <span class="flex h-5 min-w-0 items-center gap-1.5 pr-1.5">
            <VoiceMark v-if="l.turn.speaker === 'agent'" :id="agent.id" />
            <template v-else>
              <img v-if="personAvatar" :src="personAvatar" alt="" class="vsn-avatar size-4 shrink-0 rounded-full object-cover">
              <span v-else class="vsn-avatar grid size-4 shrink-0 place-items-center rounded-full text-[9px] font-semibold text-(--vsn-muted)" aria-hidden="true">{{ initial }}</span>
            </template>
            <span class="truncate text-xs/5 text-(--vsn-muted)">{{ l.turn.speaker === 'agent' ? agent.name : personName }}</span>
          </span>
          <span class="flex max-h-10 flex-col justify-end overflow-hidden">
            <span>
              <span v-for="(w, i) in l.words" :key="i" class="vsn-word" :data-on="w.on || undefined">{{ `${w.w} ` }}</span>
              <span v-if="l.turn.interrupted" class="vsn-badge vsn-cut" data-tone="neutral">Interrupted</span>
            </span>
          </span>
        </p>
      </div>

      <div class="mt-4 flex items-stretch @max-[380px]:mt-3 @max-[380px]:pt-3.5">
        <div class="relative w-[72px] shrink-0 @max-[380px]:w-0" aria-hidden="true">
          <span class="vsn-lane-name top-2">
            <img v-if="personAvatar" :src="personAvatar" alt="" class="vsn-avatar size-4 shrink-0 rounded-full object-cover">
            <span v-else class="vsn-avatar grid size-4 shrink-0 place-items-center rounded-full text-[9px] font-semibold text-(--vsn-muted)">{{ initial }}</span>
            <span class="truncate">{{ personName }}</span>
          </span>
          <span class="vsn-lane-name top-[60px]">
            <VoiceMark :id="agent.id" />
            <span class="truncate">{{ agent.name }}</span>
          </span>
        </div>
        <VoiceLanes
          :status="status"
          :levels="levels"
          :initial-levels="initialLevels"
          :turns="turns"
          :paused="isPaused"
          :budget-ms="budgetMs"
          :live-ms="liveMs"
          :reduced="reduced"
        />
      </div>
    </div>

    <div class="vsn-rule px-5 pt-7 pb-[26px]">
      <div class="flex h-7 items-center justify-between gap-3">
        <span class="flex min-w-0 items-baseline">
          <b class="text-xl/7 font-medium tracking-[-0.2px] text-(--vsn-strong)">{{ shown || measuring ? Math.round(bigNumber).toLocaleString('en-US') : '–' }}</b>
          <span class="ml-1 text-xs/4 text-(--vsn-dimmed)">ms</span>
          <span class="ml-2.5 truncate text-xs/4 text-(--vsn-dimmed)">voice to voice</span>
        </span>
        <span v-if="measuring" class="vsn-badge" data-tone="neutral">Measuring</span>
        <span v-else-if="shown" class="vsn-badge" :data-tone="delta > 0 ? 'red' : 'green'"><span>{{ fmtMs(Math.abs(delta)) }}</span><span>{{ delta > 0 ? 'over' : 'under' }}</span></span>
      </div>

      <div class="vsn-track relative mt-3.5 flex h-1.5 gap-0.5 rounded-[3px]" role="img" :aria-label="barLabel" :data-dim="measuring || undefined">
        <span
          v-for="(s, i) in segments"
          :key="s.key"
          class="vsn-seg h-full"
          :class="i === 0 ? 'rounded-[3px_2px_2px_3px]' : 'rounded-[2px]'"
          :style="{ width: s.width, background: partColor(s.key) }"
          :data-off="hot && hot !== s.key ? '' : undefined"
        />
        <i class="vsn-tick absolute -top-[3px] h-3 w-px" :style="{ left: `${(budgetMs / scale) * 100}%` }" />
      </div>

      <dl class="vsn-legend m-0 mt-3 -mx-1.5 grid grid-cols-3 gap-x-2 gap-y-0.5 @max-[380px]:grid-cols-2" :data-dim="measuring || !shown?.latency || undefined">
        <div
          v-for="p in PARTS"
          :key="p.key"
          class="vsn-part flex h-6 items-center justify-between gap-2 rounded-md px-1.5"
          tabindex="0"
          :aria-label="shown?.latency?.[p.key] != null ? `${p.label}: ${fmtMs(shown.latency[p.key]!)}, ${Math.round((shown.latency[p.key]! / partTotal) * 100)}% of the wait` : `${p.label}: not measured`"
          :data-off="hot && hot !== p.key ? '' : undefined"
          @mouseenter="hot = p.key"
          @mouseleave="hot = null"
          @focus="hot = p.key"
          @blur="hot = null"
        >
          <dt class="flex min-w-0 items-center gap-2">
            <UIcon :name="p.icon" mode="svg" class="vsn-part-icon size-4 shrink-0" :data-part="p.key" :style="{ color: partColor(p.key) }" />
            <span class="truncate text-xs/4 text-(--vsn-muted)">{{ p.label }}</span>
          </dt>
          <dd class="m-0 text-xs/4 font-medium whitespace-nowrap text-(--vsn-ink) tabular-nums">
            {{ shown?.latency?.[p.key] != null ? fmtMs(partMs[p.key] ?? 0) : '–' }}
          </dd>
        </div>
      </dl>
    </div>

    <footer class="vsn-rule flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2 pr-3.5 pb-[9px] pl-5">
      <span class="flex flex-wrap items-center gap-1.5">
        <span v-if="status === 'ended'" class="vsn-chip">Call ended</span>
        <span class="vsn-chip"><UIcon name="i-lucide-clock" class="size-3.5" />{{ clock(elapsed) }}</span>
        <span class="vsn-chip"><UIcon name="i-lucide-message-circle-text" class="size-3.5 scale-[0.8]" />{{ exchanges }} {{ exchanges === 1 ? 'turn' : 'turns' }}</span>
        <span v-if="p50 != null" class="vsn-chip"><UIcon name="i-lucide-gauge" class="size-3.5 scale-[0.8]" />P50 {{ fmtMs(p50) }}</span>
      </span>
      <span v-if="status !== 'ended'" class="flex items-center gap-1.5">
        <button type="button" class="vsn-btn vsn-btn-quiet" :aria-pressed="isPaused" @click="togglePause">
          <UIcon :name="isPaused ? 'i-hugeicons-play' : 'i-lucide-pause'" class="size-4 text-(--vsn-icon)" />
          {{ isPaused ? 'Resume' : 'Pause' }}
        </button>
        <button v-if="onBargeIn" type="button" class="vsn-btn vsn-btn-solid" @click="onBargeIn">
          <UIcon name="i-hugeicons-mic-01" class="size-4 opacity-80" />
          Barge in
        </button>
      </span>
    </footer>

    <p class="sr-only" aria-live="polite">
      {{ announce }}
    </p>
  </section>
</template>

<style>
.vsn {
  --vsn-focus: rgb(0 96 226 / 0.7);
  --vsn-card: #fff;
  --vsn-strong: #000;
  --vsn-ink: rgb(0 0 0 / 0.88);
  --vsn-muted: rgb(0 0 0 / 0.61);
  --vsn-dimmed: rgb(0 0 0 / 0.45);
  --vsn-icon: rgb(0 0 0 / 0.45);
  --vsn-faint: rgb(0 0 0 / 0.3);
  --vsn-line: rgb(0 0 0 / 0.06);
  --vsn-hover: rgb(0 0 0 / 0.06);
  --vsn-chip: rgb(0 0 0 / 0.04);
  --vsn-voice: rgb(0 96 226);
  --vsn-mark-alpha: 78%;
  --vsn-person-bar: #000;
  --vsn-dots: rgb(0 0 0 / 0.1);
  --vsn-blue: rgb(0 128 230);
  --vsn-blue-bg: rgb(0 144 254 / 0.12);
  --vsn-green: rgb(15 154 74);
  --vsn-green-bg: rgb(22 179 90 / 0.15);
  --vsn-red: rgb(196 50 10);
  --vsn-red-bg: rgb(229 72 77 / 0.12);
  --vsn-neutral-bg: rgb(0 0 0 / 0.06);
  --vsn-track: rgb(0 0 0 / 0.024);
  --vsn-tick: rgb(0 0 0 / 0.27);
  --vsn-part-endpoint: rgb(0 0 0 / 0.22);
  --vsn-part-transcribe: rgb(94 62 224);
  --vsn-part-model: rgb(0 144 254);
  --vsn-part-voice: rgb(221 6 116);
  --vsn-part-network: rgb(242 143 192);
  --vsn-tip-bg: rgb(17 17 17 / 0.94);
  --vsn-tip-ink: rgb(252 252 252);
  --vsn-tip-line: rgb(255 255 255 / 0.14);
  --vsn-tip-endpoint: rgb(255 255 255 / 0.4);
  --vsn-tip-transcribe: rgb(167 139 250);
  --vsn-tip-model: rgb(58 168 255);
  --vsn-tip-voice: rgb(244 114 182);
  --vsn-tip-network: rgb(249 168 212);
  --vsn-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --vsn-menu-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 4px 16px -2px rgb(0 0 0 / 0.1), 0 2px 4px -1px rgb(0 0 0 / 0.06);
  --vsn-solid: rgb(0 0 0 / 0.88);
  --vsn-solid-ink: rgb(252 252 252);
  --vsn-quiet: #fff;
  background: var(--vsn-card);
  border-radius: 10px;
  box-shadow: var(--vsn-shadow);
  color: var(--vsn-ink);
  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
}
.dark .vsn,
[data-theme='dark'] .vsn {
  --vsn-focus: rgb(77 141 255 / 0.8);
  --vsn-card: rgb(28 28 30);
  --vsn-strong: #fff;
  --vsn-ink: rgb(255 255 255 / 0.9);
  --vsn-muted: rgb(255 255 255 / 0.62);
  --vsn-dimmed: rgb(255 255 255 / 0.46);
  --vsn-icon: rgb(255 255 255 / 0.5);
  --vsn-faint: rgb(255 255 255 / 0.32);
  --vsn-line: rgb(255 255 255 / 0.1);
  --vsn-hover: rgb(255 255 255 / 0.08);
  --vsn-chip: rgb(255 255 255 / 0.06);
  --vsn-voice: rgb(77 141 255);
  --vsn-mark-alpha: 85%;
  --vsn-person-bar: #fff;
  --vsn-dots: rgb(255 255 255 / 0.115);
  --vsn-blue: rgb(92 184 255);
  --vsn-blue-bg: rgb(0 144 254 / 0.2);
  --vsn-green: rgb(79 219 138);
  --vsn-green-bg: rgb(47 210 122 / 0.18);
  --vsn-red: rgb(255 138 122);
  --vsn-red-bg: rgb(255 106 95 / 0.16);
  --vsn-neutral-bg: rgb(255 255 255 / 0.08);
  --vsn-track: rgb(255 255 255 / 0.04);
  --vsn-tick: rgb(255 255 255 / 0.28);
  --vsn-part-endpoint: rgb(255 255 255 / 0.3);
  --vsn-part-transcribe: rgb(167 139 250);
  --vsn-part-model: rgb(58 168 255);
  --vsn-part-voice: rgb(244 114 182);
  --vsn-part-network: rgb(249 168 212);
  --vsn-tip-bg: rgb(255 255 255 / 0.92);
  --vsn-tip-ink: rgb(17 17 17);
  --vsn-tip-line: rgb(0 0 0 / 0.1);
  --vsn-tip-endpoint: rgb(0 0 0 / 0.3);
  --vsn-tip-transcribe: rgb(94 62 224);
  --vsn-tip-model: rgb(0 144 254);
  --vsn-tip-voice: rgb(221 6 116);
  --vsn-tip-network: rgb(242 143 192);
  --vsn-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --vsn-menu-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 8px 24px -4px rgb(0 0 0 / 0.6);
  --vsn-solid: rgb(255 255 255 / 0.92);
  --vsn-solid-ink: rgb(17 17 17);
  --vsn-quiet: rgb(44 44 47);
  -webkit-font-smoothing: antialiased;
}
.vsn-rule { border-top: 1px solid var(--vsn-line); }

.vsn-badge {
  display: inline-flex;
  align-items: center;
  height: 20px;
  padding: 0 6px;
  border-radius: 5px;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  gap: 5px;
  white-space: nowrap;
  transition: background-color 200ms, color 200ms;
}
.vsn-cut { height: 18px; margin-left: 4px; font-size: 11px; vertical-align: 1px; }
.vsn-badge[data-tone='green'] { color: var(--vsn-green); background: var(--vsn-green-bg); }
.vsn-badge[data-tone='blue'] { color: var(--vsn-blue); background: var(--vsn-blue-bg); }
.vsn-badge[data-tone='red'] { color: var(--vsn-red); background: var(--vsn-red-bg); }
.vsn-badge[data-tone='neutral'] { color: var(--vsn-muted); background: var(--vsn-neutral-bg); }

.vsn-avatar { background: var(--vsn-hover); box-shadow: 0 0 0 0.5px var(--vsn-line); }
.vsn-word { color: var(--vsn-faint); transition: color 220ms; }
.vsn-word[data-on] { color: var(--vsn-ink); }
.vsn-lane-name {
  position: absolute;
  left: 0;
  right: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 16px;
  font-size: 12px;
  line-height: 16px;
  color: var(--vsn-muted);
}
@container (max-width: 380px) {
  .vsn-lane-name { width: max-content; }
  .vsn-lane-name:first-child { top: -14px !important; }
  .vsn-lane-name:last-child { top: 36px !important; }
}

.vsn-track { background: var(--vsn-track); }
.vsn-seg { transition: width 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms; }
.vsn-seg[data-off] { opacity: 0.25; }
.vsn-track[data-dim] .vsn-seg { opacity: 0.45; }
.vsn-tick { border-left: 1px solid var(--vsn-tick); transition: left 420ms cubic-bezier(0.22, 1, 0.36, 1); }
.vsn-legend { transition: opacity 200ms; }
.vsn-legend[data-dim] { opacity: 0.45; }
.vsn-part { transition: opacity 160ms, background-color 160ms; outline: none; }
.vsn-part[data-off] { opacity: 0.45; }
.vsn-part-icon * { stroke-width: 1.5; }
/* A plain chip outline, like the original's */
.vsn-part-icon[data-part='model'] rect + rect { display: none; }
.vsn-part:focus-visible { background: var(--vsn-hover); outline: 2px solid var(--vsn-focus); outline-offset: 2px; }
.vsn-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 7px 0 6px;
  border-radius: 6px;
  background: var(--vsn-chip);
  color: var(--vsn-muted);
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.vsn-chip .iconify { color: var(--vsn-icon); }
.vsn-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: 6px;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition: box-shadow 160ms, color 160ms, opacity 160ms, transform 160ms;
}
.vsn-btn:active { transform: scale(0.97); }
.vsn-btn:disabled { opacity: 0.5; cursor: default; transform: none; }
.vsn-btn:focus-visible { outline: 2px solid var(--vsn-focus); outline-offset: 2px; }
.vsn-btn-quiet { background: var(--vsn-quiet); color: var(--vsn-ink); box-shadow: var(--vsn-shadow); }
.vsn-btn-quiet[aria-pressed='true'] { background: var(--vsn-hover); box-shadow: none; }
.vsn-btn-solid { background: var(--vsn-solid); color: var(--vsn-solid-ink); }
.vsn-btn-solid:hover { opacity: 0.9; }
@media (prefers-reduced-motion: reduce) {
  .vsn-seg, .vsn-tick, .vsn-word, .vsn-btn { transition: none; }
}
</style>
