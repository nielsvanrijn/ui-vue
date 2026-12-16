<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import MessageSwap from './MessageSwap.vue'
import { cleanActions, DEFAULT_ACTIONS, DEFAULT_REASONS, fmt, ICONS, reducedMotion, whole, type FeedbackKind, type MessageActionKey } from './icons'

export interface MessageActionsProps {
  /** The message text – copied by Copy and used to time Read aloud */
  text?: string
  /** Which actions to show, in this order */
  actions?: MessageActionKey[]
  /** All versions of the message, or just how many there are. From 2 on the version switcher shows */
  versions?: number | string[]
  /** Controlled version (0-based), for v-model:version */
  version?: number
  /** Starting version when uncontrolled – defaults to the newest */
  defaultVersion?: number
  /** Keeps the regenerate arrow spinning while a new version is written */
  regenerating?: boolean
  /** Quick reasons in the feedback row. "Other" opens a small text field */
  reasons?: string[]
  /** Controlled playing state, for v-model:speaking – tie it to your speech player */
  speaking?: boolean
  /** How long an uncontrolled read aloud plays, in ms – defaults to an estimate from `text` */
  speakDuration?: number
  /** Faded until the message is hovered. Put data-ui-message on the message wrapper */
  quiet?: boolean
  /** Accessible name of the bar */
  label?: string
}

const props = withDefaults(defineProps<MessageActionsProps>(), {
  actions: () => DEFAULT_ACTIONS,
  version: undefined,
  defaultVersion: undefined,
  regenerating: false,
  reasons: () => DEFAULT_REASONS,
  speaking: undefined,
  quiet: true,
  label: 'Message actions',
})
const emit = defineEmits<{
  'update:version': [index: number]
  'copy': [text?: string]
  'regenerate': []
  /** "up" or "down" right away, null when taken back, and "down" with a reason when the feedback row is sent */
  'feedback': [kind: FeedbackKind | null, reason?: string]
  'update:speaking': [playing: boolean]
  'speak': [playing: boolean]
}>()

const uid = useId()
const actions = computed(() => cleanActions(props.actions))
const reasonList = computed(() => (Array.isArray(props.reasons) ? props.reasons : []))
const timers = new Set<ReturnType<typeof setTimeout>>()
function later(fn: () => void, ms: number) {
  const t = setTimeout(() => {
    timers.delete(t)
    fn()
  }, ms)
  timers.add(t)
  return t
}
function cancel(t: ReturnType<typeof setTimeout> | undefined) {
  if (t === undefined) return
  clearTimeout(t)
  timers.delete(t)
}

/* ----- Quiet: the message wrapper ([data-ui-message]) lights the bar up ----- */
// Set on this bar only from the wrapper's own events: a CSS :hover on the wrapper would restyle a long message on every pass
const root = ref<HTMLElement>()
let unbind: (() => void) | undefined
function bindQuiet() {
  unbind?.()
  unbind = undefined
  const el = root.value
  const message = props.quiet ? el?.closest<HTMLElement>('[data-ui-message]') : null
  if (!el || !message) return
  let pointer = false
  const sync = () => el.toggleAttribute('data-hot', pointer || message.contains(document.activeElement))
  const enter = () => {
    pointer = true
    sync()
  }
  const leave = () => {
    pointer = false
    sync()
  }
  const focus = () => requestAnimationFrame(sync)
  message.addEventListener('pointerenter', enter)
  message.addEventListener('pointerleave', leave)
  message.addEventListener('focusin', focus)
  message.addEventListener('focusout', focus)
  unbind = () => {
    message.removeEventListener('pointerenter', enter)
    message.removeEventListener('pointerleave', leave)
    message.removeEventListener('focusin', focus)
    message.removeEventListener('focusout', focus)
    el.removeAttribute('data-hot')
  }
}
onMounted(() => {
  bindQuiet()
  watch(() => props.quiet, bindQuiet)
})
onBeforeUnmount(() => {
  unbind?.()
  timers.forEach(clearTimeout)
})

/* ----- Status line for screen readers ----- */
const status = ref('')
const announce = (s: string) => (status.value = status.value === s ? `${s} ` : s)

/* ----- Versions ----- */
const count = computed(() => Math.max(1, whole(typeof props.versions === 'number' ? props.versions : Array.isArray(props.versions) ? props.versions.length : 1, 1)))
const inner = ref(Math.min(count.value - 1, Math.max(0, whole(props.defaultVersion, count.value - 1))))
const vote = ref<FeedbackKind | null>(null)
const panel = ref(false)
const reason = ref<string | null>(null)
const other = ref('')
const sent = ref(false)
watch(count, (next, prev) => {
  // A new version arrived: show it, and its vote starts fresh
  if (next > prev) {
    inner.value = next - 1
    vote.value = null
    panel.value = false
  }
})
const index = computed(() => Math.min(count.value - 1, Math.max(0, whole(props.version, inner.value))))
function goTo(i: number) {
  const next = Math.min(count.value - 1, Math.max(0, i))
  if (next === index.value) return
  if (props.version === undefined) inner.value = next
  emit('update:version', next)
  announce(`Version ${fmt(next + 1)} of ${fmt(count.value)}`)
}

/* ----- Copy ----- */
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined
function copy() {
  try {
    if (props.text !== undefined) navigator.clipboard?.writeText(props.text).catch(() => {})
  }
  catch {
    // No clipboard here (insecure page, old browser) – the check still confirms the press
  }
  emit('copy', props.text)
  copied.value = true
  cancel(copyTimer)
  copyTimer = later(() => (copied.value = false), 1600)
  announce('Copied')
}

/* ----- Regenerate ----- */
const spin = ref(0)
function regenerate() {
  spin.value++
  emit('regenerate')
  announce('Regenerating')
}

/* ----- Feedback ----- */
let sentTimer: ReturnType<typeof setTimeout> | undefined
function thumbsUp() {
  if (vote.value === 'up') {
    vote.value = null
    emit('feedback', null)
    return
  }
  vote.value = 'up'
  panel.value = false
  emit('feedback', 'up')
  announce('Marked as good response')
}
function thumbsDown() {
  if (vote.value === 'down') {
    vote.value = null
    panel.value = false
    emit('feedback', null)
    return
  }
  vote.value = 'down'
  panel.value = true
  sent.value = false
  reason.value = null
  other.value = ''
  cancel(sentTimer)
  emit('feedback', 'down')
  announce('Marked as bad response. Tell us what went wrong below')
}
function send() {
  if (!reason.value || sent.value) return
  emit('feedback', 'down', reason.value === 'Other' ? other.value.trim() || 'Other' : reason.value)
  sent.value = true
  announce('Thanks for the feedback')
  sentTimer = later(() => (panel.value = false), reducedMotion() ? 1200 : 1500)
}
const downBtn = ref<HTMLButtonElement[]>()
function closePanel() {
  panel.value = false
  downBtn.value?.[0]?.focus()
}
function onPanelKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.stopPropagation()
    closePanel()
  }
}

/* ----- Read aloud ----- */
const innerSpeaking = ref(false)
const playing = computed(() => props.speaking ?? innerSpeaking.value)
const duration = computed(() => {
  const words = props.text ? props.text.trim().split(/\s+/).length : 0
  return typeof props.speakDuration === 'number' && props.speakDuration > 0 ? props.speakDuration : Math.max(2600, words * 380)
})
let speakTimer: ReturnType<typeof setTimeout> | undefined
watch([innerSpeaking, () => props.speaking, duration], () => {
  cancel(speakTimer)
  if (props.speaking !== undefined || !innerSpeaking.value) return
  speakTimer = later(() => {
    innerSpeaking.value = false
    emit('speak', false)
    announce('Finished reading')
  }, duration.value)
})
function speak() {
  const next = !playing.value
  if (props.speaking === undefined) innerSpeaking.value = next
  emit('update:speaking', next)
  emit('speak', next)
  announce(next ? 'Reading aloud' : 'Stopped reading')
}

const active = computed(() => copied.value || panel.value || playing.value || props.regenerating)
</script>

<template>
  <div ref="root" class="amac" :data-quiet="quiet || undefined" :data-active="active || undefined">
    <div class="amac-bar" role="group" :aria-label="label">
      <template v-for="key in actions" :key="key">
        <span v-if="key === 'copy'" class="amac-item" :data-flash="copied || undefined">
          <button
            type="button"
            class="amac-btn amac-btn--copy"
            :aria-label="copied ? 'Copied' : 'Copy message'"
            :data-done="copied || undefined"
            @click="copy"
          >
            <span class="amac-icon amac-morph">
              <span class="amac-layer" :data-on="!copied || undefined">
                <svg viewBox="0 0 16 16" class="amac-glyph" data-solid aria-hidden="true"><path :d="ICONS.copy" /></svg>
              </span>
              <span class="amac-layer" :data-on="copied || undefined">
                <svg viewBox="0 0 16 16" class="amac-glyph" data-solid aria-hidden="true"><path :d="ICONS.check" /></svg>
              </span>
            </span>
          </button>
          <span class="amac-tip" aria-hidden="true"><MessageSwap :id="copied ? 'Copied' : 'Copy'">{{ copied ? 'Copied' : 'Copy' }}</MessageSwap></span>
        </span>

        <span v-else-if="key === 'regenerate'" class="amac-regen">
          <span class="amac-item">
            <button
              type="button"
              class="amac-btn amac-btn--regenerate"
              aria-label="Regenerate response"
              :data-busy="regenerating || undefined"
              @click="regenerate"
            >
              <span class="amac-icon">
                <span :key="spin" class="amac-spin" :data-spin="spin || undefined">
                  <svg viewBox="0 0 16 16" class="amac-glyph" aria-hidden="true"><path :d="ICONS.redo" /></svg>
                </span>
              </span>
            </button>
            <span class="amac-tip" aria-hidden="true">
              <MessageSwap :id="regenerating ? 'Writing…' : 'Regenerate'">{{ regenerating ? 'Writing…' : 'Regenerate' }}</MessageSwap>
            </span>
          </span>
          <span class="amac-versions" :data-open="count > 1 || undefined" :inert="count < 2">
            <span class="amac-versions-clip" role="group" aria-label="Versions">
              <button type="button" class="amac-step" data-dir="prev" aria-label="Previous version" :disabled="index === 0" @click="goTo(index - 1)">
                <svg viewBox="0 0 16 16" class="amac-glyph" data-solid aria-hidden="true"><path :d="ICONS.next" /></svg>
              </button>
              <span class="amac-count" :aria-label="`Version ${fmt(index + 1)} of ${fmt(count)}`">
                <MessageSwap :id="String(index)" class="amac-count-now">{{ fmt(index + 1) }}</MessageSwap>
                <span aria-hidden="true">/</span>
                <MessageSwap :id="String(count)" class="amac-count-all">{{ fmt(count) }}</MessageSwap>
              </span>
              <button type="button" class="amac-step" data-dir="next" aria-label="Next version" :disabled="index >= count - 1" @click="goTo(index + 1)">
                <svg viewBox="0 0 16 16" class="amac-glyph" data-solid aria-hidden="true"><path :d="ICONS.next" /></svg>
              </button>
            </span>
          </span>
        </span>

        <template v-else-if="key === 'feedback'">
          <span class="amac-item">
            <button type="button" class="amac-btn amac-btn--up" aria-label="Good response" :aria-pressed="vote === 'up'" @click="thumbsUp">
              <span class="amac-icon amac-thumb">
                <svg viewBox="0 0 16 16" class="amac-glyph" data-solid aria-hidden="true"><path :d="ICONS.thumb" /></svg>
              </span>
            </button>
            <span class="amac-tip" aria-hidden="true">
              <MessageSwap :id="vote === 'up' ? 'Thanks!' : 'Good response'">{{ vote === 'up' ? 'Thanks!' : 'Good response' }}</MessageSwap>
            </span>
          </span>
          <span class="amac-item">
            <button
              ref="downBtn"
              type="button"
              class="amac-btn amac-btn--down"
              aria-label="Bad response"
              :aria-pressed="vote === 'down'"
              :aria-expanded="panel"
              :aria-controls="`${uid}-feedback`"
              @click="thumbsDown"
            >
              <span class="amac-icon amac-thumb">
                <svg viewBox="0 0 16 16" class="amac-glyph" data-solid aria-hidden="true"><path :d="ICONS.thumb" /></svg>
              </span>
            </button>
            <span class="amac-tip" aria-hidden="true"><MessageSwap id="Bad response">Bad response</MessageSwap></span>
          </span>
        </template>

        <span v-else class="amac-item">
          <button
            type="button"
            class="amac-btn amac-btn--speak"
            :aria-label="playing ? 'Stop reading' : 'Read aloud'"
            :aria-pressed="playing"
            @click="speak"
          >
            <span class="amac-icon amac-morph">
              <span class="amac-layer" :data-on="!playing || undefined">
                <svg viewBox="0 0 16 16" class="amac-glyph" aria-hidden="true">
                  <path class="amac-fill" :d="ICONS.speakerBody" />
                  <path :d="ICONS.speakerWaves" />
                </svg>
              </span>
              <span class="amac-layer amac-eq" :data-on="playing || undefined"><i /><i /><i /><i /></span>
            </span>
          </button>
          <span class="amac-tip" aria-hidden="true">
            <MessageSwap :id="playing ? 'Stop' : 'Read aloud'">{{ playing ? 'Stop' : 'Read aloud' }}</MessageSwap>
          </span>
        </span>
      </template>
    </div>

    <div v-if="actions.includes('feedback')" :id="`${uid}-feedback`" class="amac-fold" :data-open="panel || undefined" :inert="!panel">
      <div class="amac-clip">
        <div class="amac-panel" role="group" :aria-labelledby="`${uid}-ask`" @keydown="onPanelKey">
          <div class="amac-panel-head">
            <span :id="`${uid}-ask`" class="amac-ask">What went wrong?</span>
            <button type="button" class="amac-close" aria-label="Close feedback" @click="closePanel">
              <svg viewBox="0 0 16 16" class="amac-glyph" aria-hidden="true"><path :d="ICONS.close" /></svg>
            </button>
          </div>
          <div class="amac-chips">
            <button
              v-for="(r, i) in reasonList"
              :key="`${r}-${i}`"
              type="button"
              class="amac-chip"
              :aria-pressed="reason === r"
              :disabled="sent"
              :title="r"
              dir="auto"
              @click="reason = reason === r ? null : r"
            >
              {{ r }}
            </button>
            <button
              type="button"
              class="amac-send"
              :data-sent="sent || undefined"
              :disabled="!reason"
              :aria-disabled="sent || undefined"
              @click="send"
            >
              <MessageSwap :id="sent ? 'sent' : 'send'">
                <template v-if="sent">
                  <svg viewBox="0 0 16 16" class="amac-glyph" aria-hidden="true"><path :d="ICONS.tick" /></svg>
                  Thanks!
                </template>
                <template v-else>
                  Send
                </template>
              </MessageSwap>
            </button>
          </div>
          <div v-if="reasonList.includes('Other')" class="amac-fold" :data-open="(reason === 'Other' && !sent) || undefined" :inert="reason !== 'Other' || sent">
            <div class="amac-clip">
              <input
                v-model="other"
                class="amac-input"
                placeholder="Tell us more (optional)"
                dir="auto"
                aria-label="What went wrong, in your words"
                @keydown.enter="send"
              >
            </div>
          </div>
        </div>
      </div>
    </div>

    <span class="amac-sr" aria-live="polite">{{ status }}</span>
  </div>
</template>

<style>
.amac {
  --amac-card: #ffffff;
  --amac-strong: #000000;
  --amac-ink: rgba(0, 0, 0, 0.88);
  --amac-text: rgba(0, 0, 0, 0.61);
  --amac-muted: rgba(0, 0, 0, 0.45);
  --amac-faint: rgba(0, 0, 0, 0.27);
  --amac-icon: rgba(0, 0, 0, 0.447);
  --amac-line: rgba(0, 0, 0, 0.06);
  --amac-fill: rgba(0, 0, 0, 0.06);
  --amac-wash: rgba(0, 0, 0, 0.03);
  --amac-solid: rgba(0, 0, 0, 0.88);
  --amac-solid-hover: rgba(0, 0, 0, 0.8);
  --amac-on-solid: #fcfcfc;
  --amac-accent: rgba(0, 96, 226, 0.765);
  --amac-ok: #1e8a4f;
  --amac-ok-bg: color-mix(in srgb, #5fc88a 8%, transparent);
  /* Strokes are shadows: a 0.5px hairline plus a soft lift */
  --amac-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --amac-shadow-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --amac-focus: rgba(0, 96, 226, 0.7);
  --amac-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --amac-radius: 6px;
  box-sizing: border-box;
  display: block;
  width: 100%;
  min-width: 0;
  container-type: inline-size;
  font-family: "Inter", "InterVariable", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--amac-ink);
  text-align: left;
  -webkit-font-smoothing: antialiased;
}
.dark .amac {
  --amac-card: #1c1c1e;
  --amac-strong: #ffffff;
  --amac-ink: rgba(255, 255, 255, 0.9);
  --amac-text: rgba(255, 255, 255, 0.62);
  --amac-muted: rgba(255, 255, 255, 0.46);
  --amac-faint: rgba(255, 255, 255, 0.3);
  --amac-icon: rgba(255, 255, 255, 0.5);
  --amac-line: rgba(255, 255, 255, 0.08);
  --amac-fill: rgba(255, 255, 255, 0.08);
  --amac-wash: rgba(255, 255, 255, 0.04);
  --amac-solid: rgba(255, 255, 255, 0.9);
  --amac-solid-hover: rgba(255, 255, 255, 0.8);
  --amac-on-solid: #1c1c1e;
  --amac-accent: #4fb0fe;
  --amac-ok: #5fc88a;
  --amac-ok-bg: color-mix(in srgb, #7dcf9f 14%, transparent);
  --amac-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --amac-shadow-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.6);
  --amac-focus: rgba(77, 141, 255, 0.8);
}
.amac *, .amac *::before, .amac *::after { box-sizing: border-box; }
:where(.amac) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.amac button:focus-visible { outline: 2px solid var(--amac-focus); outline-offset: 2px; }
/* Typing in a field: no ring – the caret shows where you are, the edge only firms up a little */
.amac .amac-input:is(:focus, :focus-visible) { outline: none; box-shadow: var(--amac-shadow), inset 0 0 0 0.5px var(--amac-faint); }
.amac svg { display: block; flex: none; }
.amac-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

/* ----- The bar: quiet until the message is hovered, something inside is focused or busy ----- */
.amac-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 2px; min-height: 28px; transition: opacity 240ms ease; }
.amac[data-quiet] .amac-bar { opacity: 0.6; }
.amac[data-quiet]:hover .amac-bar,
.amac[data-quiet]:focus-within .amac-bar,
.amac[data-quiet][data-active] .amac-bar,
.amac[data-quiet][data-hot] .amac-bar { opacity: 1; }

.amac-item { position: relative; display: inline-flex; flex: none; }
.amac-btn { display: grid; place-items: center; width: 28px; height: 28px; border-radius: var(--amac-radius); color: var(--amac-icon); transition: background-color 160ms ease, color 160ms ease, box-shadow 160ms ease; }
.amac-btn:hover { background: var(--amac-wash); color: var(--amac-ink); }
.amac-btn:active .amac-icon { transform: scale(0.9); }
.amac-btn[aria-pressed="true"],
.amac-btn[aria-pressed="true"]:hover { background: var(--amac-fill); box-shadow: inset 0 0 0 0.5px var(--amac-line); color: var(--amac-ink); }
.amac-btn--copy[data-done] { color: var(--amac-ok); }

.amac-icon { position: relative; display: grid; place-items: center; width: 16px; height: 16px; transition: transform 160ms var(--amac-ease); }
.amac-glyph { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; }
.amac-glyph[data-solid] { fill: currentColor; stroke: none; }
.amac-fill { fill: currentColor; stroke: none; }

/* Two icons on top of each other – one blurs away while the other comes in */
.amac-morph { display: grid; }
.amac-layer { grid-area: 1 / 1; display: grid; place-items: center; opacity: 0; transform: scale(0.6); filter: blur(2px); transition: opacity 200ms ease, transform 300ms var(--amac-ease), filter 200ms ease; }
.amac-layer[data-on] { opacity: 1; transform: none; filter: none; }

.amac-spin { display: grid; place-items: center; }
.amac-spin[data-spin] { animation: amac-spin 640ms var(--amac-ease); }
.amac-btn[data-busy] { color: var(--amac-ink); }
.amac-btn[data-busy] .amac-spin { animation: amac-spin 900ms linear infinite; }

/* Thumbs down is the same glyph upside down; a vote gives it a little pop */
.amac-btn--down .amac-glyph { transform: scaleY(-1); }
.amac-btn[aria-pressed="true"] .amac-thumb { animation: amac-pop 420ms var(--amac-ease); }

/* Read aloud: four bars in the accent blue that bounce while it plays */
.amac-eq { display: flex; align-items: center; justify-content: center; gap: 2px; width: 16px; height: 16px; color: var(--amac-accent); }
.amac-eq i { display: block; width: 2px; height: 11px; border-radius: 1px; background: currentColor; transform: scaleY(0.3); }
.amac-eq[data-on] i { animation: amac-eq 900ms ease-in-out infinite; }
.amac-eq[data-on] i:nth-child(2) { animation-delay: -300ms; animation-duration: 760ms; }
.amac-eq[data-on] i:nth-child(3) { animation-delay: -520ms; animation-duration: 1000ms; }
.amac-eq[data-on] i:nth-child(4) { animation-delay: -140ms; animation-duration: 820ms; }

/* ----- Tooltips: on hover after a beat, on keyboard focus, and briefly after Copy ----- */
.amac-tip { position: absolute; bottom: calc(100% + 6px); left: 50%; z-index: 3; display: block; width: max-content; padding: 2px 8px; border-radius: 6px; background: var(--amac-card); box-shadow: var(--amac-shadow-pop); font-size: 12px; font-weight: 500; line-height: 20px; color: var(--amac-ink); white-space: nowrap; pointer-events: none; opacity: 0; transform: translate(-50%, 3px); transition: opacity 140ms ease, transform 200ms var(--amac-ease); }
.amac-btn:focus-visible + .amac-tip,
.amac-item[data-flash] .amac-tip { opacity: 1; transform: translate(-50%, 0); transition-delay: 0ms; }
@media (hover: hover) {
  .amac-item:hover .amac-tip { opacity: 1; transform: translate(-50%, 0); transition-delay: 380ms; }
}

/* ----- Version switcher: unfolds next to Regenerate once there are two versions ----- */
.amac-regen { display: inline-flex; align-items: center; flex: none; }
.amac-versions { display: grid; grid-template-columns: 0fr; opacity: 0; transition: grid-template-columns 420ms var(--amac-ease), opacity 220ms ease; }
.amac-versions[data-open] { grid-template-columns: 1fr; opacity: 1; transition: grid-template-columns 420ms var(--amac-ease), opacity 320ms ease 100ms; }
.amac-versions-clip { display: flex; align-items: center; min-width: 0; overflow: hidden; padding-right: 2px; }
.amac-step { display: grid; flex: none; place-items: center; width: 20px; height: 28px; border-radius: var(--amac-radius); color: var(--amac-icon); transition: background-color 160ms ease, color 160ms ease, opacity 160ms ease; }
.amac-step[data-dir="prev"] .amac-glyph { transform: scaleX(-1); }
.amac-step:hover:not(:disabled) { background: var(--amac-wash); color: var(--amac-ink); }
.amac-step:disabled { cursor: default; opacity: 0.45; }
.amac-count { display: inline-flex; align-items: center; gap: 2px; padding: 0 2px; font-size: 12px; line-height: 16px; color: var(--amac-faint); white-space: nowrap; font-variant-numeric: tabular-nums; }
.amac-count-now { color: var(--amac-ink); font-weight: 500; }
.amac-count-all { color: var(--amac-muted); }

/* ----- Feedback row: unfolds below the bar, inside the card the bar sits in ----- */
.amac-fold { display: grid; grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 420ms var(--amac-ease), opacity 220ms ease; }
.amac-fold[data-open] { grid-template-rows: 1fr; opacity: 1; transition: grid-template-rows 420ms var(--amac-ease), opacity 320ms ease 80ms; }
/* The 3px keep hairlines and focus rings from being clipped */
.amac-clip { min-height: 0; overflow: hidden; margin: -3px; padding: 3px; }
.amac-panel { padding: 10px 8px 8px; }
.amac-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 24px; }
.amac-ask { font-size: 13px; font-weight: 500; line-height: 20px; color: var(--amac-strong); }
.amac-close { display: grid; flex: none; place-items: center; width: 24px; height: 24px; margin-right: -4px; border-radius: var(--amac-radius); color: var(--amac-icon); transition: background-color 160ms ease, color 160ms ease; }
.amac-close:hover { background: var(--amac-wash); color: var(--amac-ink); }
.amac-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; }
.amac-chip { max-width: 100%; overflow: hidden; text-overflow: ellipsis; height: 28px; padding: 4px 10px; border-radius: var(--amac-radius); box-shadow: inset 0 0 0 0.5px var(--amac-line); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--amac-text); white-space: nowrap; transition: background-color 140ms ease, color 140ms ease, opacity 200ms ease; }
.amac-chip:hover:not(:disabled) { background: var(--amac-wash); color: var(--amac-ink); }
.amac-chip[aria-pressed="true"], .amac-chip[aria-pressed="true"]:hover:not(:disabled) { background: var(--amac-fill); color: var(--amac-ink); }
.amac-chip:disabled { cursor: default; }
.amac-chip:disabled:not([aria-pressed="true"]) { opacity: 0.45; }
/* Send: the dark chip; once sent a soft green fill */
.amac-send { display: inline-flex; align-items: center; justify-content: center; min-width: 60px; height: 28px; margin-left: auto; padding: 0 10px; border-radius: var(--amac-radius); background: var(--amac-solid); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--amac-on-solid); white-space: nowrap; transition: background-color 220ms ease, color 220ms ease, opacity 200ms ease; }
.amac-send:hover:not(:disabled):not([data-sent]) { background: var(--amac-solid-hover); }
.amac-send:disabled { cursor: default; opacity: 0.3; }
.amac-send[data-sent] { cursor: default; background: var(--amac-ok-bg); color: var(--amac-ok); }
.amac-send .amac-glyph { width: 14px; height: 14px; stroke-width: 1.5; }
.amac-input { display: block; width: 100%; height: 32px; margin-top: 8px; padding: 0 10px; border: 0; border-radius: 6px; background: var(--amac-card); box-shadow: var(--amac-shadow); font: inherit; font-size: 13px; line-height: 20px; color: var(--amac-ink); outline: none; }
.amac-input::placeholder { color: var(--amac-faint); }

@keyframes amac-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@keyframes amac-pop { 0% { transform: scale(1); } 40% { transform: scale(1.22) rotate(-8deg); } 100% { transform: scale(1); } }
@keyframes amac-eq { 0%, 100% { transform: scaleY(0.3); } 50% { transform: scaleY(1); } }

/* Narrow: the feedback row stacks its send button under the reasons */
@container (max-width: 320px) {
  .amac-send { flex-basis: 100%; }
}

@media (pointer: coarse) {
  .amac[data-quiet] .amac-bar { opacity: 1; }
  .amac-btn { width: 36px; height: 36px; }
  .amac-step { width: 28px; height: 36px; }
  .amac-chip, .amac-send { height: 34px; padding-top: 7px; padding-bottom: 7px; }
  .amac-close { width: 32px; height: 32px; }
  .amac-input { height: 38px; }
}

@media (prefers-reduced-motion: reduce) {
  .amac *, .amac *::before, .amac *::after { animation: none !important; transition: none !important; }
  .amac-eq[data-on] i:nth-child(odd) { transform: scaleY(0.8); }
  .amac-eq[data-on] i:nth-child(even) { transform: scaleY(0.5); }
}
</style>
