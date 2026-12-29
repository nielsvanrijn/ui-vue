<script lang="ts">
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const MS = 460
/** Marks shown in a stack before the rest becomes a number */
const STACK = 3
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { rolledPattern } from '../_shared/pixel-patterns'
import CardMenu from '../agent-task-card/CardMenu.vue'
import { formatWorked, MENU_ICONS, PALETTE, PRIORITIES, type LogAgent, type LogColumnIcon, type LogMenuItem, type LogTask } from './task-log'

export interface AgentTaskLogProps {
  tasks: LogTask[]
  /** Name of the column */
  title?: string
  /** Iconify name or component before the title – a ring by default, blue while an agent works */
  icon?: LogColumnIcon
  /** Gets the text of a new task; without it there is no New Task */
  onAdd?: (title: string) => void
  /** Called from a card's Chat button; without it there is no such button */
  onChat?: (task: LogTask) => void
  /** Without it there is no ⋯ button */
  menu?: LogMenuItem[]
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<AgentTaskLogProps>(), { title: 'In Progress', open: undefined, defaultOpen: true })
const emit = defineEmits<{ 'update:open': [open: boolean], 'openChange': [open: boolean] }>()
defineSlots<{
  /** Replaces the mark before the title */
  icon?: (props: { working: boolean }) => unknown
}>()

const listId = `${useId()}-list`
const internal = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internal.value)
function setOpen(open: boolean) {
  internal.value = open
  emit('update:open', open)
  emit('openChange', open)
}

const working = computed(() => props.tasks.some(t => !t.paused))
const items = computed(() => props.menu?.map(m => ({ ...m, icon: m.icon && (MENU_ICONS[m.icon] ?? m.icon) })) ?? [])

/* ---------- Agents ---------- */

// An agent keeps the colour it first got, also when tasks before it leave
const given = new Map<string, string>()
const tones = computed(() => {
  for (const a of props.tasks.flatMap(t => t.agents ?? [])) {
    if (!given.has(a.id)) given.set(a.id, PALETTE[given.size % PALETTE.length]!)
  }
  return new Map(given)
})
const toneOf = (a: LogAgent) => a.color ?? tones.value.get(a.id)
const everyone = computed(() => {
  const map = new Map<string, LogAgent & { busy: boolean }>()
  for (const t of props.tasks) {
    for (const a of t.agents ?? []) map.set(a.id, { ...a, busy: !t.paused || !!map.get(a.id)?.busy })
  }
  return [...map.values()]
})
const gathered = computed(() => everyone.value.slice(0, STACK))
const headLabel = computed(() => {
  const n = props.tasks.length
  return `${props.title}, ${n} ${n === 1 ? 'task' : 'tasks'}`
})

/* ---------- Time ---------- */

const worked = ref<Record<string, number>>({})
const told = new Map<string, number | undefined>()
function takeTimes() {
  for (const t of props.tasks) {
    if (told.has(t.id) && told.get(t.id) === t.time) continue
    told.set(t.id, t.time)
    worked.value[t.id] = t.time ?? 0
  }
}
takeTimes()
watch(() => props.tasks.map(t => `${t.id}:${t.time}`).join(), takeTimes)
let clock: ReturnType<typeof setInterval> | undefined

/* ---------- Folding ---------- */

const section = ref<HTMLElement>()
const head = ref<HTMLElement>()
const list = ref<HTMLElement>()
const composer = ref<HTMLElement>()
/** On the way to either side */
const moving = ref(false)
let running: Animation[] = []
let run = 0
/** Marks in the cards that wait while their twin travels */
let away: HTMLElement[] = []

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function play(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) {
  const a = el.animate(frames, { fill: 'both', ...options })
  running.push(a)
  return a
}
function settle() {
  moving.value = false
  away.forEach(el => (el.style.visibility = ''))
  away = []
  const old = running
  running = []
  nextTick(() => old.forEach(a => a.cancel()))
}

const IN: Keyframe[] = [{ opacity: 0, filter: 'blur(4px)', transform: 'translateY(4px)' }, { opacity: 1, filter: 'blur(0px)', transform: 'none' }]
const OUT: Keyframe[] = [{ opacity: 1, filter: 'blur(0px)', transform: 'none' }, { opacity: 0, filter: 'blur(4px)', transform: 'none' }]

watch(isOpen, async (open) => {
  if (!section.value || calm()) return
  // Turned around on the way: the same motion plays back from where it is
  if (moving.value && running.length) return running.forEach(a => a.reverse())
  const id = ++run
  moving.value = true
  await nextTick()
  if (id !== run || !section.value || !head.value || !list.value) return

  const k = section.value.getBoundingClientRect().width / section.value.offsetWidth || 1
  const full = section.value.offsetHeight
  const small = head.value.offsetHeight + 8
  const heights = [{ height: `${small}px` }, { height: `${full}px` }]
  play(section.value, open ? heights : heights.reverse(), { duration: MS, easing: EASE })

  const parts = [...list.value.children, ...(composer.value ? [composer.value] : [])]
  parts.forEach((el, i) => play(el, open ? IN : OUT, open ? { duration: 322, delay: 69 + Math.min(i, 8) * 28, easing: EASE } : { duration: 230, easing: 'ease-out' }))

  const sectionBox = section.value.getBoundingClientRect()
  head.value.querySelectorAll<HTMLElement>('[data-gathers]').forEach((el) => {
    const twin = list.value!.querySelector<HTMLElement>(`[data-mark="${CSS.escape(el.dataset.gathers!)}"]`)
    if (!twin) return
    twin.style.visibility = 'hidden'
    away.push(twin)
    const home = twin.getBoundingClientRect()
    const at = el.getBoundingClientRect()
    const y = Math.min(home.top + home.height / 2, sectionBox.top + full * k) - (at.top + at.height / 2)
    const path = [{ transform: `translate(${(home.left + home.width / 2 - at.left - at.width / 2) / k}px, ${y / k}px)` }, { transform: 'translate(0px, 0px)' }]
    play(el, open ? path.reverse() : path, { duration: MS, easing: EASE })
  })
  head.value.querySelectorAll('[data-fade]').forEach(el => play(el, open ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 207, delay: open ? 0 : 161, easing: 'ease-out' }))
  Promise.all(running.map(a => a.finished)).then(() => id === run && settle(), () => {})
}, { flush: 'post' })

/* ---------- Tasks coming and going ---------- */

let extra: Animation[] = []
watch(() => props.tasks.map(t => t.id), async (now, before) => {
  if (!section.value || !isOpen.value || moving.value || calm()) return
  const from = section.value.offsetHeight
  const top = composer.value?.offsetTop
  const added = now.filter(id => !before.includes(id))
  await nextTick()
  if (!section.value || !list.value) return
  extra.forEach(a => a.cancel())
  extra = []
  if (added.length) list.value.scrollTo({ top: list.value.scrollHeight })
  const to = section.value.offsetHeight
  const move = { duration: MS, easing: EASE }
  if (from !== to) extra.push(section.value.animate([{ height: `${from}px` }, { height: `${to}px` }], move))
  if (composer.value && top != null && top !== composer.value.offsetTop) extra.push(composer.value.animate([{ transform: `translateY(${top - composer.value.offsetTop}px)` }, { transform: 'none' }], move))
  for (const id of added) {
    const card = list.value.querySelector(`[data-task="${CSS.escape(id)}"]`)
    if (card) extra.push(card.animate(IN, { duration: 322, delay: 69, easing: EASE, fill: 'backwards' }))
  }
}, { flush: 'pre' })

/* ---------- New task ---------- */

const adding = ref(false)
const draft = ref('')
const input = ref<HTMLInputElement>()
const newButton = ref<HTMLButtonElement>()
async function startAdding() {
  adding.value = true
  await nextTick()
  input.value?.focus({ preventScroll: true })
}
async function stopAdding() {
  adding.value = false
  draft.value = ''
  await nextTick()
  newButton.value?.focus({ preventScroll: true })
}
function add() {
  const title = draft.value.trim()
  if (!title) return
  props.onAdd?.(title)
  stopAdding()
}

onMounted(() => {
  let last = performance.now()
  clock = setInterval(() => {
    const now = performance.now()
    for (const t of props.tasks) {
      if (!t.paused && t.time != null) worked.value[t.id] = (worked.value[t.id] ?? 0) + (now - last) / 1000
    }
    last = now
  }, 1000)
})
onBeforeUnmount(() => {
  run++
  clearInterval(clock)
  ;[...running, ...extra].forEach(a => a.cancel())
})
</script>

<template>
  <section
    ref="section"
    class="atl"
    :aria-label="title"
    :data-open="isOpen || undefined"
    :data-moving="moving || undefined"
    :data-laid="isOpen || moving || undefined"
  >
    <header ref="head" class="atl-head">
      <button type="button" class="atl-toggle" :aria-expanded="isOpen" :aria-controls="listId" :aria-label="headLabel" @click="setOpen(!isOpen)">
        <span class="atl-icon" :data-working="working || undefined">
          <slot name="icon" :working="working">
            <UIcon v-if="typeof icon === 'string'" :name="icon" class="size-3.5" />
            <component :is="icon" v-else-if="icon" />
            <svg v-else viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <circle cx="7" cy="7" r="5" opacity="0.32" />
              <path d="M7 2a5 5 0 0 1 5 5" stroke-linecap="round" />
            </svg>
          </slot>
        </span>
        <span class="atl-title" dir="auto" :title="title">{{ title }}</span>
        <span class="atl-count">{{ tasks.length }}</span>
        <svg class="atl-chevron" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 4.5l3 3 3-3" />
        </svg>
        <span class="atl-gather" aria-hidden="true">
          <span v-for="a in gathered" :key="a.id" class="atl-disc">
            <span class="atl-ring" data-fade />
            <span class="atl-mark" :data-gathers="a.id">
              <PixelMark :cells="rolledPattern(a.id)" :color="toneOf(a)" :size="16" :cell="2.5" :gap="1.25" :twinkle="a.busy" :dim="0.3" />
            </span>
          </span>
          <span v-if="everyone.length > STACK" class="atl-more" data-fade><bdi dir="ltr">+{{ everyone.length - STACK }}</bdi></span>
        </span>
      </button>
      <CardMenu v-if="items.length" class="atl-menu" :items="items" :label="`${title} actions`" :button-label="`${title} actions`" />
    </header>

    <div :id="listId" class="atl-body" :inert="!isOpen">
      <ul v-show="tasks.length" ref="list" class="atl-list">
        <li v-for="t in tasks" :key="t.id" class="atl-card" :data-task="t.id">
          <div class="atl-tags">
            <span v-if="t.code" class="atl-tag">
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
                <path d="M2.6 1.9v8.4M2.6 2.2c2.4-1.1 3.9 1.1 6.6.1v4.2c-2.7 1-4.2-1.2-6.6-.1Z" fill="currentColor" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span class="atl-code">{{ t.code }}</span>
            </span>
            <span class="atl-tag atl-priority" :data-priority="t.priority ?? 'normal'">
              <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
                <circle cx="7" cy="7" r="6" fill="var(--atl-dot)" />
                <path :d="PRIORITIES[t.priority ?? 'normal'].mark" fill="none" stroke="var(--atl-card)" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              <span class="atl-sr">Priority: </span>{{ PRIORITIES[t.priority ?? 'normal'].label }}
            </span>
          </div>
          <h3 class="atl-name" dir="auto" :title="t.title">
            {{ t.title }}
          </h3>
          <p v-if="t.log" class="atl-log">
            <svg viewBox="0 0 13 13" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M2.2 1.8v2.4c0 2.6 1.6 4.4 4.4 4.4h4M8.6 6.5l2.1 2.1-2.1 2.1" />
            </svg>
            <span :key="t.log" class="atl-line" :data-live="!t.paused || undefined" dir="auto" :title="t.log">{{ t.log }}</span>
          </p>
          <div class="atl-foot">
            <span v-if="t.agents?.length === 1" class="atl-solo">
              <span class="atl-mark" :data-mark="t.agents[0]!.id">
                <PixelMark :cells="rolledPattern(t.agents[0]!.id)" :color="toneOf(t.agents[0]!)" :size="16" :twinkle="!t.paused" :dim="0.3" />
              </span>
              <span class="atl-cut" dir="auto" :title="t.agents[0]!.name">{{ t.agents[0]!.name }}</span>
            </span>
            <span v-else-if="t.agents?.length" class="atl-stack" role="img" :aria-label="t.agents.map(a => a.name).join(', ')" :title="t.agents.map(a => a.name).join(', ')">
              <span v-for="a in t.agents.slice(0, STACK)" :key="a.id" class="atl-disc">
                <span class="atl-ring" />
                <span class="atl-mark" :data-mark="a.id">
                  <PixelMark :cells="rolledPattern(a.id)" :color="toneOf(a)" :size="16" :cell="2.5" :gap="1.25" :twinkle="!t.paused" :dim="0.3" />
                </span>
              </span>
              <span v-if="t.agents.length > STACK" class="atl-more"><bdi dir="ltr">+{{ t.agents.length - STACK }}</bdi></span>
            </span>
            <span class="atl-end">
              <span v-if="t.time != null" class="atl-time">
                <svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.05" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="7" cy="7" r="5.8" />
                  <path d="M7 4.6v2.7l1 .7" />
                </svg>
                <span class="atl-sr">Worked for </span><bdi>{{ formatWorked(worked[t.id] ?? t.time) }}</bdi>
              </span>
              <button v-if="onChat" type="button" class="atl-chat" :aria-label="`Chat about ${t.title}${t.unread ? `, ${t.unread} unread` : ''}`" @click="onChat(t)">
                <UIcon name="i-lucide-message-circle-more" class="atl-chat-icon" />
                <span class="atl-chat-text">Chat</span>
                <span v-if="t.unread" class="atl-unread">{{ t.unread > 99 ? '99+' : t.unread }}</span>
              </button>
            </span>
          </div>
        </li>
      </ul>

      <div v-if="onAdd" ref="composer" class="atl-new" :data-adding="adding || undefined">
        <form v-if="adding" class="atl-form" @submit.prevent="add" @keydown.esc.stop="stopAdding">
          <UIcon name="i-lucide-plus" class="atl-plus" />
          <input ref="input" v-model="draft" class="atl-input" type="text" aria-label="New task" placeholder="What should an agent do?" autocomplete="off" dir="auto">
          <button type="submit" class="atl-send" aria-label="Add task" :disabled="!draft.trim()">
            <UIcon name="i-lucide-arrow-up" class="size-3.5" />
          </button>
        </form>
        <button v-else ref="newButton" type="button" class="atl-add" @click="startAdding">
          <UIcon name="i-lucide-plus" class="atl-plus" />
          <span>New Task</span>
        </button>
      </div>
    </div>
  </section>
</template>

<style>
.atl {
  --atl-bg: #f4f4f5;
  --atl-card: #fff;
  --atl-new: #fafafb;
  --atl-edge: #e9e9ec;
  --atl-edge-strong: #dcdce1;
  --atl-title: #1c1c1f;
  --atl-text: #55555c;
  --atl-dim: #8e8e96;
  --atl-icon: #b4b4bb;
  --atl-glint: #d6d6db;
  --atl-chip: #f4f4f5;
  --atl-hover: rgb(0 0 0 / 0.05);
  --atl-button: #fff;
  --atl-button-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.05);
  --atl-send: rgb(0 0 0 / 0.88);
  --atl-send-icon: #fff;
  --atl-red: #f04438;
  --atl-red-text: #c4320a;
  --atl-red-bg: rgb(240 68 56 / 0.1);
  --atl-blue: #0190fe;
  --atl-blue-text: #0070d6;
  --atl-blue-bg: rgb(1 144 254 / 0.1);
  --atl-violet: #a651f0;
  --atl-teal: #12a594;
  --atl-pink: #e0458f;
  --atl-amber: #d98a00;
  --atl-green: #22a55b;
  --cmn-size: 26px;
  --cmn-bg: #fff;
  --cmn-fg: var(--atl-title);
  --cmn-muted: var(--atl-dim);
  --cmn-hover: var(--atl-hover);
  --cmn-danger: var(--atl-red-text);
  --cmn-ring: var(--atl-blue);
  --cmn-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 8px 24px -6px rgb(0 0 0 / 0.14), 0 2px 6px -2px rgb(0 0 0 / 0.06);
  position: relative;
  container-type: inline-size;
  width: 100%;
  max-width: 320px;
  padding: 4px;
  border-radius: 14px;
  background: var(--atl-bg);
  font-size: 13px;
  line-height: 20px;
  color: var(--atl-text);
}
.dark .atl, [data-theme="dark"] .atl {
  --atl-bg: #161618;
  --atl-card: #1e1e21;
  --atl-new: #1a1a1c;
  --atl-edge: #2c2c31;
  --atl-edge-strong: #3a3a40;
  --atl-title: #ededed;
  --atl-text: #b6b6bd;
  --atl-dim: #85858d;
  --atl-icon: #5c5c63;
  --atl-glint: #dcdce0;
  --atl-chip: #2a2a2e;
  --atl-hover: rgb(255 255 255 / 0.07);
  --atl-button: #232326;
  --atl-button-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.25);
  --atl-send: rgb(255 255 255 / 0.92);
  --atl-send-icon: #161618;
  --atl-red: #ff6b5f;
  --atl-red-text: #ff8a7a;
  --atl-red-bg: rgb(255 107 95 / 0.14);
  --atl-blue: #4fb0fe;
  --atl-blue-text: #4fb0fe;
  --atl-blue-bg: rgb(79 176 254 / 0.14);
  --atl-violet: #b98af0;
  --atl-teal: #4fc3b4;
  --atl-pink: #f06db5;
  --atl-amber: #f0b040;
  --atl-green: #4cc47b;
  --cmn-bg: #26262a;
  --cmn-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 8px 24px -6px rgb(0 0 0 / 0.7);
}
.atl[data-moving] { overflow: hidden; }
.atl button:focus, .atl input:focus { outline: none; }
.atl button:focus-visible { outline: 2px solid var(--atl-blue); outline-offset: 0; }
.atl-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.atl-cut { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Text in the other direction still starts on the card's side */
.atl [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.atl-head { position: relative; z-index: 1; display: flex; align-items: center; gap: 2px; height: 34px; padding-inline-end: 4px; }
.atl-toggle {
  position: relative;
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  height: 28px;
  padding-inline: 10px 6px;
  border-radius: 8px;
  text-align: start;
  white-space: nowrap;
  cursor: pointer;
}
.atl-icon { display: grid; flex-shrink: 0; width: 14px; height: 14px; margin-inline-end: 8px; place-items: center; color: var(--atl-icon); }
.atl-icon[data-working] { color: #4fb0fe; }
.atl-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.atl-count { margin-inline-start: 6px; color: var(--atl-dim); font-variant-numeric: tabular-nums; }
.atl-chevron {
  flex-shrink: 0;
  width: 12px;
  height: 12px;
  margin-inline-start: 5px;
  color: var(--atl-icon);
  rotate: -90deg;
  transition: rotate 0.46s cubic-bezier(0.32, 0.72, 0, 1), color 0.16s;
}
.atl-chevron:dir(rtl) { rotate: 90deg; }
.atl[data-open] .atl-chevron { rotate: 0deg; }
.atl-toggle:hover .atl-chevron { color: var(--atl-text); }
.atl-gather { display: flex; flex-shrink: 0; align-items: center; margin-inline-start: auto; padding-inline-start: 8px; }
.atl[data-open]:not([data-moving]) .atl-gather { position: absolute; inset-inline-end: 6px; visibility: hidden; }
.atl-gather .atl-disc { width: 22px; height: 22px; }
.atl-gather .atl-disc + .atl-disc { margin-inline-start: -6px; }
.atl-disc { position: relative; display: grid; flex-shrink: 0; width: 24px; height: 24px; place-items: center; }
.atl-disc > * { grid-area: 1 / 1; }
.atl-ring { width: 100%; height: 100%; border-radius: 50%; background: var(--atl-card); box-shadow: 0 0 0 1px var(--atl-edge); }
.atl-mark { position: relative; display: grid; flex-shrink: 0; width: 16px; height: 16px; place-items: center; }
.atl-more { margin-inline-start: 6px; font-size: 12px; color: var(--atl-dim); }

.atl-body { visibility: hidden; height: 0; overflow: hidden; }
.atl[data-laid] .atl-body { visibility: visible; height: auto; overflow: visible; }
.atl-list {
  display: grid;
  gap: 6px;
  max-height: var(--ui-atl-max, 480px);
  margin: -8px;
  padding: 8px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  list-style: none;
}
.atl-card {
  min-width: 0;
  padding: 12px;
  border-radius: 10px;
  background: var(--atl-card);
  box-shadow: 0 0 0 1px var(--atl-edge);
}
.atl-tags { display: flex; gap: 6px; min-width: 0; }
.atl-tag {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 5px;
  min-width: 0;
  height: 22px;
  padding-inline: 6px 8px;
  border-radius: 6px;
  background: var(--atl-chip);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
}
.atl-tag:first-child { flex-shrink: 1; }
.atl-tag > svg { flex-shrink: 0; color: var(--atl-icon); }
.atl-code { min-width: 0; overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.atl-priority { --atl-dot: var(--atl-blue); background: var(--atl-blue-bg); color: var(--atl-blue-text); }
.atl-priority[data-priority="urgent"], .atl-priority[data-priority="high"] { --atl-dot: var(--atl-red); background: var(--atl-red-bg); color: var(--atl-red-text); }
.atl-priority[data-priority="low"] { --atl-dot: var(--atl-icon); background: var(--atl-chip); color: var(--atl-text); }
.atl-priority > svg { opacity: 0.6; }
.atl-name { margin: 10px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--atl-title); }
.atl-log { display: flex; align-items: center; gap: 6px; min-width: 0; height: 19px; margin: 2px 0 0; line-height: 19px; }
.atl-log > svg { flex-shrink: 0; color: var(--atl-icon); }
.atl-log > svg:dir(rtl) { scale: -1 1; }
.atl-line { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--atl-dim); animation: atl-swap 0.36s cubic-bezier(0.32, 0.72, 0, 1); }
.atl-line[data-live] {
  background: linear-gradient(90deg, var(--atl-dim) 0%, var(--atl-dim) 38%, var(--atl-glint) 50%, var(--atl-dim) 62%, var(--atl-dim) 100%) 100% 0 / 250% 100%;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: atl-swap 0.36s cubic-bezier(0.32, 0.72, 0, 1), atl-light 2.2s linear infinite;
}
.atl-foot { display: flex; align-items: center; gap: 6px; min-height: 26px; margin-top: 14px; }
.atl-solo { display: flex; align-items: center; gap: 7px; min-width: 0; }
.atl-stack { display: flex; flex-shrink: 0; align-items: center; }
.atl-stack .atl-disc + .atl-disc { margin-inline-start: -5px; }
.atl-end { display: flex; flex-shrink: 0; align-items: center; gap: 12px; margin-inline-start: auto; }
.atl-time { position: relative; display: flex; align-items: center; gap: 5px; font-size: 12px; line-height: 16px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.atl-time > svg { color: var(--atl-icon); }
.atl-chat {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding-inline: 7px 9px;
  border-radius: 8px;
  background: var(--atl-button);
  box-shadow: var(--atl-button-shadow);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  cursor: pointer;
  transition: background-color 0.16s, color 0.16s;
}
.atl-chat:has(.atl-unread) { padding-inline-end: 5px; }
.atl-chat:hover { background: linear-gradient(var(--atl-hover), var(--atl-hover)), var(--atl-button); color: var(--atl-title); }
.atl-chat-icon { --icon-stroke: 1.9; flex-shrink: 0; width: 14px; height: 14px; color: var(--atl-icon); }
.atl-unread { min-width: 16px; padding: 0 4px; border-radius: 5px; background: var(--atl-red-bg); font-size: 11px; text-align: center; color: var(--atl-red-text); font-variant-numeric: tabular-nums; }

.atl-new { position: relative; height: 40px; margin-top: 6px; border-radius: 10px; background: var(--atl-new); transition: background-color 0.16s, box-shadow 0.16s; }
.atl-new[data-adding] { background: var(--atl-card); box-shadow: 0 0 0 1px var(--atl-edge-strong); }
.atl-add, .atl-form { display: flex; align-items: center; gap: 8px; width: 100%; height: 100%; padding: 0 12px; border-radius: 10px; }
.atl-add { text-align: start; cursor: pointer; transition: color 0.16s; }
.atl-add:hover { color: var(--atl-title); }
.atl-add > span { animation: atl-swap 0.36s cubic-bezier(0.32, 0.72, 0, 1); }
.atl-form { padding-inline-end: 7px; }
.atl-plus { --icon-stroke: 2.2; flex-shrink: 0; width: 14px; height: 14px; }
.atl-form .atl-plus { color: var(--atl-icon); }
.atl-input { flex: 1; min-width: 0; height: 100%; background: none; color: var(--atl-title); }
.atl-input::placeholder { color: var(--atl-icon); }
.atl-send {
  display: grid;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  place-items: center;
  border-radius: 50%;
  background: var(--atl-send);
  color: var(--atl-send-icon);
  cursor: pointer;
  transition: opacity 0.16s;
}
.atl-send:disabled { opacity: 0.22; cursor: default; }

@container (max-width: 263px) {
  .atl-chat-text { display: none; }
  .atl-chat { padding-inline: 6px; }
}
@container (max-width: 207px) {
  .atl-foot { flex-direction: column; align-items: stretch; }
  .atl-end { justify-content: space-between; margin-inline-start: 0; }
}

@keyframes atl-swap { from { opacity: 0; filter: blur(3px); translate: 0 3px; } }
@keyframes atl-light {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
@media (prefers-reduced-motion: reduce) {
  .atl-chevron, .atl-new { transition: none; }
  .atl-line, .atl-add > span { animation: none; }
  .atl-line[data-live] { background: none; color: var(--atl-dim); animation: none; }
}
</style>
