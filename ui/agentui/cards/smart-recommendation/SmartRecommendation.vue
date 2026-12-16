<script lang="ts">
import type { VNodeChild } from 'vue'

export interface Recommendation {
  id: string
  /** Short name, used in the accept button, e.g. "Incremental sync" */
  label: string
  /** One sentence why – text, or vnodes for emphasis (h('strong', …)) */
  reason: VNodeChild
  /** 0 = no signal, 1 = weak, 2 = good, 3 = strong */
  signal: 0 | 1 | 2 | 3
}

const signalText = ['No signal', 'Weak signal', 'Good signal', 'Strong signal']
/** Any signal outside 0–3 (NaN, "3", 7, -1) is read as the nearest valid level, NaN as no signal */
function level(s: unknown): 0 | 1 | 2 | 3 {
  const n = Math.round(Number(s))
  return (Number.isFinite(n) ? Math.min(3, Math.max(0, n)) : 0) as 0 | 1 | 2 | 3
}
/** "Incremental sync" → "incremental sync", but "AWS backup" and "S3 sync" keep their capitals */
const lowerFirst = (s: string) => (/^\p{Lu}\p{Ll}/u.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s)

/** Renders a VNodeChild in a template */
const Render = (p: { node: VNodeChild }) => p.node
Render.props = ['node']
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'

export interface SmartRecommendationProps {
  title?: string
  /** First entry is the recommendation, the rest are offered as alternatives */
  options: Recommendation[]
  defaultOpen?: boolean
  /** Whether the reason is shown, for v-model:open */
  open?: boolean
}

const props = withDefaults(defineProps<SmartRecommendationProps>(), {
  title: 'Smart recommendation',
  defaultOpen: true,
  open: undefined,
})
const emit = defineEmits<{
  'accept': [option: Recommendation]
  'undo': [option: Recommendation]
  'update:open': [open: boolean]
}>()
defineSlots<{ reason?: (p: { option: Recommendation, recommended: boolean }) => unknown }>()

// By position, so two options with the same id stay apart
const chosen = ref(0)
const accepted = ref<number | null>(null)
const ownOpen = ref(props.defaultOpen)
const isOpen = computed(() => props.open ?? ownOpen.value)
const menu = ref(false)
const alt = ref<HTMLElement>()
const pop = ref<HTMLElement>()
const flip = ref(false)

function setOpen(v: boolean) {
  if (props.open === undefined) ownOpen.value = v
  emit('update:open', v)
}

const at = computed(() => chosen.value < props.options.length ? chosen.value : 0)
const current = computed(() => props.options[at.value])
const isRecommended = computed(() => at.value === 0)
const done = computed(() => accepted.value === at.value)
const signal = computed(() => level(current.value?.signal))
const acceptText = computed(() => `Accept ${lowerFirst(String(current.value?.label ?? ''))}`)

function away(e: PointerEvent) {
  if (!alt.value?.contains(e.target as Node)) menu.value = false
}
function esc(e: KeyboardEvent) {
  if (e.key === 'Escape') menu.value = false
}
function unlisten() {
  window.removeEventListener('pointerdown', away)
  window.removeEventListener('keydown', esc)
}

watch(menu, async (m) => {
  unlisten()
  if (!m) {
    flip.value = false
    return
  }
  window.addEventListener('pointerdown', away)
  window.addEventListener('keydown', esc)
  await nextTick()
  // When the button sits at the start of its row, the menu opens to the right instead of past the card's left edge
  const card = alt.value?.closest<HTMLElement>('.src')
  if (!alt.value || !pop.value || !card || getComputedStyle(alt.value).position === 'static') {
    flip.value = false
    return
  }
  flip.value = alt.value.getBoundingClientRect().right - pop.value.offsetWidth < card.getBoundingClientRect().left - 24
})
onBeforeUnmount(unlisten)

function pick(i: number) {
  chosen.value = i
  menu.value = false
  setOpen(true)
}
function accept() {
  if (!current.value) return
  accepted.value = at.value
  menu.value = false
  emit('accept', current.value)
}
function undo() {
  if (!current.value) return
  accepted.value = null
  emit('undo', current.value)
}
</script>

<template>
  <!-- Nothing to recommend – render nothing -->
  <section v-if="current" class="src" :aria-label="title" :data-accepted="done || undefined">
    <button type="button" class="src-head" :aria-expanded="isOpen" @click="setOpen(!isOpen)">
      <svg viewBox="0 0 16 16" class="src-mark" aria-hidden="true">
        <path d="M6.5 2.2c.2 0 .36.14.4.33.53 2.6 1.4 3.48 4 4.02a.4.4 0 0 1 0 .79c-2.6.53-3.47 1.4-4 4a.4.4 0 0 1-.8 0c-.53-2.6-1.4-3.47-4-4a.4.4 0 0 1 0-.79c2.6-.54 3.47-1.42 4-4.02a.4.4 0 0 1 .4-.33Z" />
        <path d="M12 9.6c.12 0 .22.08.25.2.28 1.3.72 1.75 2.03 2.03a.25.25 0 0 1 0 .49c-1.31.28-1.75.72-2.03 2.03a.25.25 0 0 1-.5 0c-.28-1.31-.72-1.75-2.03-2.03a.25.25 0 0 1 0-.49c1.31-.28 1.75-.73 2.03-2.03a.25.25 0 0 1 .25-.2Z" />
      </svg>
      <span class="src-title" dir="auto" :title="title">{{ title }}</span>
      <span v-if="!isRecommended" class="src-pill">Alternative</span>
      <span class="src-chevron">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m4.5 6.25 3.5 3.5 3.5-3.5" /></svg>
      </span>
    </button>
    <div class="src-body" :data-open="isOpen || undefined" :inert="!isOpen">
      <p :key="at" class="src-reason" dir="auto">
        <slot name="reason" :option="current" :recommended="isRecommended">
          <Render :node="current.reason" />
        </slot>
      </p>
    </div>

    <footer class="src-foot">
      <span class="src-signal" :data-level="signal" :title="signalText[signal]">
        <span class="src-bars" aria-hidden="true">
          <span v-for="n in 3" :key="n" :data-on="signal >= n || undefined" />
        </span>
        {{ signalText[signal] }}
      </span>

      <div class="src-actions">
        <div v-if="options.length > 1 && !done" ref="alt" class="src-alt">
          <button
            type="button"
            class="src-btn src-btn--icon"
            aria-haspopup="menu"
            :aria-expanded="menu"
            @click="menu = !menu"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5v-9M2.75 5.75 5 3.5l2.25 2.25M11 3.5v9M8.75 10.25 11 12.5l2.25-2.25" /></svg>
            Alternatives
          </button>
          <div v-if="menu" ref="pop" class="src-menu" role="menu" :data-flip="flip || undefined">
            <button
              v-for="(o, i) in options"
              :key="`${o.id}-${i}`"
              type="button"
              role="menuitemradio"
              :aria-checked="i === at"
              class="src-option"
              @click="pick(i)"
            >
              <span class="src-option-label">
                <span class="src-option-name" dir="auto" :title="o.label">{{ o.label }}</span>
                <span v-if="i === 0" class="src-tag">Recommended</span>
              </span>
              <span class="src-mini" :data-level="level(o.signal)" :aria-label="signalText[level(o.signal)]">
                <span v-for="n in 3" :key="n" :data-on="level(o.signal) >= n || undefined" />
              </span>
            </button>
          </div>
        </div>
        <template v-if="done">
          <span class="src-done" role="status">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
            <span class="src-done-text" :title="`${current.label} accepted`"><bdi>{{ current.label }}</bdi> accepted</span>
          </span>
          <button type="button" class="src-btn src-btn--icon" @click="undo">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 6.5h6.25a2.75 2.75 0 0 1 0 5.5H8M5.75 4.25 3.5 6.5l2.25 2.25" /></svg>
            Undo
          </button>
        </template>
        <button v-else type="button" class="src-btn src-btn--primary" :title="acceptText" @click="accept">
          <span class="src-btn-text">{{ acceptText }}</span>
        </button>
      </div>
    </footer>
  </section>
</template>

<style>
/* Colors and motion as variables – override them on .src */
.src {
  --src-card: #ffffff;
  --src-strong: #000000;
  --src-ink: rgba(0, 0, 0, 0.88);
  --src-text: rgba(0, 0, 0, 0.61);
  --src-muted: rgba(0, 0, 0, 0.45);
  --src-faint: rgba(0, 0, 0, 0.27);
  --src-icon: rgba(0, 0, 0, 0.447);
  --src-line: rgba(0, 0, 0, 0.06);
  --src-wash: rgba(0, 0, 0, 0.03);
  --src-fill: rgba(0, 0, 0, 0.06);
  --src-bar: rgba(0, 0, 0, 0.1);
  --src-accent: rgba(0, 96, 226, 0.765);
  --src-accent-bg: rgba(0, 96, 226, 0.05);
  --src-accent-line: rgba(0, 96, 226, 0.35);
  --src-tag: rgba(0, 96, 226, 0.08);
  --src-alt: #a651f0;
  --src-alt-bg: color-mix(in srgb, #a651f0 10%, transparent);
  --src-ok: #1e8a4f;
  --src-ok-bg: color-mix(in srgb, #5fc88a 8%, transparent);
  --src-warn: #e8b000;
  --src-solid: rgba(0, 0, 0, 0.88);
  --src-solid-hover: rgba(0, 0, 0, 0.8);
  --src-on-solid: #fcfcfc;
  /* Strokes are shadows: a 0.5px hairline plus a soft lift */
  --src-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --src-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 3px 0 rgba(0, 0, 0, 0.07);
  --src-shadow-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 12px 28px -10px rgba(0, 0, 0, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --src-focus: rgba(0, 96, 226, 0.7);
  --src-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
  container-type: inline-size;
  width: 100%;
  max-width: 440px;
  /* One white card – the edge is a shadow, not a border */
  border-radius: 10px;
  background: var(--src-card);
  box-shadow: var(--src-shadow);
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--src-ink);
  text-align: left;
  -webkit-font-smoothing: antialiased;
}
.src *, .src *::before, .src *::after { box-sizing: border-box; }
:where(.src) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
:where(.src) svg { display: block; flex: none; }
.src button:focus-visible { outline: 2px solid var(--src-focus); outline-offset: 2px; }

/* The heading row folds the reason in and out */
.src-head {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 44px;
  padding: 0 12px 0 16px;
  border-radius: 10px 10px 0 0;
  text-align: left;
  transition: background-color 140ms ease;
}
.src-head:hover { background: var(--src-wash); }
.src button.src-head:focus-visible { outline-offset: -2px; }
.src-mark { width: 16px; height: 16px; fill: var(--src-accent); }
.src-title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-weight: 500; color: var(--src-strong); }
.src-pill {
  flex: none;
  padding: 0 6px;
  border-radius: 5px;
  background: var(--src-alt-bg);
  font-size: 12px;
  font-weight: 500;
  line-height: 20px;
  color: var(--src-alt);
  animation: src-swap 300ms var(--src-ease);
}
.src-chevron {
  display: grid;
  place-items: center;
  flex: none;
  width: 20px;
  height: 20px;
  margin-left: auto;
  color: var(--src-icon);
  transition: transform 280ms var(--src-ease), color 140ms ease;
}
.src-head:hover .src-chevron { color: var(--src-ink); }
.src-head[aria-expanded="false"] .src-chevron { transform: rotate(-90deg); }

/* Only the reason folds – the last row never gets clipped */
.src-body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 340ms var(--src-ease);
}
.src-body[data-open] { grid-template-rows: 1fr; }
.src-reason {
  min-height: 0;
  overflow: hidden;
  margin: 0;
  padding: 0 16px;
  font-size: 13px;
  line-height: 20px;
  color: var(--src-text);
  text-align: start;
  white-space: pre-line;
  overflow-wrap: anywhere;
  animation: src-swap 360ms var(--src-ease);
}
.src-body[data-open] .src-reason { padding-bottom: 14px; }
.src-reason strong { font-weight: 500; color: var(--src-ink); }

/* The last row: the signal on the left, the actions on the right */
.src-foot {
  display: flex;
  align-items: center;
  /* Narrow cards: the actions move below the signal instead of running out of the card */
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 10px;
  min-height: 48px;
  padding: 10px 10px 10px 16px;
  border-top: 0.5px solid var(--src-line);
}
.src-signal {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  line-height: 16px;
  white-space: nowrap;
  color: var(--src-text);
}
.src-bars, .src-mini { display: inline-flex; align-items: flex-end; gap: 2px; }
.src-bars span, .src-mini span {
  width: 3px;
  border-radius: 1px;
  background: var(--src-bar);
  transition: background-color 260ms ease;
}
.src-bars span:nth-child(1), .src-mini span:nth-child(1) { height: 5px; }
.src-bars span:nth-child(2), .src-mini span:nth-child(2) { height: 8px; }
.src-bars span:nth-child(3), .src-mini span:nth-child(3) { height: 11px; }
.src [data-level="1"] > span[data-on] { background: var(--src-warn); }
.src [data-level="2"] > span[data-on] { background: var(--src-accent); }
.src [data-level="3"] > span[data-on] { background: var(--src-ok); }
.src [data-level="0"] > span:first-child { background: var(--src-faint); }

/* Never wider than the row – a long label shortens in its button instead of running out of the card */
.src-actions { display: flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; margin-left: auto; }
.src-alt, .src-btn--icon { flex: none; }

/* Secondary: white with the card's hairline shadow */
.src-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: calc(7px - 1px);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  min-width: 0;
  max-width: 100%;
  white-space: nowrap;
  transition: background-color 140ms ease, box-shadow 140ms ease, transform 160ms var(--src-ease);
}
.src-btn-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
:where(.src) .src-btn { background: var(--src-card); box-shadow: var(--src-shadow); color: var(--src-strong); }
.src-btn--icon { padding: 0 10px 0 8px; }
.src-btn--icon svg { color: var(--src-icon); }
.src-btn:hover { box-shadow: var(--src-shadow-hover); }
.src-btn[aria-expanded="true"] { background: var(--src-wash); }
.src-btn:active { transform: scale(0.97); }
/* Primary: a dark chip */
:where(.src) .src-btn--primary { background: var(--src-solid); box-shadow: none; color: var(--src-on-solid); }
.src-btn--primary:hover { background: var(--src-solid-hover); box-shadow: none; }

/* Accepted: a minimal green fill in the place of the button */
.src-done {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 28px;
  padding: 0 10px 0 8px;
  border-radius: calc(7px - 1px);
  background: var(--src-ok-bg);
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  color: var(--src-ok);
  animation: src-swap 300ms var(--src-ease);
}
.src-done-text { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

/* Alternatives: a white popover above the button */
.src-alt { position: relative; }
.src-menu {
  position: absolute;
  bottom: calc(100% + 6px);
  right: 0;
  z-index: 5;
  display: grid;
  gap: 2px;
  /* The column never grows with a long name; a long list scrolls */
  grid-template-columns: minmax(0, 1fr);
  width: 248px;
  max-height: min(320px, 60vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 4px;
  border-radius: 10px;
  background: var(--src-card);
  box-shadow: var(--src-shadow-pop);
  animation: src-drop 180ms var(--src-ease);
}
.src-menu[data-flip] { right: auto; left: 0; }
/* Narrow: the actions sit on their own row – the menu lines up with its right edge so it stays inside */
@container (max-width: 420px) {
  .src-actions { position: relative; }
  .src-alt { position: static; }
  .src-menu { width: min(248px, 100cqw - 20px); }
}
.src-option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  height: 32px;
  padding: 0 10px 0 8px;
  border-radius: calc(5px + 1px);
  font-size: 13px;
  line-height: 20px;
  text-align: left;
  color: var(--src-ink);
  transition: background-color 90ms ease-out;
}
.src-option:hover { background: var(--src-wash); }
/* The chosen one: a light blue fill with a hairline */
.src-option[aria-checked="true"] { background: var(--src-accent-bg); box-shadow: inset 0 0 0 0.5px var(--src-accent-line); }
.src button.src-option:focus-visible { outline-offset: -2px; }
.src-option-label { display: inline-flex; flex: 0 1 auto; align-items: center; gap: 6px; min-width: 0; }
.src-mini { flex: none; }
.src-option-name { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.src-tag {
  flex: none;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--src-tag);
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  color: var(--src-accent);
}

@keyframes src-swap { from { opacity: 0; transform: translateY(2px); } }
@keyframes src-drop { from { opacity: 0; transform: translateY(4px) scale(0.98); } }

/* Narrow cards (phones) */
@container (max-width: 340px) {
  .src-head { padding: 0 10px 0 14px; }
  .src-reason { padding: 0 14px; }
  .src-foot { padding: 10px 10px 10px 14px; }
}
/* Touch screens: bigger tap targets */
@media (pointer: coarse) {
  .src-head { height: 48px; }
  .src-btn, .src-done { height: 36px; }
  .src-btn { padding: 0 14px; }
  .src-btn--icon, .src-done { padding: 0 14px 0 12px; }
  .src-option { height: 40px; }
}

@media (prefers-reduced-motion: reduce) {
  .src-reason, .src-done, .src-menu, .src-pill { animation: none; }
  .src-body, .src-chevron { transition: none; }
}

/* Dark mode: follows a .dark class on any ancestor */
:where(.dark) .src {
  --src-card: #1c1c1e;
  --src-strong: #ffffff;
  --src-ink: rgba(255, 255, 255, 0.9);
  --src-text: rgba(255, 255, 255, 0.62);
  --src-muted: rgba(255, 255, 255, 0.46);
  --src-faint: rgba(255, 255, 255, 0.3);
  --src-icon: rgba(255, 255, 255, 0.46);
  --src-line: rgba(255, 255, 255, 0.08);
  --src-wash: rgba(255, 255, 255, 0.04);
  --src-fill: rgba(255, 255, 255, 0.08);
  --src-bar: rgba(255, 255, 255, 0.14);
  --src-accent: #4fb0fe;
  --src-accent-bg: rgba(77, 141, 255, 0.14);
  --src-accent-line: rgba(77, 141, 255, 0.4);
  --src-tag: rgba(77, 141, 255, 0.16);
  --src-alt: #b98af0;
  --src-alt-bg: color-mix(in srgb, #b98af0 22%, transparent);
  --src-ok: #5fc88a;
  --src-ok-bg: color-mix(in srgb, #7dcf9f 14%, transparent);
  --src-warn: #e6c24d;
  /* The primary inverts: a light chip with dark text */
  --src-solid: rgba(255, 255, 255, 0.9);
  --src-solid-hover: rgba(255, 255, 255, 0.82);
  --src-on-solid: #161618;
  --src-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --src-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --src-shadow-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 12px 28px -10px rgba(0, 0, 0, 0.6), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --src-focus: rgba(77, 141, 255, 0.8);
}
:where(.dark) .src-menu { background: #232326; }
</style>
