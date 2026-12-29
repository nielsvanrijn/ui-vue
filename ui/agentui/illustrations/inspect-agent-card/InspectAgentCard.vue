<script lang="ts">
export interface InspectTool {
  /** Iconify name, drawn in a 16px tile */
  icon: string
  class?: string
}
export interface InspectAgent {
  name: string
  model: string
  /** Iconify name of the avatar mark */
  avatar: string
  avatarClass?: string
  tools: InspectTool[]
  task: string
  status: 'running' | 'done'
  cost: string
  time: string
}

const DEFAULT_AGENT: InspectAgent = {
  name: 'Coder',
  model: 'GPT-6 Sol',
  avatar: 'i-simple-icons-openai',
  tools: [{ icon: 'i-simple-icons-github' }, { icon: 'i-simple-icons-stripe', class: 'text-[#635BFF]' }],
  task: 'Build the page and wire up checkout',
  status: 'running',
  cost: '$0.42',
  time: '48s',
}
const DEFAULT_ABOVE: InspectAgent = {
  name: 'Researcher',
  model: 'Sonnet 5.5',
  avatar: 'i-simple-icons-claude',
  avatarClass: 'text-[#D97757]',
  tools: [{ icon: 'i-simple-icons-notion' }, { icon: 'i-logos-slack-icon' }],
  task: 'Compare the pricing of five competitors',
  status: 'done',
  cost: '$0.18',
  time: '55s',
}

// The tilt as measured on the original: perspective(1100px) plus a rotation, as one matrix
const TILT = [0.963063, -0.0145174, 0.268884, -0.00024444, -0.118249, 0.874312, 0.47074, -0.000427946, -0.241922, -0.485148, 0.840301, -0.00076391, 0, 0, 0, 1]
// Mirroring flips every entry that mixes x with another axis
const MIRROR = TILT.map((v, i) => ([1, 2, 3, 4, 8, 12].includes(i) ? -v : v))

const ROWS = ['Header', 'Task', 'Meta'] as const
const PAD = 10
// Measured on the original: the selection stays 560ms longer than `hold`, 300ms pass before the next row and it shows 30ms after that
const STAY = 560
const GAP = 300
const SETTLE = 30
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useOnScreen } from '../../../motion'

export interface InspectAgentCardProps {
  /** The card: name, model, avatar, tools, task, status, cost and time */
  agent?: InspectAgent
  /** The card faded out above it; `null` leaves it out */
  above?: InspectAgent | null
  /** Walks the selection through the rows; `false` holds it on the header */
  playing?: boolean
  /** How long the selection stays on a row, in ms */
  hold?: number
  /** Wait before the first selection, in ms */
  delay?: number
  /** Tilted the other way and fading out to the left */
  mirror?: boolean
  /** No tilt */
  flat?: boolean
}

const props = withDefaults(defineProps<InspectAgentCardProps>(), {
  agent: () => DEFAULT_AGENT,
  above: () => DEFAULT_ABOVE,
  playing: true,
  hold: 1600,
  delay: 600,
  mirror: false,
  flat: false,
})

const card = ref<HTMLElement>()
const rowEls: Record<string, HTMLElement | null> = {}
const at = ref(0)
const shown = ref(false)
const frame = ref({ top: 0, height: 50, width: 236 })

const tilt = computed(() => (props.flat ? 'none' : `matrix3d(${(props.mirror ? MIRROR : TILT).join(',')})`))

function measure() {
  const row = rowEls[ROWS[at.value]!]
  if (!row) return
  frame.value = { top: row.offsetTop - PAD, height: row.offsetHeight + PAD * 2, width: Math.round(row.offsetWidth) }
}

const onScreen = useOnScreen(card)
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

// Out of view it finishes its row and waits to start the next one
function step() {
  timers = []
  waiting = !onScreen.value
  if (waiting) return
  measure()
  // The frame moves to the new row while hidden, then fades in a moment later
  later(() => {
    shown.value = true
    later(() => {
      shown.value = false
      later(() => {
        at.value = (at.value + 1) % ROWS.length
        step()
      }, GAP)
    }, STAY + props.hold)
  }, SETTLE)
}

function run() {
  clear()
  at.value = 0
  if (!props.playing || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    measure()
    shown.value = true
    return
  }
  shown.value = false
  later(step, props.delay)
}

onMounted(run)
watch(onScreen, () => waiting && step())
watch(() => [props.playing, props.hold, props.delay], run)
onBeforeUnmount(clear)
</script>

<template>
  <div class="ui-iac" :data-mirror="mirror || undefined" aria-hidden="true">
    <div class="ui-iac__stage" :style="{ transform: tilt }">
      <div class="ui-iac__main">
        <div v-if="above" class="ui-iac__above">
          <div class="ui-iac__card">
            <div class="ui-iac__top">
              <span class="ui-iac__avatar"><UIcon :name="above.avatar" :class="['size-[15px]', above.avatarClass]" /></span>
              <span class="ui-iac__who">
                <span class="ui-iac__name">{{ above.name }}</span>
                <span class="ui-iac__model">{{ above.model }}</span>
              </span>
              <span class="ui-iac__status" :data-status="above.status">
                <svg v-if="above.status === 'done'" width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13.5 9.5 18 19 6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
                <svg v-else class="ui-iac__spin" width="12" height="12" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2.5" opacity="0.25" /><path d="M12 4a8 8 0 0 1 8 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg>
                {{ above.status === 'done' ? 'Done' : 'Running' }}
              </span>
            </div>
            <p class="ui-iac__task">
              <span class="ui-iac__tools"><span v-for="(t, i) in above.tools" :key="i" class="ui-iac__tool"><UIcon :name="t.icon" :class="['size-[11px]', t.class]" /></span></span>{{ above.task }}
            </p>
            <div class="ui-iac__meta">
              <span class="ui-iac__cost">{{ above.cost }} <span class="ui-iac__time">· {{ above.time }}</span></span>
            </div>
          </div>
        </div>

        <div ref="card" class="ui-iac__card" data-main>
          <div :ref="el => { rowEls.Header = el as HTMLElement | null }" class="ui-iac__top">
            <span class="ui-iac__avatar"><UIcon :name="agent.avatar" :class="['size-[15px]', agent.avatarClass]" /></span>
            <span class="ui-iac__who">
              <span class="ui-iac__name">{{ agent.name }}</span>
              <span class="ui-iac__model">{{ agent.model }}</span>
            </span>
            <span class="ui-iac__status" :data-status="agent.status">
              <svg v-if="agent.status === 'done'" width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M5 13.5 9.5 18 19 6.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
              <svg v-else class="ui-iac__spin" width="12" height="12" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="2.5" opacity="0.25" /><path d="M12 4a8 8 0 0 1 8 8" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" /></svg>
              {{ agent.status === 'done' ? 'Done' : 'Running' }}
            </span>
          </div>
          <p :ref="el => { rowEls.Task = el as HTMLElement | null }" class="ui-iac__task">
            <span class="ui-iac__tools"><span v-for="(t, i) in agent.tools" :key="i" class="ui-iac__tool"><UIcon :name="t.icon" :class="['size-[11px]', t.class]" /></span></span>{{ agent.task }}
          </p>
          <div :ref="el => { rowEls.Meta = el as HTMLElement | null }" class="ui-iac__meta">
            <span class="ui-iac__cost">{{ agent.cost }} <span class="ui-iac__time">· {{ agent.time }}</span></span>
          </div>
        </div>
      </div>

      <div class="ui-iac__marks">
        <div class="ui-iac__select" :data-shown="shown || undefined">
          <span class="ui-iac__frame" :style="{ top: `${frame.top}px`, height: `${frame.height}px` }">
            <span class="ui-iac__box" />
            <span class="ui-iac__tag">
              <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"><path d="M2 3.5h8M2 6h8M2 8.5h5" /></svg>
              {{ ROWS[at] }}
            </span>
            <span class="ui-iac__handle ui-iac__handle--tl" />
            <span class="ui-iac__handle ui-iac__handle--tr" />
            <span class="ui-iac__handle ui-iac__handle--br" />
            <span class="ui-iac__handle ui-iac__handle--bl" />
            <span class="ui-iac__badge ui-iac__badge--pad-top">10</span>
            <span class="ui-iac__badge ui-iac__badge--pad-side">10</span>
          </span>
          <span class="ui-iac__guide" />
          <!-- The last row has nothing below it, so no gap to show -->
          <span v-if="at < ROWS.length - 1" class="ui-iac__badge ui-iac__badge--red" :style="{ top: `${frame.top + frame.height + 5.5}px` }">0</span>
          <span class="ui-iac__size" :style="{ top: `${frame.top + frame.height + 7}px` }">W Fill <b>{{ frame.width }}px</b></span>
          <svg class="ui-iac__cursor" viewBox="0 0 24 24" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" :style="{ top: `${frame.top + frame.height - 20}px` }">
            <path d="M6 14V4a2 2 0 0 1 4 0v5a2 2 0 0 1 4 0v1a2 2 0 0 1 4 0v1a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15Z" fill="#fff" />
            <path d="M22 14a8 8 0 0 1-8 8m4-11v-1a2 2 0 0 0-2-2a2 2 0 0 0-2 2m0 0V9a2 2 0 0 0-2-2a2 2 0 0 0-2 2v1m0-.5V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v10M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" stroke="currentColor" />
          </svg>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.ui-iac {
  --ui-iac-ink: rgba(0, 0, 0, 0.61);
  --ui-iac-strong: #000;
  --ui-iac-quiet: rgba(0, 0, 0, 0.45);
  --ui-iac-cost: rgba(0, 0, 0, 0.88);
  --ui-iac-card: #fff;
  --ui-iac-tile-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --ui-iac-shadow: var(--ui-iac-tile-shadow), 0 18px 40px -10px rgba(0, 0, 0, 0.12), 0 40px 80px -24px rgba(0, 0, 0, 0.1);
  --ui-iac-above-shadow: var(--ui-iac-tile-shadow), 0 2px 4px -2px rgba(0, 0, 0, 0.04);
  --ui-iac-run: rgba(0, 109, 203, 0.95);
  --ui-iac-run-bg: rgba(0, 143, 245, 0.098);
  --ui-iac-done: rgba(0, 125, 46, 0.88);
  --ui-iac-done-bg: rgba(0, 164, 51, 0.098);
  --ui-iac-blue: #4f8ff7;
  --ui-iac-red: #ff3b30;
  --ui-iac-handle: #fff;
  --ui-iac-ease: cubic-bezier(0.22, 1, 0.36, 1);
  position: relative;
  box-sizing: border-box;
  width: 394px;
  height: 438px;
  padding: 168px 0 56px 64px;
  color: var(--ui-iac-ink);
  font-size: 13px;
  line-height: 20px;
  pointer-events: none;
  user-select: none;
  -webkit-font-smoothing: antialiased;
  mask-image: linear-gradient(90deg, #000 74%, transparent), linear-gradient(#000 40%, transparent 82%);
  mask-composite: intersect;
}
.ui-iac[data-mirror] { mask-image: linear-gradient(270deg, #000 74%, transparent), linear-gradient(#000 40%, transparent 82%); }
.ui-iac *, .ui-iac *::before, .ui-iac *::after { box-sizing: border-box; }
.ui-iac__stage { position: relative; width: 330px; padding: 22px 0 0 10px; transform-origin: 0 0; }
.ui-iac__main { position: relative; }
.ui-iac__above {
  position: absolute;
  inset: -118px -24px 158px -56px;
  padding: 0 40px 40px;
  mask-image: linear-gradient(transparent 15%, #000 85%);
}
.ui-iac__card {
  position: relative;
  display: grid;
  gap: 6px;
  width: 320px;
  padding: 10px 10px 8px;
  border-radius: 8px;
  background: var(--ui-iac-card);
  box-shadow: var(--ui-iac-above-shadow);
}
.ui-iac__card[data-main] { gap: 14px 6px; padding-bottom: 72px; box-shadow: var(--ui-iac-shadow); }
.ui-iac__card > * { max-width: 236px; }
.ui-iac__top { display: flex; align-items: center; gap: 8px; height: 30px; }
.ui-iac__avatar, .ui-iac__tool {
  display: grid;
  place-items: center;
  flex: none;
  border-radius: 6px;
  background: var(--ui-iac-card);
  box-shadow: var(--ui-iac-tile-shadow);
  color: var(--ui-iac-strong);
}
.ui-iac__avatar { width: 22px; height: 22px; }
.ui-iac__who { display: grid; flex: 1; min-width: 0; }
.ui-iac__name, .ui-iac__model { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ui-iac__name { color: var(--ui-iac-strong); font-weight: 500; line-height: 16px; }
.ui-iac__model { color: var(--ui-iac-quiet); font-size: 11px; line-height: 14px; }
.ui-iac__status {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 18px;
  padding: 0 6px 0 4px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}
.ui-iac__status[data-status="running"] { background: var(--ui-iac-run-bg); color: var(--ui-iac-run); }
.ui-iac__status[data-status="done"] { background: var(--ui-iac-done-bg); color: var(--ui-iac-done); }
.ui-iac__spin { animation: ui-iac-spin 0.9s linear infinite; }
.ui-iac__task { display: flow-root; height: 32px; margin: 0; overflow: hidden; font-size: 12px; line-height: 16px; }
.ui-iac__tools { display: inline-flex; margin-right: 6px; vertical-align: top; }
.ui-iac__tool { width: 16px; height: 16px; border-radius: 4px; }
.ui-iac__tool + .ui-iac__tool { margin-left: -4px; }
.ui-iac__meta { display: flex; align-items: center; height: 20px; }
.ui-iac__cost { color: var(--ui-iac-cost); font-size: 11px; font-weight: 500; line-height: 16px; font-variant-numeric: tabular-nums; }
.ui-iac__time { color: var(--ui-iac-quiet); font-weight: 400; }

/* The selection: frame, handles, tag and numbers come in one after another */
.ui-iac__marks { position: absolute; inset: 22px 0 0 10px; z-index: 2; }
.ui-iac__select { position: absolute; inset: 0; }
.ui-iac__frame { position: absolute; left: 0; right: 0; }
.ui-iac__select > *,
.ui-iac__frame > * {
  opacity: 0;
  transform: scale(0.94);
  transition: opacity 160ms, transform 160ms;
}
.ui-iac__select > .ui-iac__guide { transform: scaleY(0); transform-origin: top; }
.ui-iac__select > .ui-iac__cursor { transform: translate(7.8px, 7.8px); }
.ui-iac__frame { opacity: 1; transform: none; }
.ui-iac__select[data-shown] > *,
.ui-iac__select[data-shown] .ui-iac__frame > * {
  opacity: 1;
  transform: none;
  transition: opacity 220ms var(--d, 0s), transform 260ms var(--ui-iac-ease) var(--d, 0s);
}
.ui-iac__box { position: absolute; inset: 0; box-shadow: inset 0 0 0 1px var(--ui-iac-blue); --d: 90ms; }
.ui-iac__box::before {
  content: "";
  position: absolute;
  inset: 0;
  background: repeating-linear-gradient(135deg, color-mix(in srgb, var(--ui-iac-blue) 30%, transparent) 0 0.6px, transparent 0.6px 3.5px);
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  padding: 10px;
}
.ui-iac__box::after {
  content: "";
  position: absolute;
  inset: 10px;
  border: 0.77px dashed color-mix(in srgb, var(--ui-iac-blue) 85%, transparent);
  border-radius: 4px;
}
.ui-iac__tag {
  position: absolute;
  top: -17px;
  left: -0.5px;
  display: flex;
  align-items: center;
  gap: 3px;
  height: 14px;
  padding: 0 5px 0 4px;
  border-radius: 3px;
  background: var(--ui-iac-blue);
  color: #fff;
  font-size: 9px;
  font-weight: 500;
  line-height: 9px;
  --d: 200ms;
}
.ui-iac__tag svg { width: 8px; height: 8px; }
.ui-iac__handle {
  position: absolute;
  width: 4px;
  height: 4px;
  border: 0.77px solid var(--ui-iac-blue);
  background: var(--ui-iac-handle);
  --d: 160ms;
}
.ui-iac__handle--tl { top: -1.5px; left: -1.5px; }
.ui-iac__handle--tr { top: -1.5px; right: -1.5px; }
.ui-iac__handle--br { bottom: -1.5px; right: -1.5px; }
.ui-iac__handle--bl { bottom: -1.5px; left: -1.5px; }
.ui-iac__badge {
  position: absolute;
  z-index: 1;
  min-width: 13px;
  height: 13px;
  padding: 0 3px;
  border-radius: 3px;
  background: var(--ui-iac-blue);
  color: #fff;
  font-size: 8.5px;
  font-weight: 500;
  line-height: 13px;
  text-align: center;
  --d: 250ms;
}
.ui-iac__badge--pad-top { top: -1.5px; left: 196px; }
.ui-iac__badge--pad-side { top: calc(50% - 6.5px); left: -1.5px; }
.ui-iac__badge--red { left: -1.5px; background: var(--ui-iac-red); --d: 300ms; }
.ui-iac__guide {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 10px;
  width: 1px;
  background: repeating-linear-gradient(var(--ui-iac-red) 0 3px, transparent 3px 6px);
  --d: 280ms;
}
.ui-iac__guide::before,
.ui-iac__guide::after {
  content: "";
  position: absolute;
  left: -3px;
  width: 7px;
  height: 1px;
  background: var(--ui-iac-red);
}
.ui-iac__guide::before { top: 0; }
.ui-iac__guide::after { bottom: 0; }
.ui-iac__size {
  position: absolute;
  left: 196px;
  height: 14px;
  padding: 0 5px;
  border-radius: 3px;
  background: var(--ui-iac-blue);
  color: rgba(255, 255, 255, 0.75);
  font-size: 9px;
  line-height: 14px;
  white-space: nowrap;
  --d: 300ms;
}
.ui-iac__size b { color: #fff; font-weight: 500; }
.ui-iac__cursor {
  position: absolute;
  left: 200px;
  z-index: 2;
  width: 18px;
  height: 18px;
  color: #111;
  filter: drop-shadow(0 1px 1px rgba(0, 0, 0, 0.25));
}

@keyframes ui-iac-spin { to { transform: rotate(360deg); } }

@media (prefers-reduced-motion: reduce) {
  .ui-iac__spin { animation: none; }
  .ui-iac__select > *, .ui-iac__frame > * { transition: none !important; }
}

.dark .ui-iac {
  --ui-iac-ink: rgba(255, 255, 255, 0.62);
  --ui-iac-strong: #fff;
  --ui-iac-quiet: rgba(255, 255, 255, 0.45);
  --ui-iac-cost: rgba(255, 255, 255, 0.92);
  --ui-iac-card: #1c1c1f;
  --ui-iac-tile-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --ui-iac-run: #7ab4ff;
  --ui-iac-run-bg: rgba(59, 130, 246, 0.18);
  --ui-iac-done: #5fd38a;
  --ui-iac-done-bg: rgba(34, 197, 94, 0.16);
  --ui-iac-blue: #3b82f6;
  --ui-iac-handle: #19191b;
}
</style>
