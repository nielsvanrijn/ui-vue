<script lang="ts">
export type { GroupAgent, GroupMessage, GroupState } from './group'

const OPEN_W = 340
const PILL_H = 42
const HEAD = 58
const ROW = 30
const MAX_ROWS = 8
const PILL_LOGO = 30
const STEP = 22
const STATE = { queued: 'queued', working: 'at work', done: 'done' }
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import { useFold } from '../_shared/fold'
import type { GroupAgent, GroupMessage } from './group'
import GroupLogo from './GroupLogo.vue'

export interface AgentGroupProps {
  /** What the group works on */
  title: string
  /** The agent that leads and hands the work out */
  lead: GroupAgent
  /** The subagents, one row each */
  agents: GroupAgent[]
  /** The last message between them */
  message?: GroupMessage
  /** Logos in the folded pill before "+N", the lead's included (2–6) */
  max?: number
  open?: boolean
  defaultOpen?: boolean
}

const props = withDefaults(defineProps<AgentGroupProps>(), {
  message: undefined,
  max: 4,
  open: undefined,
  defaultOpen: false,
})
const emit = defineEmits<{
  'update:open': [open: boolean]
  'openChange': [open: boolean]
}>()
defineSlots<{
  /** Instead of an agent's logo or pixel mark; size it in em */
  logo?: (props: { agent: GroupAgent }) => unknown
}>()

const uid = useId()
const root = ref<HTMLElement>()
const pill = ref<HTMLButtonElement>()
const close = ref<HTMLButtonElement>()
const scrolled = ref(0)

const internalOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? internalOpen.value)
const { style: foldStyle, moving } = useFold(root, () => isOpen.value)

function setOpen(open: boolean, focus = true) {
  if (open === isOpen.value) return
  internalOpen.value = open
  emit('update:open', open)
  emit('openChange', open)
  if (focus) nextTick(() => (open ? close.value : pill.value)?.focus({ preventScroll: true }))
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !isOpen.value) return
  e.preventDefault()
  e.stopPropagation()
  setOpen(false)
}
function onCard() {
  // Selecting a message's text is not a click on the card
  if (window.getSelection()?.toString()) return
  setOpen(false)
}

const working = computed(() => props.agents.filter(a => a.state === 'working').length)
const done = computed(() => props.agents.filter(a => a.state === 'done').length)
const leads = computed(() => (props.agents.length
  ? `leads ${props.agents.length} ${props.agents.length === 1 ? 'subagent' : 'subagents'}`
  : 'has no subagents yet'))
const pillName = computed(() => {
  const parts = [`${props.lead.name} ${leads.value}`]
  if (working.value) parts.push(`${working.value} at work`)
  if (done.value) parts.push(`${done.value} done`)
  return `${props.title}: ${parts.join(', ')}. Show the group`
})

const stacked = computed(() => [props.lead, ...props.agents].slice(0, Math.min(6, Math.max(2, Math.round(props.max)))))
const hiddenCount = computed(() => props.agents.length + 1 - stacked.value.length)

const everyone = computed(() => new Map([props.lead, ...props.agents].map(a => [a.id, a])))
const from = computed(() => props.message && everyone.value.get(props.message.from))
const to = computed(() => props.message && everyone.value.get(props.message.to))
const fromName = computed(() => from.value?.name ?? props.message?.from ?? '')
const toName = computed(() => to.value?.name ?? props.message?.to ?? '')

// ── Both sizes, and every logo's way between them, measured from the shared middle ──
const pillW = ref(42 + (stacked.value.length - 1) * STEP + (hiddenCount.value > 0 ? 24 : 0) + 25)
const room = ref(OPEN_W)
const openW = computed(() => Math.min(OPEN_W, room.value))
const scrolls = computed(() => props.agents.length > MAX_ROWS)
const listH = computed(() => Math.min(MAX_ROWS, props.agents.length) * ROW)
const openH = computed(() => HEAD + (listH.value ? listH.value + 4 : 2) + (props.message ? 63 : 0) + (listH.value || props.message ? 12 : 0))

const flyers = computed(() => stacked.value.map((agent, i) => {
  const size = i ? 20 : 24
  // Rows scrolled out of sight land at the edge of the list
  const y = i ? HEAD + 5 + Math.max(-ROW, (i - 1) * ROW - scrolled.value) : 18
  const start = { x: 6 + i * STEP + PILL_LOGO / 2 - pillW.value / 2, y: 0 }
  const end = { x: (i ? 38 : 12) + size / 2 - openW.value / 2, y: y + size / 2 - openH.value / 2 }
  return {
    agent,
    z: i,
    style: {
      '--x0': `${start.x}px`,
      '--y0': `${start.y}px`,
      '--x1': `${end.x}px`,
      '--y1': `${end.y}px`,
      '--s1': size / PILL_LOGO,
      '--o1': i && (agent.state ?? 'queued') === 'queued' ? 0.5 : 1,
    },
  }
}))

function measure() {
  if (pill.value) pillW.value = pill.value.offsetWidth
  const parent = root.value?.parentElement
  if (!parent) return
  const s = getComputedStyle(parent)
  // A parent that hugs its content says nothing about the room there is
  const inside = parent.clientWidth - Number.parseFloat(s.paddingLeft) - Number.parseFloat(s.paddingRight)
  const hugs = Math.abs(inside - (root.value?.offsetWidth ?? 0)) < 1 && s.display.startsWith('inline')
  room.value = hugs || inside <= 0 ? OPEN_W : Math.floor(inside)
}
let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  ro = new ResizeObserver(measure)
  if (pill.value) ro.observe(pill.value)
  if (root.value?.parentElement) ro.observe(root.value.parentElement)
})
onBeforeUnmount(() => ro?.disconnect())
</script>

<template>
  <div
    ref="root"
    class="agpc"
    :data-open="isOpen || undefined"
    :data-moving="moving || undefined"
    :style="{ ...foldStyle(), '--agpc-pw': `${pillW}px`, '--agpc-w': `${openW}px`, '--agpc-h': `${openH}px` }"
    @keydown="onKey"
  >
    <button
      ref="pill"
      type="button"
      class="agpc-pill"
      aria-expanded="false"
      :aria-label="pillName"
      :inert="isOpen || undefined"
      @click="setOpen(true)"
    >
      <span class="agpc-stack">
        <GroupLogo v-for="agent in stacked" :key="agent.id" :agent="agent" :size="PILL_LOGO">
          <slot v-if="$slots.logo" name="logo" :agent="agent" />
        </GroupLogo>
      </span>
      <span class="agpc-more">
        <bdi v-if="hiddenCount > 0">+{{ hiddenCount }}</bdi>
        <UIcon name="i-lucide-chevron-down" class="size-3.5" />
      </span>
    </button>

    <div class="agpc-card" role="group" :aria-labelledby="`${uid}-title`" :inert="!isOpen || undefined" @click="onCard">
      <div class="agpc-head">
        <GroupLogo class="agpc-shared mt-1.5" :agent="lead" :size="24"><slot v-if="$slots.logo" name="logo" :agent="lead" /></GroupLogo>
        <div class="grid min-w-0 flex-1 content-start">
          <span :id="`${uid}-title`" class="truncate font-medium" :title="title" dir="auto">{{ title }}</span>
          <span class="flex items-center gap-1.5 text-xs/4 text-(--agpc-dim)">
            <span class="truncate" dir="auto">{{ lead.name }} {{ leads }}</span>
            <span v-if="working" class="agpc-tag"><bdi>{{ working }} at work</bdi></span>
          </span>
        </div>
        <button ref="close" type="button" class="agpc-x" aria-label="Fold the group" aria-expanded="true" @click.stop="setOpen(false)">
          <UIcon name="i-lucide-x" class="size-3.5" />
        </button>
      </div>

      <ul
        v-if="agents.length"
        class="agpc-list"
        :data-scrolls="scrolls || undefined"
        :tabindex="scrolls ? 0 : undefined"
        :aria-label="`${lead.name}'s subagents`"
        :style="{ height: `${listH}px` }"
        @scroll="scrolled = ($event.target as HTMLElement).scrollTop"
      >
        <li v-for="(agent, i) in agents" :key="agent.id" class="agpc-row" :data-state="agent.state ?? 'queued'">
          <GroupLogo class="me-2" :class="i + 1 < stacked.length && 'agpc-shared'" :agent="agent" :size="20"><slot v-if="$slots.logo" name="logo" :agent="agent" /></GroupLogo>
          <span class="agpc-name" :title="agent.name" aria-hidden="true" dir="auto">{{ agent.name }}</span>
          <span class="agpc-task" :title="agent.task" aria-hidden="true" dir="auto"><span class="agpc-band"><span class="agpc-words">{{ agent.task }}</span></span></span>
          <!-- An HTML box turns without repainting; a shape inside an svg does not -->
          <span v-if="agent.state === 'working'" key="working" class="agpc-state relative" aria-hidden="true">
            <svg viewBox="0 0 16 16" class="absolute inset-0 size-4"><circle cx="8" cy="8" r="6.25" fill="none" stroke="var(--agpc-line)" stroke-width="1.5" /></svg>
            <span class="agpc-arc absolute inset-0">
              <svg viewBox="0 0 16 16" class="block size-4"><path d="M8 1.75A6.25 6.25 0 0 1 14.25 8" fill="none" stroke="var(--agpc-blue)" stroke-width="1.5" stroke-linecap="round" /></svg>
            </span>
          </span>
          <svg v-else :key="agent.state ?? 'queued'" class="agpc-state" viewBox="0 0 16 16" aria-hidden="true">
            <circle v-if="(agent.state ?? 'queued') === 'queued'" cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="2.1 1.83" />
            <template v-else>
              <circle cx="8" cy="8" r="7" fill="var(--agpc-line)" />
              <path d="m5.25 8.25 1.9 1.9 3.6-3.9" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
            </template>
          </svg>
          <span class="sr-only">{{ agent.name }}, {{ STATE[agent.state ?? 'queued'] }}{{ agent.task ? `: ${agent.task}` : '' }}</span>
        </li>
      </ul>

      <div v-if="message" class="agpc-message">
        <div :key="`${message.from}>${message.to}:${message.text}`" class="agpc-in">
          <span class="sr-only">Last message, from {{ fromName }} to {{ toName }}: </span>
          <span class="flex h-4 items-center gap-[5px] text-xs/4 font-medium text-(--agpc-text)" aria-hidden="true">
            <GroupLogo v-if="from" :agent="from" :size="16"><slot v-if="$slots.logo" name="logo" :agent="from" /></GroupLogo>
            <span class="min-w-0 truncate" dir="auto">{{ fromName }}</span>
            <UIcon name="i-lucide-arrow-right" class="mx-px size-3 shrink-0 opacity-75 rtl:-scale-x-100" />
            <GroupLogo v-if="to" :agent="to" :size="16"><slot v-if="$slots.logo" name="logo" :agent="to" /></GroupLogo>
            <span class="min-w-0 truncate" dir="auto">{{ toName }}</span>
          </span>
          <span class="mt-0.5 block truncate" :title="message.text" dir="auto">{{ message.text }}</span>
        </div>
      </div>
    </div>

    <!-- On the way, the logos both sizes share fly from the stack to their places -->
    <div v-if="moving" class="agpc-fly" aria-hidden="true">
      <span v-for="f in flyers" :key="f.agent.id" :style="f.style">
        <GroupLogo :agent="f.agent" :size="PILL_LOGO"><slot v-if="$slots.logo" name="logo" :agent="f.agent" /></GroupLogo>
      </span>
    </div>
  </div>
</template>

<style>
.agpc {
  --agpc-bg: #fff;
  --agpc-fg: rgb(0 0 0 / 0.88);
  --agpc-text: rgb(0 0 0 / 0.61);
  --agpc-dim: rgb(0 0 0 / 0.45);
  /* dim as a share of fg */
  --agpc-dip: 0.511;
  --agpc-faint: rgb(0 0 0 / 0.3);
  --agpc-line: #dedee2;
  --agpc-soft: #f4f4f5;
  --agpc-disc: #fff;
  --agpc-disc-line: rgb(0 0 0 / 0.1);
  --agpc-disc-drop: rgb(0 0 0 / 0.06);
  --agpc-ring: rgb(0 0 0 / 0.07);
  --agpc-mark: rgb(0 96 226 / 0.78);
  --agpc-blue: #0060e2;
  --agpc-tag: #e6f1fd;
  --agpc-tag-text: #0a57c2;
  --agpc-sh: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04), 0 6px 16px -8px rgb(0 0 0 / 0.1);
  position: relative;
  width: calc(var(--agpc-pw) + var(--fold) * (var(--agpc-w) - var(--agpc-pw)));
  max-width: 100%;
  height: calc(42px + var(--fold) * (var(--agpc-h) - 42px));
  flex-shrink: 0;
  overflow: hidden;
  border-radius: calc(21px - var(--fold) * 5px);
  background: var(--agpc-bg);
  box-shadow: var(--agpc-sh);
  color: var(--agpc-fg);
  font-size: 13px;
  line-height: 20px;
  text-align: start;
}
.dark .agpc, [data-theme="dark"] .agpc {
  --agpc-bg: #161618;
  --agpc-fg: rgb(255 255 255 / 0.94);
  --agpc-text: rgb(255 255 255 / 0.64);
  --agpc-dim: rgb(255 255 255 / 0.46);
  --agpc-dip: 0.489;
  --agpc-faint: rgb(255 255 255 / 0.3);
  --agpc-line: #34343a;
  --agpc-soft: #222225;
  --agpc-disc: #26262a;
  --agpc-disc-line: rgb(255 255 255 / 0.12);
  --agpc-disc-drop: rgb(0 0 0 / 0.3);
  --agpc-ring: rgb(255 255 255 / 0.08);
  --agpc-mark: rgb(77 141 255 / 0.85);
  --agpc-blue: #4fb0fe;
  --agpc-tag: #13263b;
  --agpc-tag-text: #7cbcff;
  --agpc-sh: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.3), 0 10px 24px -10px rgb(0 0 0 / 0.6);
}
.agpc-logo svg { fill: currentColor; }

.agpc-pill {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 42px;
  padding-inline: 6px 10px;
  border-radius: 21px;
  translate: -50% -50%;
  white-space: nowrap;
  cursor: pointer;
  outline: none;
}
.agpc-pill:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }
.agpc-stack { display: flex; }
.agpc-stack .agpc-logo { box-shadow: 0 0 0 2px var(--agpc-bg), 0 0 0 2.5px var(--agpc-ring); }
.agpc-stack .agpc-logo + .agpc-logo { margin-inline-start: -8px; }
.agpc-more { display: flex; align-items: center; gap: 4px; font-weight: 500; color: var(--agpc-text); font-variant-numeric: tabular-nums; }
.agpc-pill:hover .agpc-more { color: var(--agpc-fg); }

.agpc-card {
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--agpc-w);
  height: var(--agpc-h);
  translate: -50% -50%;
}
.agpc:not([data-moving])[data-open] .agpc-pill,
.agpc:not([data-moving], [data-open]) .agpc-card { visibility: hidden; }
.agpc-head { position: relative; display: flex; gap: 10px; height: 58px; padding: 12px 44px 0 12px; }
[dir="rtl"] .agpc-head { padding: 12px 12px 0 44px; }
.agpc-tag { flex-shrink: 0; padding-inline: 6px; border-radius: 5px; background: var(--agpc-tag); font-size: 11px; font-weight: 500; line-height: 16px; color: var(--agpc-tag-text); }
.agpc-x {
  position: absolute;
  inset-block-start: 10px;
  inset-inline-end: 8px;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  cursor: pointer;
  outline: none;
  transition: background-color 0.15s ease;
}
.agpc-x::after { content: ''; position: absolute; inset: -8px; }
.agpc-x:hover { background: var(--agpc-soft); }
.agpc-x:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: -2px; }

.agpc-list { position: relative; margin: 0 0 4px; padding: 0; overflow: hidden; list-style: none; outline: none; }
/* The line runs up out of the list, to the lead's logo */
.agpc-list:not([data-scrolls]) { overflow: visible; }
.agpc-list[data-scrolls] {
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
  mask-image: linear-gradient(#000 calc(100% - 28px), transparent);
}
.agpc-list:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-primary); border-radius: 8px; }
.agpc-row { position: relative; display: flex; align-items: center; height: 30px; padding-inline: 38px 12px; }
.agpc-row::before {
  content: '';
  position: absolute;
  inset-block-start: 0;
  inset-inline-start: 23.25px;
  width: 11px;
  height: 15px;
  border: solid var(--agpc-line);
  border-width: 0 0 1.5px 1.5px;
  border-end-start-radius: 8px;
}
[dir="rtl"] .agpc-row::before { border-width: 0 1.5px 1.5px 0; }
.agpc-row:not(:last-child)::after {
  content: '';
  position: absolute;
  inset-block: 0;
  inset-inline-start: 23.25px;
  width: 1.5px;
  background: var(--agpc-line);
}
.agpc-row:first-child::before { inset-block-start: -10px; height: 25px; }
.agpc-row:first-child:not(:last-child)::after { inset-block-start: -10px; }
.agpc-row .agpc-logo { transition: opacity 0.3s ease; }
/* Names read in their own direction, but line up with the card */
.agpc [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.agpc-name { flex-shrink: 0; max-width: 45%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; transition: color 0.3s ease; }
.agpc-task { flex: 1 1 0; min-width: 0; margin-inline: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--agpc-text); transition: color 0.3s ease; }
.agpc-row[data-state="queued"] .agpc-logo { opacity: 0.5; }
.agpc-row[data-state="queued"] :is(.agpc-name, .agpc-task) { color: var(--agpc-faint); }
.agpc-row[data-state="working"] .agpc-task { height: 20px; color: transparent; }
/* A mask with one dim band slides over the words, which slide back as much and so stand still */
.agpc-row[data-state="working"] .agpc-band {
  display: block;
  width: 250%;
  color: var(--agpc-fg);
  mask-image: linear-gradient(90deg, #000 38%, rgb(0 0 0 / var(--agpc-dip)) 50%, #000 62%);
  animation: agpc-shimmer 2.2s linear infinite;
}
.agpc-row[data-state="working"] .agpc-words {
  display: block;
  width: 40%;
  overflow: hidden;
  text-overflow: ellipsis;
  animation: agpc-hold 2.2s linear infinite;
}
[dir="rtl"] .agpc-row[data-state="working"] :is(.agpc-band, .agpc-words) { animation-direction: reverse; }
.agpc-state { flex-shrink: 0; width: 16px; height: 16px; color: var(--agpc-text); animation: agpc-pop 0.32s cubic-bezier(0.32, 0.72, 0, 1); }
.agpc-row[data-state="queued"] .agpc-state { color: var(--agpc-faint); }
.agpc-arc { animation: agpc-turn 0.9s linear infinite; }

.agpc-message { height: 55px; margin: 8px 12px 0; padding: 8px 10px; border-radius: 10px; background: var(--agpc-soft); }
.agpc-in { animation: agpc-in 0.38s cubic-bezier(0.32, 0.72, 0, 1); }

/* On the way between pill and card */
.agpc[data-moving] .agpc-card > * { opacity: clamp(0, (var(--fold) - 0.3) * 1.7, 1); filter: blur(calc((1 - var(--fold)) * 6px)); }
.agpc[data-moving] .agpc-more { opacity: clamp(0, 1 - var(--fold) * 3, 1); filter: blur(calc(var(--fold) * 6px)); }
.agpc[data-moving] :is(.agpc-shared, .agpc-stack) { visibility: hidden; }
.agpc-fly { position: absolute; top: 50%; left: 50%; pointer-events: none; }
.agpc-fly > span {
  position: absolute;
  margin: -15px;
  transform:
    translate(calc(var(--agpc-dir, 1) * (var(--x0) + var(--fold) * (var(--x1) - var(--x0)))), calc(var(--y0) + var(--fold) * (var(--y1) - var(--y0))))
    scale(calc(1 + var(--fold) * (var(--s1) - 1)));
  opacity: calc(1 + var(--fold) * (var(--o1) - 1));
}
.agpc-fly .agpc-logo { box-shadow: 0 0 0 2px var(--agpc-bg), 0 0 0 2.5px var(--agpc-ring); }
[dir="rtl"] .agpc { --agpc-dir: -1; }

@keyframes agpc-in { from { opacity: 0; filter: blur(4px); translate: 0 4px; } }
@keyframes agpc-pop { from { opacity: 0; scale: 0.5; } }
@keyframes agpc-turn { to { rotate: 360deg; } }
@keyframes agpc-shimmer { from { transform: translateX(calc(var(--agpc-dir, 1) * -60%)); } to { transform: none; } }
@keyframes agpc-hold { from { transform: translateX(calc(var(--agpc-dir, 1) * 150%)); } to { transform: none; } }

@media (prefers-reduced-motion: reduce) {
  .agpc, .agpc * { animation: none !important; transition: none !important; }
  .agpc-row[data-state="working"] .agpc-band { mask-image: none; }
}
</style>
