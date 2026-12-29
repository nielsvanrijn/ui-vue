<script lang="ts">
/** Opened on more subagents than this, what is already there stands still */
const STILL = 60
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import RunAvatar from './RunAvatar.vue'
import { formatRunTime, plural, runIcon, type AgentRun, type RunAgent, type RunStat, type RunState } from './run'

export interface MultiAgentRunProps {
  /** The goal all of them work on */
  title: string
  /** One lead with its subagents each; the list follows the end */
  runs: AgentRun[]
  state?: RunState
  startedAt?: number | Date
  endedAt?: number | Date
  /** Your own numbers next to the clock – two fit well */
  stats?: RunStat[]
  /** The list's height in px, at least 120 */
  height?: number
  /** Without it there is no button while it runs */
  onStop?: () => void
  /** Without it there is no button once the run is over */
  onRestart?: () => void
}

const props = withDefaults(defineProps<MultiAgentRunProps>(), { state: 'running', stats: () => [], height: 336 })

const uid = useId()
const running = computed(() => props.state === 'running')
const everyone = computed(() => props.runs.flatMap(r => r.agents))
const atWork = (list: RunAgent[]) => (running.value ? list.filter(a => a.state === 'working').length : 0)
const finished = computed(() => everyone.value.filter(a => a.state === 'done').length)

const summary = computed(() => {
  if (!props.runs.length) return 'No agents yet'
  const n = everyone.value.length
  return n ? `${plural(props.runs.length, 'agent')} with ${plural(n, 'subagent')}` : plural(props.runs.length, 'agent')
})
const tag = computed(() => {
  if (props.state === 'done') return 'Done'
  if (props.state === 'stopped') return 'Stopped'
  const n = atWork(everyone.value)
  return n ? `${n} at work` : 'Planning'
})
const news = computed(() => {
  if (running.value) return ''
  return `${props.title} ${props.state === 'done' ? 'is done' : 'was stopped'}, ${finished.value} of ${plural(everyone.value.length, 'subagent')} finished`
})

const statusOf = (a: RunAgent) => (a.state === 'working' && !running.value ? (props.state === 'done' ? 'done' : 'stopped') : a.state ?? 'queued')
const SPOKEN = { queued: 'queued', working: 'at work', done: 'done', stopped: 'stopped' }
const spoken = (a: RunAgent) => `${a.name}, ${SPOKEN[statusOf(a)]}${a.task ? `: ${a.task}` : ''}`
const resultOf = (r: AgentRun) => (r.result && r.agents.length && r.agents.every(a => a.state === 'done') ? r.result : undefined)

const folded = ref(new Set<string>())
function toggle(r: AgentRun) {
  if (!r.agents.length) return
  const next = new Set(folded.value)
  if (!next.delete(r.id)) next.add(r.id)
  folded.value = next
}

// What a long run opens with doesn't animate in
const still = new Set(everyone.value.length > STILL ? props.runs.flatMap(r => [r.id, ...r.agents.map(a => `${r.id}/${a.id}`)]) : [])

/* ---------- Clock ---------- */

const now = ref<number>()
let clock: ReturnType<typeof setInterval> | undefined
const elapsed = computed(() => {
  if (props.startedAt == null) return 0
  const end = props.endedAt != null ? +props.endedAt : now.value ?? +props.startedAt
  return end - +props.startedAt
})
function wind() {
  clearInterval(clock)
  now.value = Date.now()
  if (running.value && props.startedAt != null && props.endedAt == null) clock = setInterval(() => (now.value = Date.now()), 100)
}

/* ---------- Following the newest work ---------- */

const scroller = ref<HTMLElement>()
const content = ref<HTMLElement>()
const following = ref(true)
const scrolls = ref(false)
const above = ref(false)
const below = ref(false)
let glide = 0
let placed = -1
let tall = 0

const bottom = (s: HTMLElement) => s.scrollHeight - s.clientHeight
function look() {
  const s = scroller.value
  if (!s) return
  scrolls.value = bottom(s) > 1
  above.value = s.scrollTop > 2
  below.value = bottom(s) - s.scrollTop > 2
}
function halt() {
  cancelAnimationFrame(glide)
  glide = 0
}
/** Moves towards the live end, so agents that arrive on the way just lengthen the glide */
function follow() {
  const s = scroller.value
  if (!s || !following.value || glide) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    s.scrollTop = placed = bottom(s)
    return
  }
  let last = performance.now()
  let at = placed = s.scrollTop
  tall = s.scrollHeight
  const step = (time: number) => {
    // Rows closing above the view move the scroll position along
    if (s.scrollHeight !== tall && Math.abs(s.scrollTop - placed) > 1) at = s.scrollTop
    const left = bottom(s) - at
    at += left * (1 - Math.exp(-Math.min(64, Math.max(0, time - last)) / 90))
    last = time
    const there = Math.abs(bottom(s) - at) < 0.6
    s.scrollTop = there ? bottom(s) : at
    placed = s.scrollTop
    tall = s.scrollHeight
    glide = there ? 0 : requestAnimationFrame(step)
  }
  glide = requestAnimationFrame(step)
}
function onScroll() {
  const s = scroller.value
  if (!s) return
  look()
  // Dragging the scrollbar moves it without a wheel or touch
  if (glide && s.scrollHeight === tall && s.scrollTop < placed - 2) letGo()
  if (!glide) following.value = bottom(s) - s.scrollTop < 24
}
function letGo() {
  halt()
  following.value = false
}
function onWheel(e: WheelEvent) {
  if (e.deltaY < 0 && scrolls.value) letGo()
}
function onFocus(e: FocusEvent) {
  if (scrolls.value && (e.target as HTMLElement).matches(':focus-visible')) letGo()
}
function onKey(e: KeyboardEvent) {
  if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) letGo()
}
function jump() {
  following.value = true
  follow()
}

let sizes: ResizeObserver | undefined
onMounted(() => {
  wind()
  watch(() => [props.state, props.startedAt, props.endedAt], wind)
  if (scroller.value) scroller.value.scrollTop = placed = still.size ? bottom(scroller.value) : 0
  sizes = new ResizeObserver(() => {
    look()
    follow()
  })
  if (content.value) sizes.observe(content.value)
  if (scroller.value) sizes.observe(scroller.value)
})
// A run that starts over is followed from its first agent again
watch(() => props.runs.length, async (n, before) => {
  if (n >= before) return
  halt()
  following.value = true
  folded.value = new Set([...folded.value].filter(id => props.runs.some(r => r.id === id)))
  await nextTick()
  follow()
})
onBeforeUnmount(() => {
  clearInterval(clock)
  halt()
  sizes?.disconnect()
})

const over = computed(() => !running.value)
const hasButton = computed(() => !!(over.value ? props.onRestart : props.onStop))
</script>

<template>
  <section class="mar" :aria-labelledby="`${uid}-title`">
    <header class="mar-head">
      <span class="mar-headline">
        <h3 :id="`${uid}-title`" class="mar-title" dir="auto" :title="title">{{ title }}</h3>
        <span class="mar-sub" dir="auto">{{ summary }}</span>
      </span>
      <span class="mar-tag mar-state" :data-blue="(running && atWork(everyone) > 0) || undefined">
        <svg v-if="running" class="mar-turn" viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
          <circle cx="6" cy="6" r="4.6" opacity="0.22" />
          <circle cx="6" cy="6" r="4.6" pathLength="100" stroke-dasharray="32 68" stroke-linecap="round" />
        </svg>
        <bdi>{{ tag }}</bdi>
      </span>
    </header>

    <div class="mar-view" :style="{ height: `${Math.max(120, height)}px` }">
      <div
        ref="scroller"
        class="mar-scroll"
        role="group"
        :aria-label="`Agents working on ${title}`"
        :tabindex="scrolls ? 0 : undefined"
        :data-above="above || undefined"
        :data-below="below || undefined"
        @scroll.passive="onScroll"
        @wheel.passive="onWheel"
        @touchmove.passive="letGo"
        @focusin="onFocus"
        @keydown="onKey"
      >
        <ul ref="content" class="mar-list">
          <li v-if="!runs.length && running" class="mar-plan">
            <svg class="mar-status" viewBox="0 0 16 16" aria-hidden="true">
              <circle class="mar-track" cx="8" cy="8" r="5.75" />
              <circle class="mar-arc mar-turn" cx="8" cy="8" r="5.75" pathLength="100" stroke-dasharray="28 72" />
            </svg>
            Splitting up the work
          </li>
          <li v-for="r in runs" :key="r.id" class="mar-run" :data-still="still.has(r.id) || undefined">
            <div class="mar-clip">
              <button
                type="button"
                class="mar-lead"
                :aria-expanded="r.agents.length ? !folded.has(r.id) : undefined"
                :aria-controls="r.agents.length ? `${uid}-${r.id}` : undefined"
                :aria-disabled="!r.agents.length || undefined"
                @click="toggle(r)"
              >
                <RunAvatar :agent="r.lead" :size="24" />
                <span class="mar-about">
                  <span class="mar-title mar-cut" dir="auto" :title="r.title">{{ r.title }}</span>
                  <span class="mar-sub mar-second">
                    <span v-if="resultOf(r)" key="result" class="mar-cut mar-swap" dir="auto" :title="resultOf(r)">{{ resultOf(r) }}</span>
                    <span v-else-if="r.agents.length" key="leads" class="mar-cut mar-swap" dir="auto"><bdi>{{ r.lead.name }}</bdi> leads {{ plural(r.agents.length, 'subagent') }}</span>
                    <span v-else key="plans" class="mar-cut" dir="auto"><bdi>{{ r.lead.name }}</bdi> {{ running ? 'plans the work' : 'has no subagents' }}</span>
                    <span v-if="atWork(r.agents)" class="mar-tag mar-mini" data-blue dir="ltr">{{ atWork(r.agents) }} at work</span>
                  </span>
                </span>
                <svg v-if="r.agents.length" class="mar-chevron" :data-folded="folded.has(r.id) || undefined" viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3.8 5.5 7 8.7l3.2-3.2" />
                </svg>
              </button>
              <div v-if="r.agents.length" :id="`${uid}-${r.id}`" class="mar-subs" :data-folded="folded.has(r.id) || undefined" :inert="folded.has(r.id)">
                <ul class="mar-clip mar-agents" :aria-label="`Subagents of ${r.lead.name}`">
                  <li
                    v-for="(a, i) in r.agents"
                    :key="a.id"
                    class="mar-agent"
                    :data-state="statusOf(a)"
                    :data-still="still.has(`${r.id}/${a.id}`) || undefined"
                    :style="{ '--mar-delay': `${Math.min(i, 12) * 45}ms` }"
                  >
                    <span class="mar-sr">{{ spoken(a) }}</span>
                    <i class="mar-wire" aria-hidden="true" />
                    <span class="mar-row" aria-hidden="true">
                      <RunAvatar :agent="a" :size="20" />
                      <span class="mar-name" dir="auto" :title="a.name">{{ a.name }}</span>
                      <span class="mar-task mar-cut" dir="auto" :title="a.task"><span>{{ a.task }}</span></span>
                      <svg :key="statusOf(a)" class="mar-status" viewBox="0 0 16 16">
                        <circle v-if="statusOf(a) === 'queued'" class="mar-dashed" cx="8" cy="8" r="6" pathLength="36" stroke-dasharray="1.6 1.4" />
                        <template v-else-if="statusOf(a) === 'working'">
                          <circle class="mar-track" cx="8" cy="8" r="5.75" />
                          <circle class="mar-arc mar-turn" cx="8" cy="8" r="5.75" pathLength="100" stroke-dasharray="28 72" />
                        </template>
                        <template v-else>
                          <circle class="mar-disc" cx="8" cy="8" r="7" />
                          <path v-if="statusOf(a) === 'done'" class="mar-check" d="M5.3 8.3l1.9 1.9 3.5-3.9" />
                          <rect v-else class="mar-square" x="5.6" y="5.6" width="4.8" height="4.8" rx="1" />
                        </template>
                      </svg>
                    </span>
                  </li>
                </ul>
              </div>
            </div>
          </li>
        </ul>
      </div>
      <button type="button" class="mar-jump" aria-label="Jump to the newest agents" :data-shown="(scrolls && !following) || undefined" :inert="!scrolls || following" @click="jump">
        <UIcon name="i-lucide-arrow-down" class="size-3.5" />
      </button>
    </div>

    <footer class="mar-foot">
      <dl class="mar-stats">
        <div v-if="startedAt != null">
          <dt>
            <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="6" cy="6" r="4.75" />
              <path d="M6 3.75v2.5l1.2.9" />
            </svg>Time
          </dt>
          <dd>{{ formatRunTime(elapsed) }}</dd>
        </div>
        <div>
          <dt>
            <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="6" cy="6" r="4.75" />
              <path d="M4.1 6.2l1.3 1.3 2.5-2.8" />
            </svg>Finished
          </dt>
          <dd>{{ finished }}/{{ everyone.length }}</dd>
        </div>
        <div v-for="s in stats" :key="s.label">
          <dt>
            <template v-if="s.icon">
              <UIcon v-if="runIcon(s.icon).icon" :name="runIcon(s.icon).icon!" class="mar-stat-icon" :style="{ color: runIcon(s.icon).color }" />
              <component :is="runIcon(s.icon).is" v-else class="mar-stat-icon" />
            </template>{{ s.label }}
          </dt>
          <dd>{{ s.value }}</dd>
        </div>
      </dl>
      <button v-if="hasButton" type="button" class="mar-button" :aria-label="over ? 'Run again' : 'Stop the run'" @click="over ? onRestart?.() : onStop?.()">
        <span :data-shown="!over || undefined">Stop</span>
        <span :data-shown="over || undefined">Run again</span>
      </button>
    </footer>
    <span class="mar-sr" role="status">{{ news }}</span>
  </section>
</template>

<style>
.mar {
  --mar-card: #fff;
  --mar-fg: rgb(0 0 0 / 0.88);
  --mar-muted: rgb(0 0 0 / 0.62);
  --mar-dim: rgb(0 0 0 / 0.45);
  --mar-faint: rgb(0 0 0 / 0.3);
  --mar-glint: rgb(0 0 0 / 0.22);
  --mar-line: rgb(0 0 0 / 0.07);
  --mar-wire: rgb(0 0 0 / 0.13);
  --mar-hover: rgb(0 0 0 / 0.045);
  --mar-soft: rgb(0 0 0 / 0.07);
  --mar-chip: #f1f1f2;
  --mar-blue: #0070d6;
  --mar-blue-text: #0a65c7;
  --mar-blue-bg: #e6f1fd;
  --mar-logo: #0d0d0d;
  --mar-disc: #fff;
  --mar-disc-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.06);
  --mar-button: #fff;
  --mar-button-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.06);
  --mar-jump-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 2px 8px rgb(0 0 0 / 0.12);
  position: relative;
  container-type: inline-size;
  width: 100%;
  max-width: 380px;
  overflow: hidden;
  border-radius: 16px;
  background: var(--mar-card);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04), 0 6px 16px -8px rgb(0 0 0 / 0.1);
  font-size: 13px;
  line-height: 20px;
  color: var(--mar-fg);
}
.dark .mar, [data-theme="dark"] .mar {
  --mar-card: #161618;
  --mar-fg: rgb(255 255 255 / 0.94);
  --mar-muted: rgb(255 255 255 / 0.64);
  --mar-dim: rgb(255 255 255 / 0.46);
  --mar-faint: rgb(255 255 255 / 0.34);
  --mar-glint: rgb(255 255 255 / 0.36);
  --mar-line: rgb(255 255 255 / 0.08);
  --mar-wire: rgb(255 255 255 / 0.16);
  --mar-hover: rgb(255 255 255 / 0.05);
  --mar-soft: rgb(255 255 255 / 0.12);
  --mar-chip: #2a2a2e;
  --mar-blue: #4fb0fe;
  --mar-blue-text: #7cbcff;
  --mar-blue-bg: #13263c;
  --mar-logo: rgb(255 255 255 / 0.94);
  --mar-disc: #26262a;
  --mar-disc-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12);
  --mar-button: #26262a;
  --mar-button-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 2px rgb(0 0 0 / 0.3);
  --mar-jump-shadow: 0 0 0 0.5px #34343a, 0 2px 8px rgb(0 0 0 / 0.5);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.3), 0 10px 24px -10px rgb(0 0 0 / 0.6);
}
.mar-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.mar-cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mar button:focus, .mar-scroll:focus { outline: none; }
.mar button:focus-visible, .mar-scroll:focus-visible { outline: 2px solid var(--mar-blue); outline-offset: -2px; }

/* Text in the other direction still starts on the card's side */
.mar [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.mar-head { display: flex; gap: 12px; height: 60px; padding: 12px 14px 0; border-bottom: 1px solid var(--mar-line); }
.mar-headline { display: grid; flex: 1; align-content: start; min-width: 0; }
.mar-title { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; line-height: 20px; }
.mar-sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 16px; color: var(--mar-dim); }
.mar-tag {
  flex-shrink: 0;
  border-radius: 6px;
  background: var(--mar-chip);
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  color: var(--mar-muted);
  transition: background-color 0.24s, color 0.24s;
}
.mar-tag[data-blue] { background: var(--mar-blue-bg); color: var(--mar-blue-text); }
.mar-state { display: flex; align-items: center; gap: 5px; height: 20px; margin-top: 2px; padding: 0 7px; }
.mar-mini { padding: 0 6px; border-radius: 5px; line-height: 16px; }
.mar-turn { transform-box: fill-box; transform-origin: center; animation: mar-turn 0.9s linear infinite; }

.mar-view { position: relative; }
.mar-scroll {
  --mar-top: 0px;
  --mar-end: 0px;
  height: 100%;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  mask-image: linear-gradient(transparent, #000 var(--mar-top), #000 calc(100% - var(--mar-end)), transparent);
}
.mar-scroll[data-above] { --mar-top: 28px; }
.mar-scroll[data-below] { --mar-end: 28px; }
.mar-list { margin: 0; padding: 4px 0 8px; list-style: none; }
.mar-plan { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px; color: var(--mar-muted); animation: mar-in 0.26s cubic-bezier(0.32, 0.72, 0, 1); }

.mar-run {
  display: grid;
  grid-template-rows: 1fr;
  content-visibility: auto;
  contain-intrinsic-size: auto 174px;
  animation: mar-open 0.28s cubic-bezier(0.32, 0.72, 0, 1), mar-in 0.28s cubic-bezier(0.32, 0.72, 0, 1);
}
.mar-clip { min-height: 0; overflow: hidden; }
.mar-lead {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: calc(100% - 12px);
  height: 48px;
  margin: 0 6px;
  padding: 0 8px;
  border-radius: 10px;
  text-align: start;
  cursor: pointer;
  transition: background-color 0.16s;
}
.mar-lead:hover { background: var(--mar-hover); }
.mar-lead[aria-disabled] { background: none; cursor: default; }
.mar-about { display: grid; flex: 1; min-width: 0; }
.mar-second { display: flex; align-items: center; gap: 6px; }
.mar-chevron { flex-shrink: 0; margin-inline: 1px; color: var(--mar-faint); transition: rotate 0.28s cubic-bezier(0.32, 0.72, 0, 1), color 0.16s; }
.mar-chevron[data-folded] { rotate: -90deg; }
.mar-chevron[data-folded]:dir(rtl) { rotate: 90deg; }
.mar-lead:hover .mar-chevron { color: var(--mar-muted); }

.mar-subs {
  display: grid;
  grid-template-rows: 1fr;
  animation: mar-open 0.28s cubic-bezier(0.32, 0.72, 0, 1);
  transition: grid-template-rows 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.2s, visibility 0.28s;
}
.mar-run[data-still] .mar-subs { animation: none; }
.mar-subs[data-folded] { grid-template-rows: 0fr; visibility: hidden; opacity: 0; }
/* The line starts under the lead's mark, above the list itself */
.mar-agents { margin: -10px 0 0; padding: 10px 0 0; list-style: none; pointer-events: none; }
.mar-agents > li { pointer-events: auto; }
.mar-agents > li:last-child { margin-bottom: 6px; }
.mar-agent { position: relative; height: 30px; padding: 0 14px; }
.mar-wire {
  position: absolute;
  top: -23px;
  inset-inline-start: 25px;
  width: 11px;
  height: 38px;
  border: 0 solid var(--mar-wire);
  border-bottom-width: 1px;
  border-inline-width: 1px 0;
  border-end-start-radius: 8px;
  transform-origin: 50% 0;
  animation: mar-wire 0.26s calc(0.16s + var(--mar-delay)) cubic-bezier(0.32, 0.72, 0, 1) backwards;
}
.mar-agent:first-child .mar-wire { top: -8px; height: 23px; }
.mar-row {
  display: flex;
  align-items: center;
  height: 100%;
  padding-inline-start: 26px;
  animation: mar-in 0.26s calc(0.16s + var(--mar-delay)) cubic-bezier(0.32, 0.72, 0, 1) backwards;
}
.mar-run[data-still], .mar-agent[data-still] :is(.mar-wire, .mar-row) { animation: none; }
.mar-name {
  flex-shrink: 0;
  max-width: 50%;
  margin-inline: 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  transition: color 0.24s;
}
.mar-task { flex: 1; color: var(--mar-muted); transition: color 0.24s; }
.mar-row > .mar-avatar > * { transition: opacity 0.24s; }
.mar-agent[data-state="queued"] :is(.mar-name, .mar-task) { color: var(--mar-faint); }
.mar-agent[data-state="queued"] .mar-avatar > * { opacity: 0.45; }
.mar-agent[data-state="working"] .mar-task > span {
  background: linear-gradient(90deg, var(--mar-fg) 0%, var(--mar-fg) 38%, var(--mar-glint) 50%, var(--mar-fg) 62%, var(--mar-fg) 100%) 100% 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: mar-shimmer 2.2s linear infinite;
}
.mar-row > .mar-status { margin-inline-start: 8px; }
.mar-status { flex-shrink: 0; width: 16px; height: 16px; fill: none; stroke-width: 1.5; animation: mar-pop 0.22s cubic-bezier(0.32, 0.72, 0, 1); }
.mar-dashed { stroke: var(--mar-faint); stroke-width: 1.2; }
.mar-track { stroke: var(--mar-soft); }
.mar-arc { stroke: var(--mar-blue); stroke-linecap: round; }
.mar-disc { fill: var(--mar-soft); }
.mar-check { stroke: var(--mar-muted); stroke-linecap: round; stroke-linejoin: round; }
.mar-square { fill: var(--mar-muted); }
.mar-swap { animation: mar-swap 0.26s cubic-bezier(0.32, 0.72, 0, 1); }

.mar-jump {
  position: absolute;
  bottom: 4px;
  left: calc(50% - 14px);
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 50%;
  background: var(--mar-button);
  box-shadow: var(--mar-jump-shadow);
  opacity: 0;
  scale: 0.9;
  pointer-events: none;
  cursor: pointer;
  transition: opacity 0.2s, scale 0.2s cubic-bezier(0.32, 0.72, 0, 1);
}
.mar-jump[data-shown] { opacity: 1; scale: 1; pointer-events: auto; }

.mar-foot { display: flex; align-items: center; gap: 12px; min-height: 55px; padding-block: 10px; padding-inline: 14px 12px; border-top: 1px solid var(--mar-line); }
.mar-stats { display: flex; flex: 1; flex-wrap: wrap; gap: 6px 20px; min-width: 0; margin: 0; }
.mar-stats dt { display: flex; align-items: center; gap: 4px; font-size: 11px; line-height: 14px; white-space: nowrap; color: var(--mar-dim); }
.mar-stats dt > * { flex-shrink: 0; }
.mar-stat-icon { --icon-stroke: 1.9; width: 12px; height: 12px; }
.mar-stats dd { margin: 4px 0 0; font-size: 12px; font-weight: 500; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.mar-button {
  display: grid;
  flex-shrink: 0;
  height: 28px;
  padding: 0 12px;
  place-items: center;
  border-radius: 8px;
  background: var(--mar-button);
  box-shadow: var(--mar-button-shadow);
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
}
.mar-button:hover, .mar-jump:hover { background: linear-gradient(var(--mar-hover), var(--mar-hover)), var(--mar-button); }
.mar-button > span { grid-area: 1 / 1; opacity: 0; transition: opacity 0.2s; }
.mar-button > span[data-shown] { opacity: 1; }

@container (max-width: 339px) {
  .mar-stats { column-gap: 14px; }
}
@container (max-width: 309px) {
  .mar-stats dt > svg, .mar-stats .mar-stat-icon { display: none; }
}

@keyframes mar-turn { to { rotate: 360deg; } }
@keyframes mar-open { from { grid-template-rows: 0fr; } }
@keyframes mar-in { from { opacity: 0; filter: blur(3px); translate: 0 4px; } }
@keyframes mar-wire { from { opacity: 0; scale: 1 0; } }
@keyframes mar-pop { from { opacity: 0; scale: 0.6; } }
@keyframes mar-swap { from { opacity: 0; filter: blur(3px); } }
@keyframes mar-shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
@media (prefers-reduced-motion: reduce) {
  .mar *, .mar { animation: none !important; transition: none !important; }
  .mar-agent[data-state="working"] .mar-task > span { background: none; color: inherit; }
  .mar-agent[data-state="working"] .mar-task { color: var(--mar-fg); }
}
</style>
