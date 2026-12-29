<script lang="ts">
export interface HandoffAgent {
  id: string
  name: string
  /** Iconify name of a logo; without it the agent gets its pixel mark */
  logo?: string
  /** Colour of the logo or the pixel mark, any CSS colour */
  color?: string
}

const MAX_LOGOS = 4

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`
  const rest = `${h ? String(Math.floor((s % 3600) / 60)).padStart(2, '0') : Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return h ? `${h}:${rest}` : rest
}
function spoken(ms: number) {
  const m = Math.max(0, Math.floor(ms / 60_000))
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  if (!m) return 'less than a minute'
  if (m < 60) return count(m, 'minute')
  const h = Math.floor(m / 60)
  if (h < 24) return m % 60 ? `${count(h, 'hour')} and ${count(m % 60, 'minute')}` : count(h, 'hour')
  return count(Math.floor(h / 24), 'day')
}
function listed(names: string[]) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../_shared/PixelMark.vue'
import { filledPattern } from '../_shared/pixel-patterns'

export interface HandoffRequestProps {
  /** The person waiting */
  customer: string
  /** What it is about */
  topic?: string
  /** Iconify name of the tag's glyph */
  icon?: string
  ticket?: string | number
  /** Where the conversation happens */
  channel?: string
  /** Iconify name of the channel's logo */
  channelIcon?: string
  /** When the agents asked for a person */
  waitingSince: number | Date
  /** The agents that tried, in order */
  agents?: HandoffAgent[]
  taken?: boolean
  defaultTaken?: boolean
  /** A returned promise shows "Joining" until it settles */
  onTakeOver?: () => void | Promise<unknown>
  /** A returned promise shows "Leaving" until it settles */
  onHandBack?: () => void | Promise<unknown>
}

const props = withDefaults(defineProps<HandoffRequestProps>(), {
  topic: 'Support',
  icon: undefined,
  ticket: undefined,
  channel: 'Live chat',
  channelIcon: undefined,
  agents: () => [],
  taken: undefined,
  defaultTaken: false,
  onTakeOver: undefined,
  onHandBack: undefined,
})
const emit = defineEmits<{ 'update:taken': [taken: boolean] }>()
defineSlots<{
  /** Instead of the tag's glyph */
  icon?: () => unknown
  /** Instead of the channel's logo */
  channelIcon?: () => unknown
  /** Instead of an agent's logo or pixel mark */
  logo?: (props: { agent: HandoffAgent }) => unknown
}>()

const titleId = `${useId()}-customer`
const person = computed(() => `${props.customer}#${props.ticket ?? ''}`)

const internalTaken = ref(props.defaultTaken)
const isTaken = computed(() => props.taken ?? internalTaken.value)

// ── The clock counts on the client only, so server and client agree ──
const now = ref<number>()
const takenAt = ref<number>()
const since = computed(() => +props.waitingSince)
const waited = computed(() => (now.value == null ? 0 : now.value - since.value))
const withYou = computed(() => (now.value == null || takenAt.value == null ? 0 : now.value - takenAt.value))
let timer: ReturnType<typeof setTimeout> | undefined
function tick() {
  clearTimeout(timer)
  now.value = Date.now()
  // The next whole second of the clock on show
  const passed = isTaken.value ? withYou.value : waited.value
  timer = setTimeout(tick, 1000 - (((passed % 1000) + 1000) % 1000) + 4)
}
onMounted(() => {
  if (isTaken.value) takenAt.value = Date.now()
  tick()
})
watch(isTaken, (taken) => {
  if (taken) takenAt.value = Date.now()
  tick()
}, { flush: 'sync' })
watch(since, () => now.value != null && tick())

// ── Taking over and handing back ──
const busy = ref<'joining' | 'leaving' | null>(null)
const news = ref('')
let alive = true
let attempt = 0
const channelWord = computed(() => props.channel.charAt(0).toLowerCase() + props.channel.slice(1))

async function press() {
  if (busy.value) return
  const take = !isTaken.value
  const { customer } = props
  const mine = ++attempt
  const answer = take ? props.onTakeOver?.() : props.onHandBack?.()
  if (answer && typeof answer.then === 'function') {
    busy.value = take ? 'joining' : 'leaving'
    try {
      await answer
    }
    catch {
      if (!alive || mine !== attempt) return
      busy.value = null
      news.value = take ? `Could not take over from the agents. ${customer} is still waiting` : `Could not hand ${customer} back. They are still with you`
      return
    }
    if (!alive || mine !== attempt) return
  }
  busy.value = null
  internalTaken.value = take
  emit('update:taken', take)
  news.value = take ? `${customer} is with you now` : `${customer} is back with the agents`
}
// Another person took the card's place: whatever ran was about the last one
watch(person, () => {
  attempt++
  busy.value = null
  internalTaken.value = props.defaultTaken
})
onBeforeUnmount(() => {
  alive = false
  clearTimeout(timer)
})

const face = computed(() => busy.value ?? (isTaken.value ? 'back' : 'take'))
const FACES = [
  { key: 'take', label: 'Take over' },
  { key: 'joining', label: 'Joining' },
  { key: 'back', label: 'Hand back' },
  { key: 'leaving', label: 'Leaving' },
] as const
const buttonName = computed(() => ({
  take: `Take over the ${channelWord.value} with ${props.customer}`,
  joining: `Joining the ${channelWord.value} with ${props.customer}`,
  back: `Hand ${props.customer} back to the agents`,
  leaving: `Handing ${props.customer} back to the agents`,
})[face.value])

const logos = computed(() => props.agents.slice(0, MAX_LOGOS))
const rest = computed(() => props.agents.slice(MAX_LOGOS))
</script>

<template>
  <div class="hoqc" role="group" :aria-labelledby="titleId" :data-taken="isTaken || undefined">
    <div class="flex h-6 items-center justify-between gap-3">
      <span class="hoqc-tag">
        <span class="hoqc-glyph" aria-hidden="true"><slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-3.5" />
          <span v-else class="hoqc-bubble size-3.5"><UIcon name="i-lucide-message-square" class="size-full" /></span>
        </slot></span>
        <span :key="topic" class="hoqc-in truncate" :title="topic" dir="auto">{{ topic }}</span>
      </span>
      <span class="hoqc-stack">
        <span class="hoqc-who hoqc-you" aria-hidden="true">
          <span class="hoqc-disc"><PixelMark :cell="2.25" :gap="1" :radius="0.75" :twinkle="isTaken" /></span>
          <span class="hoqc-tip">You</span>
        </span>
        <span v-for="agent in logos" :key="agent.id" class="hoqc-who" aria-hidden="true">
          <span class="hoqc-disc">
            <span class="hoqc-logo" :style="{ color: agent.color }">
              <slot name="logo" :agent="agent">
                <UIcon v-if="agent.logo" :name="agent.logo" class="size-[13px]" />
                <PixelMark v-else :cells="filledPattern(agent.id)" :color="agent.color ?? 'var(--hoqc-mark)'" :cell="2.25" :gap="1" :radius="0.75" />
              </slot>
            </span>
          </span>
          <span class="hoqc-tip">{{ agent.name }}</span>
        </span>
        <span v-if="rest.length" class="hoqc-who" aria-hidden="true">
          <span class="hoqc-disc"><span class="hoqc-logo hoqc-rest"><bdi>+{{ rest.length }}</bdi></span></span>
          <span class="hoqc-tip">{{ listed(rest.map(a => a.name)) }}</span>
        </span>
        <span v-if="agents.length" class="sr-only">Tried by {{ listed(agents.map(a => a.name)) }}</span>
      </span>
    </div>

    <h3 :id="titleId" :key="person" class="hoqc-in hoqc-name" :title="customer" dir="auto">{{ customer }}</h3>

    <div class="flex h-7 items-center justify-between gap-3">
      <p class="hoqc-facts">
        <span class="hoqc-clock" aria-hidden="true">
          <span :data-on="!isTaken || undefined"><bdi>Waiting <b>{{ clock(waited) }}</b></bdi></span>
          <span :data-on="isTaken || undefined"><bdi>With you <b>{{ clock(withYou) }}</b></bdi></span>
        </span>
        <span class="sr-only">{{ isTaken ? `With you for ${spoken(withYou)}` : `Waiting for ${spoken(waited)}` }}</span>
        <span :key="`${person}-channel`" class="hoqc-in hoqc-channel" style="animation-delay: 50ms">
          <span class="grid shrink-0 place-items-center" aria-hidden="true">
            <slot name="channelIcon">
              <UIcon v-if="channelIcon" :name="channelIcon" class="size-[13px]" />
              <span v-else class="hoqc-bubble size-[13px]"><UIcon name="i-lucide-message-square" class="size-full" /></span>
            </slot>
          </span>
          <span class="hoqc-channel-name truncate" :title="channel" dir="auto">{{ channel }}</span>
        </span>
        <span v-if="ticket != null" :key="`${person}-ticket`" class="hoqc-in hoqc-ticket" style="animation-delay: 100ms">
          <span class="sr-only">Ticket </span><bdi>#{{ ticket }}</bdi>
        </span>
      </p>
      <button
        type="button"
        class="hoqc-btn"
        :data-face="face"
        :aria-label="buttonName"
        :aria-busy="!!busy || undefined"
        :aria-disabled="!!busy || undefined"
        @click="press"
      >
        <span v-for="f in FACES" :key="f.key" class="hoqc-face" :data-on="face === f.key || undefined" aria-hidden="true">
          <UIcon v-if="f.key === 'joining' || f.key === 'leaving'" name="i-lucide-loader-circle" class="hoqc-spin size-3.5" />{{ f.label }}
        </span>
      </button>
    </div>
    <span class="sr-only" role="status">{{ news }}</span>
  </div>
</template>

<style>
.hoqc {
  --hoqc-bg: #fff;
  --hoqc-fg: rgb(0 0 0 / 0.88);
  --hoqc-dim: rgb(0 0 0 / 0.45);
  --hoqc-faint: rgb(0 0 0 / 0.28);
  --hoqc-soft: #f4f4f5;
  --hoqc-solid: #1f1f1f;
  --hoqc-on-solid: #fff;
  --hoqc-disc: #fff;
  --hoqc-ring: rgb(0 0 0 / 0.08);
  --hoqc-drop: rgb(0 0 0 / 0.08);
  --hoqc-mark: rgb(0 96 226 / 0.78);
  --hoqc-tag: #e6f1fd;
  --hoqc-tag-text: #0a57c2;
  --hoqc-btn-sh: 0 0 0 0.5px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.06);
  position: relative;
  container-type: inline-size;
  width: 360px;
  max-width: 100%;
  margin-inline: auto;
  padding: 12px;
  border-radius: 16px;
  background: var(--hoqc-bg);
  box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.04), 0 6px 16px -8px rgb(0 0 0 / 0.1);
  color: var(--hoqc-fg);
  font-size: 13px;
  line-height: 20px;
}
.dark .hoqc, [data-theme="dark"] .hoqc {
  --hoqc-bg: #161618;
  --hoqc-fg: rgb(255 255 255 / 0.94);
  --hoqc-dim: rgb(255 255 255 / 0.46);
  --hoqc-faint: rgb(255 255 255 / 0.28);
  --hoqc-soft: #252528;
  --hoqc-solid: #ededed;
  --hoqc-on-solid: #161618;
  --hoqc-disc: #26262a;
  --hoqc-ring: rgb(255 255 255 / 0.1);
  --hoqc-drop: rgb(0 0 0 / 0.35);
  --hoqc-mark: rgb(77 141 255 / 0.85);
  --hoqc-tag: #13263b;
  --hoqc-tag-text: #7cbcff;
  --hoqc-btn-sh: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 1px 2px rgb(0 0 0 / 0.3);
  box-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.3), 0 10px 24px -10px rgb(0 0 0 / 0.6);
}

.hoqc-tag {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 22px;
  padding-inline: 6px 12px;
  border-radius: 6px;
  background: var(--hoqc-tag);
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  color: var(--hoqc-tag-text);
}
.hoqc-tag > .truncate { padding-inline-end: 0; }
.hoqc-glyph { display: grid; flex-shrink: 0; --hoqc-cut: var(--hoqc-tag); }
/* The default bubble: the outline icon filled in, with two lines of text cut out */
.hoqc-bubble { position: relative; display: block; }
.hoqc-bubble path { fill: currentColor; }
.hoqc-bubble::after {
  content: '';
  position: absolute;
  inset: 32% 26% 44%;
  background:
    linear-gradient(var(--hoqc-cut, var(--hoqc-bg)) 0 0) 0 0 / 100% 1.25px no-repeat,
    linear-gradient(var(--hoqc-cut, var(--hoqc-bg)) 0 0) 0 100% / 65% 1.25px no-repeat;
}

.hoqc-stack { display: flex; flex-shrink: 0; }
.hoqc-who { position: relative; width: 24px; height: 24px; }
/* Names read in their own direction, but line up with the card */
.hoqc [dir="auto"] { text-align: -webkit-match-parent; text-align: match-parent; }
.hoqc-who + .hoqc-who { margin-inline-start: -5px; }
.hoqc-disc {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--hoqc-disc);
  box-shadow: 0 0 0 1.5px var(--hoqc-bg), 0 0 0 2px var(--hoqc-ring), 0 1px 3px 1px var(--hoqc-drop);
  transition: translate 0.18s cubic-bezier(0.32, 0.72, 0, 1);
}
.hoqc-logo { display: grid; place-items: center; transition: opacity 0.4s ease; }
.hoqc-logo svg { fill: currentColor; }
.hoqc-rest { font-size: 10px; font-weight: 500; line-height: 1; color: var(--hoqc-dim); }
.hoqc[data-taken] .hoqc-logo { opacity: 0.45; }
/* You wait behind the first agent until you take over */
.hoqc-you { margin-inline-end: -19px; opacity: 0; scale: 0.4; pointer-events: none; transition: margin 0.42s cubic-bezier(0.32, 0.72, 0, 1), scale 0.42s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.24s ease; }
.hoqc-you:last-of-type { margin-inline-end: 0; }
.hoqc[data-taken] .hoqc-you { margin-inline-end: 0; opacity: 1; scale: 1; pointer-events: auto; }
.hoqc-tip {
  position: absolute;
  bottom: calc(100% + 4px);
  left: 50%;
  z-index: 2;
  max-width: 200px;
  overflow: hidden;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--hoqc-solid);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--hoqc-on-solid);
  opacity: 0;
  translate: -50% 4px;
  pointer-events: none;
  transition: opacity 0.14s ease, translate 0.18s cubic-bezier(0.32, 0.72, 0, 1);
}
@media (hover: hover) {
  .hoqc-who:hover { z-index: 1; }
  .hoqc-who:hover .hoqc-disc { translate: 0 -2px; }
  .hoqc-who:hover .hoqc-tip { opacity: 1; translate: -50% 0; }
}

.hoqc-name { margin: 14px 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; font-weight: 500; line-height: 22px; letter-spacing: -0.1px; }
.hoqc-facts { display: flex; align-items: center; gap: 10px; min-width: 0; margin: 0; font-size: 12px; line-height: 16px; white-space: nowrap; color: var(--hoqc-dim); }
.hoqc-clock { position: relative; flex-shrink: 0; font-variant-numeric: tabular-nums; }
.hoqc-clock b { font-weight: 400; }
.hoqc-clock > span { display: block; transition: opacity 0.26s ease, filter 0.26s ease, transform 0.26s ease; }
.hoqc-clock > span:not([data-on]) { position: absolute; inset-block-start: 0; inset-inline-start: 0; opacity: 0; filter: blur(4px); transform: translateY(4px); }
.hoqc-channel { display: flex; align-items: center; gap: 5px; min-width: 13px; overflow: hidden; }
.hoqc-ticket { flex-shrink: 0; color: var(--hoqc-faint); font-variant-numeric: tabular-nums; }
@container (max-width: 296px) { .hoqc-ticket { display: none; } }
@container (max-width: 244px) { .hoqc-channel-name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); } }

.hoqc-btn {
  position: relative;
  display: grid;
  flex-shrink: 0;
  height: 28px;
  padding-inline: 12px;
  border-radius: 8px;
  background: var(--hoqc-solid);
  box-shadow: var(--hoqc-btn-sh);
  font-weight: 500;
  color: var(--hoqc-on-solid);
  cursor: pointer;
  outline: none;
  transition: color 0.3s ease, background-color 0.3s ease, scale 0.12s ease;
}
.hoqc-btn:is([data-face="back"], [data-face="leaving"]) { background: var(--hoqc-soft); color: var(--hoqc-fg); }
.hoqc-btn:hover { background: color-mix(in srgb, var(--hoqc-solid) 86%, var(--hoqc-bg)); }
.hoqc-btn:is([data-face="back"], [data-face="leaving"]):hover { background: color-mix(in srgb, var(--hoqc-soft) 94%, var(--hoqc-fg)); }
.hoqc-btn:active:not([aria-disabled]) { scale: 0.97; }
.hoqc-btn[aria-disabled] { cursor: default; }
.hoqc-btn:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
@media (pointer: coarse) { .hoqc-btn::after { content: ''; position: absolute; inset: -8px 0; } }
.hoqc-face {
  grid-area: 1 / 1;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  opacity: 0;
  filter: blur(4px);
  transform: translateY(5px);
  transition: opacity 0.22s ease, filter 0.22s ease, transform 0.26s cubic-bezier(0.32, 0.72, 0, 1);
}
.hoqc-face[data-on] { opacity: 1; filter: none; transform: none; }
.hoqc-face[data-on] .hoqc-spin { animation: hoqc-spin 0.8s linear infinite; }

.hoqc-in { animation: hoqc-in 0.42s cubic-bezier(0.32, 0.72, 0, 1) backwards; }
@keyframes hoqc-in { from { opacity: 0; filter: blur(5px); translate: 0 4px; } }
@keyframes hoqc-spin { to { rotate: 360deg; } }

@media (prefers-reduced-motion: reduce) {
  .hoqc, .hoqc *, .hoqc *::after { animation: none !important; transition: none !important; }
}
</style>
