<script lang="ts">
export type AgentTool = 'linkedin' | 'hubspot' | 'slack' | 'gmail' | 'salesforce'

export interface AgentTeamMember {
  /** Role shown in the pill */
  role: string
  /** Square portrait, shown in a circle */
  avatar: string
  /** One or two tools, drawn as overlapping logo circles; any other string is used as an Iconify name */
  tools?: (AgentTool | (string & {}))[]
}

// Icon and its size on the 600-wide grid, matching the original's insets on a 24 grid
const TOOL_ICONS: Record<AgentTool, { icon: string, size: number, class?: string }> = {
  linkedin: { icon: 'i-logos-linkedin-icon', size: 11.67 },
  hubspot: { icon: 'i-simple-icons-hubspot', size: 14, class: 'text-[#FF7A59]' },
  slack: { icon: 'i-logos-slack-icon', size: 11.67 },
  gmail: { icon: 'i-logos-google-gmail', size: 11.67 },
  salesforce: { icon: 'i-logos-salesforce', size: 12.83 },
}

function toolIcon(t: string) {
  return TOOL_ICONS[t as AgentTool] ?? { icon: t, size: 14 }
}

/* Choreography, in ms */
const TYPE = 22
const SEND = 420
const SPREAD = 700
const STAGGER = 160
const HOLD = 2600
const RESET = 600

const LINES = ['M300 110C300 162 102 152 102 196', 'M300 110V196', 'M300 110C300 162 498 152 498 196']
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface AgentTeamProps {
  /** Text that types itself into the prompt */
  prompt?: string
  /** Exactly three agents, left to right */
  members: [AgentTeamMember, AgentTeamMember, AgentTeamMember]
  /** Accessible description – built from the prompt and the roles by default */
  label?: string
}

const props = withDefaults(defineProps<AgentTeamProps>(), {
  prompt: 'Build a team to work my inbound pipeline',
  label: undefined,
})

const id = `atm${useId().replace(/[^\w-]/g, '')}`
const typed = ref(0)
const phase = ref<'typing' | 'sent' | 'team' | 'reset'>('typing')

const ariaLabel = computed(() => props.label
  ?? `A prompt – “${props.prompt}” – builds a team of three agents: ${props.members.map(m => m.role).join(', ')}`)

const root = ref<HTMLElement>()
const onScreen = useOnScreen(root)
let waiting = false
let timers: ReturnType<typeof setTimeout>[] = []
function clear() {
  timers.forEach(clearTimeout)
  timers = []
  waiting = false
}
function later(fn: () => void, ms: number) {
  timers.push(setTimeout(fn, ms))
}

// Out of view it finishes its cycle and waits to start the next one
function run() {
  timers = []
  waiting = !onScreen.value
  if (waiting) return
  const length = props.prompt.length
  phase.value = 'typing'
  typed.value = 0
  for (let i = 1; i <= length; i++) later(() => (typed.value = i), 500 + i * TYPE)
  const typedAt = 500 + length * TYPE
  later(() => (phase.value = 'sent'), typedAt + SEND)
  later(() => (phase.value = 'team'), typedAt + SEND + SPREAD * 0.55)
  const doneAt = typedAt + SEND + SPREAD + STAGGER * 3 + 500
  later(() => (phase.value = 'reset'), doneAt + HOLD)
  later(run, doneAt + HOLD + RESET)
}

function start() {
  clear()
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    typed.value = props.prompt.length
    phase.value = 'team'
    return
  }
  run()
}

onMounted(start)
watch(onScreen, () => waiting && run())
watch(() => props.prompt, start)
onBeforeUnmount(clear)
</script>

<template>
  <div ref="root" class="atm" :data-phase="phase" role="img" :aria-label="ariaLabel">
    <svg class="atm-lines" viewBox="0 0 600 400" aria-hidden="true">
      <defs>
        <mask v-for="(d, i) in LINES" :id="`${id}-reveal-${i}`" :key="i" maskUnits="userSpaceOnUse" x="0" y="0" width="600" height="400">
          <path class="atm-reveal" :d="d" pathLength="1" />
        </mask>
      </defs>
      <path v-for="(d, i) in LINES" :key="i" class="atm-line" :d="d" :mask="`url(#${id}-reveal-${i})`" />
    </svg>

    <!-- Soft pink-to-violet glow that blooms behind the prompt when it is sent -->
    <div class="atm-halo" aria-hidden="true" />

    <div class="atm-prompt" aria-hidden="true">
      <span class="atm-text">
        <bdi class="atm-typed">{{ prompt.slice(0, typed) }}<span class="atm-caret" /></bdi>
      </span>
      <span class="atm-send">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 18.5v-13M6.5 11 12 5.5l5.5 5.5" />
        </svg>
      </span>
    </div>

    <div
      v-for="(m, i) in members"
      :key="i"
      class="atm-agent"
      :style="{ 'left': `calc(${102 + i * 198} * var(--u))`, '--i': i }"
      aria-hidden="true"
    >
      <div class="atm-node">
        <span class="atm-face"><img :src="m.avatar" alt="" draggable="false"></span>
        <span class="atm-dot" />
      </div>
      <div class="atm-role">
        <span v-if="m.tools?.length" class="atm-tools">
          <span v-for="t in m.tools.slice(0, 2)" :key="t" class="atm-tool">
            <UIcon
              :name="toolIcon(t).icon"
              :class="toolIcon(t).class"
              :style="{ width: `calc(${toolIcon(t).size} * var(--u))`, height: `calc(${toolIcon(t).size} * var(--u))` }"
            />
          </span>
        </span>
        <span>{{ m.role }}</span>
      </div>
    </div>
  </div>
</template>

<style>
.atm {
  /* 1 unit of the 600 × 400 layout grid */
  --u: calc(100cqw / 600);
  --atm-surface: #ffffff;
  --atm-ring: rgba(10, 10, 10, 0.06);
  --atm-text: #171717;
  --atm-accent: #2f6bff;
  --atm-caret: #171717;
  --atm-halo-from: rgba(221, 6, 116, 0.18);
  --atm-halo-to: rgba(94, 62, 224, 0.18);
  --atm-dash: #e4e7ec;
  --atm-face: #eef0f4;
  --atm-online: #34c46a;
  --atm-dot-ring: #e2f6e9;
  --atm-dot-edge: rgba(52, 196, 106, 0.1);
  --atm-tool-ring: #e5e5e5;
  --atm-shadow: 0 calc(10 * var(--u)) calc(24 * var(--u)) rgba(0, 0, 0, 0.07), 0 calc(2 * var(--u)) calc(5 * var(--u)) rgba(0, 0, 0, 0.05);
  --atm-ease: cubic-bezier(0.7, 0, 0.25, 1);
  --atm-pop: cubic-bezier(0.34, 1.4, 0.64, 1);
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 2;
  overflow: hidden;
  container-type: inline-size;
  -webkit-font-smoothing: antialiased;
}
.atm *, .atm *::before, .atm *::after { box-sizing: border-box; }

.atm-lines { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.atm-line {
  fill: none;
  stroke: var(--atm-dash);
  stroke-width: 2.4;
  stroke-linecap: round;
  stroke-dasharray: 6 7.23;
}
.atm-reveal {
  fill: none;
  stroke: #fff;
  stroke-width: 8;
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 700ms var(--atm-ease);
}
.atm:is([data-phase="sent"], [data-phase="team"]) .atm-reveal { stroke-dashoffset: 0; }
.atm[data-phase="reset"] .atm-lines { opacity: 0; transition: opacity 500ms ease; }

.atm-halo {
  position: absolute;
  left: 50%;
  top: calc(52 * var(--u));
  width: calc(400 * var(--u));
  height: calc(68 * var(--u));
  transform: translateX(-50%) scale(0.9);
  border-radius: 999px;
  background: linear-gradient(90deg, var(--atm-halo-from), var(--atm-halo-to));
  filter: blur(calc(22 * var(--u)));
  opacity: 0;
  transition: opacity 700ms ease, transform 900ms var(--atm-ease);
}
.atm:is([data-phase="sent"], [data-phase="team"]) .atm-halo { opacity: 1; transform: translateX(-50%) scale(1); }

.atm-prompt {
  position: absolute;
  left: 50%;
  top: calc(60 * var(--u));
  display: flex;
  align-items: center;
  gap: calc(12 * var(--u));
  width: calc(380 * var(--u));
  height: calc(52 * var(--u));
  padding: 0 calc(8 * var(--u)) 0 calc(20 * var(--u));
  transform: translateX(-50%);
  border-radius: 999px;
  background: var(--atm-surface);
  box-shadow: 0 0 0 calc(1 * var(--u)) var(--atm-ring), var(--atm-shadow);
}
.atm-text {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  /* A long prompt keeps its newest letters in view: right-to-left overflow, left-aligned while it fits */
  direction: rtl;
  text-align: left;
  font-size: calc(15 * var(--u));
  line-height: 1.3;
  letter-spacing: -0.01em;
  white-space: nowrap;
  color: var(--atm-text);
}
.atm-typed { direction: ltr; unicode-bidi: isolate; }
.atm-caret {
  display: inline-block;
  width: calc(1.6 * var(--u));
  height: calc(17 * var(--u));
  margin-left: calc(2 * var(--u));
  vertical-align: calc(-3 * var(--u));
  border-radius: 1px;
  background: var(--atm-caret);
  animation: atm-blink 1s steps(1) infinite;
}
.atm-send {
  flex: none;
  display: grid;
  place-items: center;
  width: calc(36 * var(--u));
  height: calc(36 * var(--u));
  border-radius: 50%;
  background: var(--atm-accent);
  transition: transform 200ms var(--atm-pop), filter 200ms ease;
}
.atm-send svg {
  width: calc(18 * var(--u));
  height: calc(18 * var(--u));
  fill: none;
  stroke: #fff;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.atm[data-phase="sent"] .atm-send { animation: atm-press 380ms var(--atm-ease); }
.atm[data-phase="reset"] .atm-text { opacity: 0; transition: opacity 400ms ease; }

.atm-agent {
  position: absolute;
  top: calc(196 * var(--u));
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: calc(14 * var(--u));
  transform: translateX(-50%);
}
.atm-node,
.atm-role {
  opacity: 0;
  transform: translateY(calc(10 * var(--u))) scale(0.92);
  transition: opacity 360ms ease, transform 520ms var(--atm-pop);
}
.atm[data-phase="team"] .atm-node {
  opacity: 1;
  transform: none;
  transition-delay: calc(var(--i) * 160ms);
}
.atm[data-phase="team"] .atm-role {
  opacity: 1;
  transform: none;
  transition-delay: calc(var(--i) * 160ms + 120ms);
}
.atm[data-phase="reset"] .atm-node,
.atm[data-phase="reset"] .atm-role { transform: none; transition: opacity 500ms ease; }

.atm-node {
  position: relative;
  width: calc(84 * var(--u));
  height: calc(84 * var(--u));
  padding: calc(5 * var(--u));
  border-radius: 50%;
  background: var(--atm-surface);
  box-shadow: inset 0 0 0 calc(1 * var(--u)) var(--atm-ring), var(--atm-shadow);
}
.atm-face {
  display: block;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 50%;
  background: var(--atm-face);
}
.atm-face img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; }
.atm-dot {
  position: absolute;
  right: calc(1 * var(--u));
  bottom: calc(3 * var(--u));
  width: calc(24 * var(--u));
  height: calc(24 * var(--u));
  border: calc(7 * var(--u)) solid var(--atm-dot-ring);
  border-radius: 50%;
  background: var(--atm-online);
  box-shadow: 0 0 0 calc(2 * var(--u)) var(--atm-dot-edge);
  transform: scale(0);
  transition: transform 420ms var(--atm-pop);
}
.atm[data-phase="team"] .atm-dot { transform: scale(1); transition-delay: calc(var(--i) * 160ms + 360ms); }

.atm-role {
  display: flex;
  align-items: center;
  gap: calc(10 * var(--u));
  height: calc(42 * var(--u));
  max-width: calc(184 * var(--u));
  padding: 0 calc(15 * var(--u)) 0 calc(7 * var(--u));
  border-radius: 999px;
  background: var(--atm-surface);
  box-shadow: 0 0 0 calc(1 * var(--u)) var(--atm-ring), var(--atm-shadow);
  font-size: calc(12.5 * var(--u));
  font-weight: 500;
  letter-spacing: -0.01em;
  white-space: nowrap;
  color: var(--atm-text);
}
.atm-role:not(:has(.atm-tools)) { padding-left: calc(15 * var(--u)); }
.atm-role > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.atm-tools { display: flex; }
.atm-tool {
  display: grid;
  place-items: center;
  width: calc(26 * var(--u));
  height: calc(26 * var(--u));
  border-radius: 50%;
  background: var(--atm-surface);
  box-shadow: 0 0 0 calc(1 * var(--u)) var(--atm-tool-ring), 0 calc(1.5 * var(--u)) calc(3 * var(--u)) rgba(0, 0, 0, 0.08);
}
.atm-tool + .atm-tool { margin-left: calc(-8 * var(--u)); }

@keyframes atm-blink { 50% { opacity: 0; } }
@keyframes atm-press {
  0% { transform: scale(1); }
  40% { transform: scale(0.86); }
  100% { transform: scale(1); }
}

@media (prefers-reduced-motion: reduce) {
  .atm *, .atm *::before { transition: none !important; animation: none !important; }
}

.dark .atm {
  --atm-surface: #232326;
  --atm-ring: rgba(255, 255, 255, 0.08);
  --atm-text: #ededed;
  --atm-caret: #ededed;
  --atm-halo-from: rgba(244, 114, 182, 0.16);
  --atm-halo-to: rgba(167, 139, 250, 0.16);
  --atm-dash: rgba(255, 255, 255, 0.14);
  --atm-face: #2e2e33;
  --atm-online: #3fd17a;
  --atm-dot-ring: #24392c;
  --atm-dot-edge: rgba(63, 209, 122, 0.12);
  --atm-tool-ring: rgba(255, 255, 255, 0.12);
  --atm-shadow: 0 calc(10 * var(--u)) calc(24 * var(--u)) rgba(0, 0, 0, 0.4), 0 calc(2 * var(--u)) calc(5 * var(--u)) rgba(0, 0, 0, 0.3);
}
.dark .atm-tool { background: #f4f4f5; }
</style>
