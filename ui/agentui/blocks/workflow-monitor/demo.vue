<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useTicker } from '../../../motion'
import WorkflowMonitor from './WorkflowMonitor.vue'
import type { UseCursor, UseStep } from '../../agents/computer-use/ComputerUse.vue'
import type { PhaseKind, WorkflowPhase, WorkflowRun } from '../../agents/workflow-run-timeline/workflow-run-timeline'

const steps: UseStep[] = [
  { id: 'open', label: 'Open the setup', detail: 'app.lumen.ai/setup', kind: 'open' },
  { id: 'name', label: 'Type the company name', detail: 'Lumen Labs', kind: 'type' },
  { id: 'short', label: 'Add a short form', detail: 'Lumen', kind: 'type' },
  { id: 'next', label: 'Continue', kind: 'click' },
  { id: 'tone', label: 'Choose the tone', detail: 'Friendly', kind: 'select' },
  { id: 'finish', label: 'Finish the setup', kind: 'click' },
]

// Where the pointer goes, in % of the page
const SPOT = {
  rest: { x: 84, y: 8 },
  field: { x: 10.92, y: 58.06 },
  add: { x: 45.08, y: 57.9 },
  go: { x: 48.62, y: 57.9 },
  friendly: { x: 12.79, y: 58.75 },
  continue: { x: 28, y: 87.73 },
  dashboard: { x: 28, y: 80.65 },
}
const PLUS = [0, 1, 0, 1, 1, 1, 1, 0, 1]
const CROSS = [1, 0, 1, 0, 1, 0, 1, 0, 1]
const RAIL = [2, 2, 2, 2, 3, 2, 3, 2, 3]
const TABS = [['Overview', 96, 36.3], ['Conversations', 72, 55.2], ['Knowledge', 112, 43], ['Settings', 88, 31.4]] as const
const CHART = [57.6, 72, 64.8, 86.4, 79.2, 100.8, 90, 75.6, 108, 118.8]
const labels: Partial<Record<PhaseKind, string>> = { trigger: 'Open', action: 'Click', record: 'Type', approval: 'You' }

const at = ref(0)
const status = ref<'running' | 'done'>('running')
const control = ref<'agent' | 'you'>('agent')
const cursor = ref<UseCursor>({ ...SPOT.rest, click: 0 })
const url = ref('about:blank')

// The fake page the agent works in; it starts as play() resets it, so the first frame doesn't flip
const shown = ref(false)
const screen = ref<1 | 2 | 3>(1)
const field = ref('')
const focused = ref(false)
const chips = ref<string[]>([])
const tone = ref<'Friendly' | 'Neutral'>('Neutral')
const scrolled = ref(false)
const live = ref(false)
const filled = computed(() => chips.value.length > 0)
const ready = computed(() => screen.value === 3)
// The preview takes the new tone once the step is confirmed
const voice = ref<'Friendly' | 'Neutral'>('Neutral')
const greeting = computed(() => voice.value === 'Friendly'
  ? 'Hey! I\'m the Lumen Labs assistant – what can I help you with today?'
  : 'Hi, I\'m the Lumen Labs assistant – ask me anything about our products, plans or your account.')

// The page is drawn 960px wide (820px in small windows) at the window's aspect and scaled to it
const page = ref<HTMLElement>()
const view = ref({ w: 960, h: 480, scale: 0.72 })
// Spots are % of the 960×480 page; the form is centred in the left 56%, so re-centre them on other page sizes
const MAIN = 537.6
const placed = computed<UseCursor>(() => {
  const { w, h } = view.value
  const c = cursor.value
  const x = c.x / 100 * 960
  if (x >= MAIN || (w === 960 && h === 480)) return c
  return { ...c, x: (w * 0.56 / 2 + x - MAIN / 2) / w * 100, y: (h / 2 + c.y / 100 * 480 - 240) / h * 100 }
})
let ro: ResizeObserver | undefined

// --- The log: the demo clock starts at 09:41:00 and runs in real time
const BASE = new Date(2026, 0, 12, 9, 41).getTime()
const runs = ref<WorkflowRun[]>([])
const now = ref(BASE)
const to = computed(() => BASE + Math.max(13_000, Math.ceil((now.value - BASE) / 1000) * 1000 + 1000))
let seq = 0
const root = ref<HTMLElement>()
// The story and its clock stand still together while out of view
const onScreen = useTicker(root, dt => (now.value += dt), { fps: 30 })
const clock = () => now.value
const current = () => runs.value[runs.value.length - 1]
function closeOpen(t = clock()) {
  current()?.phases.forEach((p) => {
    if (p.end == null) p.end = t
  })
}
// end null leaves the phase open
function add(kind: PhaseKind, title: string, note?: string, start = clock(), end: number | null = start) {
  current()?.phases.push({ id: `p${++seq}`, kind, title, note, start, end: end ?? undefined } as WorkflowPhase)
}
function openPage(label: string, subject: string, trigger = false) {
  const t = clock()
  closeOpen(t)
  runs.value.push({ id: `r${++seq}`, label, subject, phases: [] })
  if (trigger) add('trigger', 'Open', 'app.lumen.ai/setup', t)
  add('agent', 'Agent', undefined, t, null)
}

let run = 0
const sleep = (ms: number, id: number) => new Promise<void>((resolve, reject) => {
  const tick = () => {
    if (id !== run) return reject(new Error('stopped'))
    if (!onScreen.value) return watch(onScreen, tick, { once: true })
    if (control.value === 'you') return setTimeout(tick, 120)
    resolve()
  }
  setTimeout(tick, ms)
})
const move = (to: keyof typeof SPOT) => (cursor.value = { ...cursor.value, ...SPOT[to] })
function click(note: string) {
  cursor.value = { ...cursor.value, click: (cursor.value.click ?? 0) + 1 }
  add('action', 'Click', note)
}
async function type(text: string, id: number) {
  const start = clock()
  for (const ch of text) {
    field.value += ch
    await sleep(60, id)
  }
  add('record', 'Type', `"${text}"`, start, clock())
}

async function play(id: number) {
  shown.value = false
  url.value = 'about:blank'
  screen.value = 1
  field.value = ''
  focused.value = false
  chips.value = []
  tone.value = 'Neutral'
  voice.value = 'Neutral'
  scrolled.value = false
  live.value = false
  status.value = 'running'
  at.value = 0
  runs.value = []
  now.value = BASE
  move('rest')
  await sleep(350, id)
  url.value = 'app.lumen.ai/setup'
  shown.value = true
  openPage('Company name', 'setup/company', true)
  await sleep(640, id)
  at.value = 1

  move('field')
  scrolled.value = true
  await sleep(920, id)
  click('Company name field')
  focused.value = true
  field.value = ''
  await type('Lumen Labs', id)
  await sleep(220, id)
  at.value = 2
  move('add')
  await sleep(680, id)
  click('Add')
  chips.value = ['Lumen Labs']
  field.value = ''

  await sleep(320, id)
  await type('Lumen', id)
  await sleep(220, id)
  click('Add')
  if (!chips.value.includes('Lumen')) chips.value = [...chips.value, 'Lumen']
  field.value = ''
  await sleep(280, id)
  at.value = 3

  move('go')
  await sleep(620, id)
  click('Next')
  await sleep(100, id)
  screen.value = 2
  focused.value = false
  openPage('Tone', 'setup/tone')
  await sleep(320, id)
  at.value = 4

  move('friendly')
  await sleep(700, id)
  click('Friendly')
  tone.value = 'Friendly'
  await sleep(500, id)
  move('continue')
  await sleep(500, id)
  click('Continue')
  await sleep(100, id)
  screen.value = 3
  voice.value = tone.value
  scrolled.value = false
  openPage('Ready', 'setup/done')
  await sleep(310, id)
  at.value = 5

  move('dashboard')
  await sleep(690, id)
  click('Open dashboard')
  closeOpen()
  at.value = 6
  status.value = 'done'
  // Scrolls to the card to show it went live, then back up
  await sleep(300, id)
  scrolled.value = true
  await sleep(500, id)
  live.value = true
  await sleep(700, id)
  scrolled.value = false

  await sleep(2600, id)
  play(id).catch(() => {})
}

onMounted(() => {
  ro = new ResizeObserver(() => {
    const el = page.value
    if (!el?.offsetWidth) return
    const w = el.offsetWidth < 400 ? 820 : 960
    view.value = { w, h: w * el.offsetHeight / el.offsetWidth, scale: el.offsetWidth / w }
  })
  if (page.value) ro.observe(page.value)
  run++
  play(run).catch(() => {})
})
onBeforeUnmount(() => {
  run++
  ro?.disconnect()
})

// Taking over ends the agent's stretch on the page and starts yours; handing back starts a new one
function takeOver() {
  control.value = 'you'
  closeOpen()
  add('approval', 'You', 'You had the screen', clock(), null)
}
function handBack() {
  control.value = 'agent'
  closeOpen()
  add('agent', 'Agent', undefined, clock(), null)
}
</script>

<template>
  <div ref="root" class="mx-auto w-full max-w-[768px] px-3 py-5 min-[641px]:px-6 min-[641px]:py-8">
    <WorkflowMonitor
      title="New signup → workspace setup"
      :agent="{
        agent: { id: 'browser', name: 'Setup agent' },
        model: { name: 'Opus 5.5' },
        title: 'Setup agent at work on Lumen Labs',
        url,
        steps,
        current: at,
        status,
        cursor: placed,
        control,
        onTakeOver: takeOver,
        onHandBack: handBack,
      }"
      :runs="runs"
      :from="BASE"
      :to="to"
      :now="now"
      :labels="labels"
    >
      <template #model-logo>
        <UIcon name="i-logos-claude-icon" class="size-3" />
      </template>

      <div ref="page" class="cud absolute inset-0" :data-shown="shown || undefined">
        <div class="absolute top-0 left-0 origin-top-left" :style="{ width: `${view.w}px`, height: `${view.h}px`, transform: `scale(${view.scale})` }">
          <!-- Right: the app filling in behind the setup -->
          <div class="cud-side absolute inset-y-0 left-[56%] w-[1088px] pt-6 pl-2">
            <div class="cud-app flex w-[1080px]" :data-scrolled="scrolled || undefined">
              <aside class="flex w-[52px] shrink-0 flex-col items-center gap-[22px] px-2 py-2.5">
                <span class="grid h-8 w-9 place-items-center">
                  <span v-if="ready" :key="'logo'" class="cud-in cud-logo grid size-4 place-items-center rounded-[4px] text-[9.92px] leading-none font-medium">L</span>
                  <span v-else class="cud-bar size-4 rounded-[4px]" />
                </span>
                <span v-for="(n, i) in RAIL" :key="i" class="flex w-9 flex-col items-center gap-3">
                  <i v-for="k in n" :key="k" class="cud-bar size-2.5 rounded-[3px]" />
                </span>
              </aside>
              <section class="cud-panel mt-2 min-w-0 flex-1">
                <div class="cud-rule flex h-12 items-center gap-3 px-4">
                  <UIcon name="i-hugeicons-sidebar-left" class="cud-icon size-3.5" />
                  <i :key="ready ? 'r' : 'p'" class="cud-bar h-2 rounded-[4px]" :class="ready && 'cud-in'" :style="{ width: ready ? '36.3px' : '88px' }" />
                </div>
                <div class="cud-rule flex h-12 items-center gap-2 px-4 py-2.5">
                  <span v-for="([label, w, rw], i) in TABS" :key="label" class="cud-tab flex h-7 items-center gap-2 pr-3 pl-2.5" :data-on="ready && i === 0 ? '' : undefined">
                    <i class="cud-bar size-2.5 rounded-[3px]" />
                    <i :key="ready ? 'r' : 'p'" class="cud-bar h-2 rounded-[4px]" :class="ready && 'cud-in'" :style="{ width: `${ready ? rw : w}px` }" />
                  </span>
                </div>
                <div class="px-4 pt-5">
                  <div class="grid grid-cols-[324px_324px_324px] gap-3">
                    <div v-for="(w, i) in [64, 52, 72]" :key="i" class="cud-card h-[82px] p-4">
                      <i :key="ready && !i ? 'r' : 'p'" class="cud-bar block h-2 rounded-[4px]" :class="ready && !i && 'cud-in'" :style="{ width: ready && !i ? '292px' : `${w}px` }" />
                      <i v-if="ready && !i" :key="'src'" class="cud-in cud-bar mt-3.5 block h-2 w-11 rounded-[4px]" />
                      <i v-else class="cud-bar mt-3.5 block h-4 w-11 rounded-[5px]" />
                    </div>
                  </div>

                  <div class="mt-7 h-7">
                    <i :key="filled ? 'f' : 'p'" class="cud-bar block rounded-[4px]" :class="filled ? 'cud-in h-2 w-full' : 'h-3 w-[68px]'" />
                    <i class="cud-bar block h-2 w-[248px] rounded-[4px]" :class="filled ? 'mt-2' : 'mt-2'" />
                  </div>
                  <div class="cud-card mt-3.5 p-4">
                    <div class="flex h-7 w-[420px] items-center">
                      <span class="cud-mark grid size-4 shrink-0 place-content-center">
                        <i v-for="(on, i) in (filled ? CROSS : PLUS)" :key="i" :data-on="on ? '' : undefined" />
                      </span>
                      <span v-if="filled" :key="'name'" class="cud-in cud-strong ml-2.5 text-[13px] leading-5 font-medium whitespace-nowrap">Lumen Labs Assistant</span>
                      <i v-else class="cud-bar ml-2.5 h-2 w-[120px] rounded-[4px]" />
                      <span v-if="live" :key="'live'" class="cud-in cud-live ml-3 inline-flex h-[18px] items-center gap-1.5 rounded-[5px] px-1.5 text-[11px] leading-[11px] font-medium"><i class="cud-dot size-[5px] rounded-full" />Live</span>
                      <span v-else :key="'draft'" class="cud-in cud-chip ml-3 inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[11px] leading-[11px] font-medium">Draft</span>
                    </div>
                    <div class="cud-bubble mt-3.5 px-3.5 py-2.5" :class="filled ? 'w-[420px]' : 'h-[52px] w-7'">
                      <span v-if="filled" :key="greeting" class="cud-in cud-strong block text-[13px] leading-5">{{ greeting }}</span>
                    </div>
                    <div class="mt-3.5 flex h-5 items-center">
                      <template v-if="chips.length > 1">
                        <span :key="'aka'" class="cud-in cud-dim text-[12px] leading-5">Also answers to</span>
                        <span :key="'alias'" class="cud-in cud-alias ml-2 inline-flex h-[18px] items-center rounded-[5px] px-1.5 text-[11px] leading-[11px] font-medium">{{ chips[1] }}</span>
                      </template>
                      <template v-else>
                        <i class="cud-bar h-2 w-[88px] rounded-[4px]" />
                        <i class="cud-bar ml-1.5 h-4 w-14 rounded-[5px]" />
                      </template>
                    </div>
                  </div>

                  <div class="mt-7 h-7">
                    <i :key="filled ? 'f' : 'p'" class="cud-bar block rounded-[4px]" :class="filled ? 'cud-in h-2 w-full' : 'h-3 w-[68px]'" />
                    <i class="cud-bar mt-2 block h-2 w-[248px] rounded-[4px]" />
                  </div>
                  <div class="cud-card mt-3.5 h-[246px]">
                    <div class="cud-rule flex h-9 items-center gap-4 px-3.5">
                      <i class="cud-bar size-2.5 rounded-[3px]" />
                      <i class="cud-bar h-2 w-[88px] rounded-[4px]" />
                    </div>
                    <div class="flex gap-3.5 px-3.5 pt-3.5 pb-3">
                      <span class="flex h-[184px] w-[26px] flex-col justify-between pb-1">
                        <i v-for="n in 5" :key="n" class="cud-bar h-2 rounded-[4px]" />
                      </span>
                      <div class="cud-grid flex h-[184px] flex-1 items-end gap-1.5 pb-1">
                        <i v-for="(h, i) in CHART" :key="i" class="cud-bar w-[27.4px] shrink-0 rounded-[3px_3px_1px_1px]" :style="{ height: `${h}px` }" />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <!-- Left: the setup flow -->
          <main class="absolute inset-y-0 left-0 flex w-[56%] flex-col items-center justify-center px-6 py-5">
            <div class="flex w-[440px] flex-col items-center text-center">
              <div class="flex gap-1">
                <i v-for="n in 3" :key="n" class="h-[3px] w-4 rounded-[2px]" :class="n <= screen ? 'cud-on' : 'cud-off'" />
              </div>

              <template v-if="screen === 1">
                <h1 class="cud-title">What's your company called?</h1>
                <p class="cud-sub">Your assistant introduces itself with it. Add short forms, too.</p>
                <div class="relative mt-7 w-full">
                  <div class="relative">
                    <span class="cud-glow" />
                    <div class="cud-field relative flex h-11 items-center gap-1.5 rounded-xl pr-2 pl-3.5 text-left">
                      <span class="min-w-0 flex-1 truncate text-[13px]" :class="field ? 'cud-strong' : 'cud-dim'">{{ field || (chips.length ? 'Add a short form' : 'Lumen Labs') }}<i v-if="focused" class="cud-caret" /></span>
                      <span class="cud-btn grid size-7 place-items-center rounded-lg" :class="!field && 'opacity-45'">
                        <svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 5v14M19 12H5" /></svg>
                      </span>
                      <span class="cud-solid grid size-7 place-items-center rounded-lg transition-opacity" :class="!field && !chips.length && 'opacity-50'">
                        <UIcon name="i-hugeicons-arrow-right-02" class="size-3.5" />
                      </span>
                    </div>
                  </div>
                  <ul class="m-0 mt-2.5 flex h-[26px] list-none justify-center gap-1.5 p-0">
                    <li v-for="c in chips" :key="c" class="cud-in cud-field flex items-center rounded-[7px] pr-1 pl-[9px]">
                      <span class="cud-strong text-[13px] leading-5 font-medium">{{ c }}</span>
                      <span class="cud-dim grid size-[18px] place-items-center">
                        <UIcon name="i-lucide-x" class="size-3" />
                      </span>
                    </li>
                  </ul>
                  <!-- Hangs below the block so the centred layout doesn't shift -->
                  <p class="cud-dim absolute inset-x-0 top-full m-0 mt-3 h-4 text-[12px] leading-4">
                    <span v-if="chips.length > 1" class="cud-in inline-block">The first name is the one your assistant uses</span>
                  </p>
                </div>
              </template>

              <template v-else-if="screen === 2">
                <h1 class="cud-title">How should your assistant sound?</h1>
                <p class="cud-sub">Give it a name, a voice and someone to ask.</p>
                <div class="mt-7 w-full text-left text-[13px] leading-5 font-medium">
                  <p class="cud-strong m-0">Name</p>
                  <div class="cud-field cud-strong mt-2 flex h-9 items-center rounded-lg px-3 font-normal">Lumen Labs Assistant</div>
                  <p class="cud-strong m-0 mt-[18px]">Tone</p>
                  <div class="cud-seg mt-2 grid h-[34px] grid-cols-3 gap-0.5 rounded-lg p-0.5">
                    <span v-for="t in ['Friendly', 'Neutral', 'Formal']" :key="t" class="grid place-items-center rounded-md" :data-on="tone === t || undefined">{{ t }}</span>
                  </div>
                  <p class="cud-strong m-0 mt-[18px]">Reply length</p>
                  <div class="cud-seg mt-2 grid h-[34px] grid-cols-3 gap-0.5 rounded-lg p-0.5">
                    <span v-for="t in ['Short', 'Balanced', 'Detailed']" :key="t" class="grid place-items-center rounded-md" :data-on="t === 'Balanced' || undefined">{{ t }}</span>
                  </div>
                  <div class="cud-solid mt-[22px] flex h-9 items-center justify-center gap-1.5 rounded-lg">
                    Continue
                    <UIcon name="i-hugeicons-arrow-right-02" class="size-3.5" />
                  </div>
                </div>
              </template>

              <template v-else>
                <h1 class="cud-title">Your assistant is ready</h1>
                <p class="cud-sub">Here's what it knows. You can change all of it later.</p>
                <dl class="m-0 mt-7 grid w-full gap-1 text-left text-[13px] leading-5">
                  <div v-for="row in ['Learns from', 'Name', 'Voice', 'Hands over to']" :key="row" class="flex h-9 items-center gap-3">
                    <dt class="cud-dim w-28 shrink-0">{{ row }}</dt>
                    <dd class="cud-strong m-0 flex items-center gap-2 font-medium">
                      <template v-if="row === 'Learns from'">lumen-labs.io</template>
                      <template v-else-if="row === 'Name'">
                        <span class="cud-mark grid size-4 place-content-center"><i v-for="(on, i) in CROSS" :key="i" :data-on="on ? '' : undefined" /></span>Lumen Labs Assistant
                      </template>
                      <template v-else-if="row === 'Voice'">{{ tone }}, balanced replies</template>
                      <template v-else>Nobody – it answers itself</template>
                    </dd>
                  </div>
                </dl>
                <div class="cud-solid mt-[22px] flex h-9 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] leading-5 font-medium">
                  Open dashboard
                  <UIcon name="i-hugeicons-arrow-right-02" class="size-3.5" />
                </div>
              </template>
            </div>
          </main>
        </div>
      </div>
    </WorkflowMonitor>
  </div>
</template>

<style>
.cud {
  --cud-bg: #fff;
  --cud-app: #f8f8f8;
  --cud-panel: #fff;
  --cud-strong: rgb(0 0 0 / 0.88);
  --cud-sub: rgb(0 0 0 / 0.61);
  --cud-dim: rgb(0 0 0 / 0.45);
  --cud-bar: rgb(0 0 0 / 0.05);
  --cud-line: rgb(0 0 0 / 0.06);
  --cud-faint: rgb(0 0 0 / 0.02);
  --cud-off: rgb(0 0 0 / 0.06);
  --cud-solid: rgb(0 0 0 / 0.88);
  --cud-solid-fg: #fcfcfc;
  --cud-field: #fff;
  --cud-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --cud-mark: rgb(0 96 226 / 0.78);
  --cud-chip: rgb(0 0 0 / 0.06);
  --cud-blue: #0190fe;
  --cud-green: #1f8a52;
  --cud-glow: 0.32;
  background: var(--cud-bg);
  opacity: 0;
  font-family: inherit;
}
.dark .cud,
[data-theme='dark'] .cud {
  --cud-bg: #0f0f10;
  --cud-app: #0e0e10;
  --cud-panel: #18181a;
  --cud-strong: rgb(255 255 255 / 0.92);
  --cud-sub: rgb(255 255 255 / 0.6);
  --cud-dim: rgb(255 255 255 / 0.42);
  --cud-bar: rgb(255 255 255 / 0.06);
  --cud-line: rgb(255 255 255 / 0.07);
  --cud-faint: rgb(255 255 255 / 0.016);
  --cud-off: rgb(255 255 255 / 0.07);
  --cud-solid: rgb(255 255 255 / 0.92);
  --cud-solid-fg: #111;
  --cud-field: #18181a;
  --cud-raise: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.3);
  --cud-mark: rgb(77 141 255 / 0.85);
  --cud-chip: rgb(255 255 255 / 0.07);
  --cud-blue: #4fb0fe;
  --cud-green: #7dcf9f;
  --cud-glow: 0.22;
}
.cud[data-shown] { opacity: 1; transition: opacity 300ms ease; }
.cud-strong { color: var(--cud-strong); }
.cud-dim { color: var(--cud-dim); }
.cud-bar { display: block; background: var(--cud-bar); }
.cud-on { background: var(--cud-strong); }
.cud-off { background: var(--cud-off); }
.cud-title { margin: 20px 0 0; font-size: 24px; line-height: 32px; font-weight: 500; letter-spacing: -0.24px; color: var(--cud-strong); }
.cud-sub { margin: 6px 0 0; font-size: 13px; line-height: 20px; color: var(--cud-sub); }
.cud-field { background: var(--cud-field); box-shadow: var(--cud-raise); }
.cud-btn { background: var(--cud-field); box-shadow: var(--cud-raise); color: var(--cud-strong); transition: opacity 160ms ease; }
.cud-solid { background: var(--cud-solid); color: var(--cud-solid-fg); }
.cud-glow {
  position: absolute;
  inset: -14px -24px;
  border-radius: 40px;
  background: radial-gradient(40% 70% at 18% 60%, var(--cud-blue), transparent 70%), radial-gradient(40% 70% at 52% 50%, #b98af0, transparent 70%), radial-gradient(40% 70% at 86% 45%, #f06db5, transparent 70%);
  filter: blur(28px);
  opacity: var(--cud-glow);
  animation: cud-drift 9s ease-in-out infinite alternate;
}
.cud-caret {
  display: inline-block;
  width: 1px;
  height: 15px;
  margin-left: 1px;
  vertical-align: -3px;
  background: currentColor;
  animation: cud-blink 1s steps(1) infinite;
}
.cud-seg { background: var(--cud-off); color: var(--cud-sub); }
.cud-seg > span { transition: background-color 240ms ease, box-shadow 240ms ease, color 240ms ease; }
.cud-seg > span[data-on] { background: var(--cud-field); box-shadow: var(--cud-raise); color: var(--cud-strong); }
.cud-side { mask-image: linear-gradient(#0000 0, #000 20px, #000 64%, #0000 96%); }
.cud-app {
  border-radius: 12px 0 0;
  background: var(--cud-app);
  box-shadow: var(--cud-raise);
  transition: transform 1.1s cubic-bezier(0.65, 0, 0.35, 1);
}
.cud-app[data-scrolled] { transform: translateY(-138px); }
.cud-panel { border-radius: 10px 0 0 10px; background: var(--cud-panel); box-shadow: var(--cud-raise); }
.cud-rule { box-shadow: inset 0 -0.5px 0 var(--cud-line); }
.cud-icon { color: var(--cud-dim); }
.cud-tab { border-radius: 7px; box-shadow: 0 0 0 0.5px var(--cud-line); }
.cud-tab[data-on] { background: var(--cud-faint); }
.cud-card { border-radius: 10px; box-shadow: 0 0 0 0.5px var(--cud-line); }
.cud-logo { background: var(--cud-solid); color: var(--cud-solid-fg); }
.cud-mark { grid-template-columns: repeat(3, 3px); grid-auto-rows: 3px; gap: 1.5px; }
.cud-mark i { border-radius: 0.75px; background: var(--cud-mark); opacity: 0; }
.cud-mark i[data-on] { opacity: 1; }
.cud-chip { background: var(--cud-chip); color: var(--cud-sub); }
.cud-live { background: color-mix(in srgb, var(--cud-green) 14%, transparent); color: var(--cud-green); }
.cud-dot { background: currentColor; animation: cud-pulse 1.4s ease-in-out infinite; }
.cud-alias { background: color-mix(in srgb, var(--cud-blue) 10%, transparent); color: var(--cud-blue); }
.cud-bubble { border-radius: 4px 12px 12px; background: var(--cud-faint); box-shadow: 0 0 0 0.5px var(--cud-line); }
.cud-grid { background: repeating-linear-gradient(var(--cud-line) 0, var(--cud-line) 1px, transparent 1px, transparent 25%); }
.cud-in { animation: cud-in 420ms cubic-bezier(0.23, 1, 0.32, 1) backwards; }
@keyframes cud-in { from { opacity: 0; transform: translateY(4px) scale(0.96); filter: blur(2px); } }
@keyframes cud-blink { 50% { opacity: 0; } }
@keyframes cud-pulse { 50% { opacity: 0.35; } }
@keyframes cud-drift { to { transform: translateX(12px) scale(1.04); } }
@media (prefers-reduced-motion: reduce) {
  .cud *, .cud { animation: none !important; transition: none !important; }
}
</style>
