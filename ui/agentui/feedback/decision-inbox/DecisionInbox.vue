<script lang="ts">
export interface Decision {
  id: string
  title: string
  /** Short context under the title */
  detail?: string
  /** Main answer, shown as the dark button */
  primary: string
  /** Other answer, shown as the light button */
  secondary: string
  /** Starts folded to one muted line – click to open */
  collapsed?: boolean
}

export type DecisionAnswer = 'primary' | 'secondary'

interface RowState { open: boolean, answered?: string, gone?: boolean }

/** How long the confirmation shows before the row folds away */
const CONFIRM_MS = 1100
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'

export interface DecisionInboxProps {
  decisions: Decision[]
}

const props = defineProps<DecisionInboxProps>()
const emit = defineEmits<{ decide: [decision: Decision, answer: DecisionAnswer] }>()

const state = ref<Record<string, RowState>>(Object.fromEntries(props.decisions.map(d => [d.id, { open: !d.collapsed }])))
const stateOf = (d: Decision): RowState => state.value[d.id] ?? { open: !d.collapsed }
function patch(id: string, next: Partial<RowState>) {
  state.value = { ...state.value, [id]: { open: true, ...state.value[id], ...next } }
}

const openCount = computed(() => props.decisions.filter(d => !state.value[d.id]?.answered).length)
const count = computed(() => new Intl.NumberFormat('en').format(openCount.value))

const timers = new Set<number>()
onBeforeUnmount(() => timers.forEach(t => window.clearTimeout(t)))

function decide(d: Decision, answer: DecisionAnswer) {
  patch(d.id, { answered: answer === 'primary' ? d.primary : d.secondary })
  emit('decide', d, answer)
  // Show the confirmation for a moment, then fold the row away and open the next folded one
  const t = window.setTimeout(() => {
    timers.delete(t)
    const next = { ...state.value, [d.id]: { ...stateOf(d), gone: true } }
    const folded = props.decisions.find(x => x.id !== d.id && !next[x.id]?.open && !next[x.id]?.answered)
    if (folded) next[folded.id] = { ...next[folded.id], open: true }
    state.value = next
  }, CONFIRM_MS)
  timers.add(t)
}
</script>

<template>
  <section class="dci" :data-clear="openCount === 0 || undefined">
    <header class="dci-head" aria-live="polite">
      <template v-if="openCount > 0">
        <svg class="dci-glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d="M6.7 2.3a1.5 1.5 0 0 1 2.6 0l5.4 9.4A1.5 1.5 0 0 1 13.4 14H2.6a1.5 1.5 0 0 1-1.3-2.3Z" fill="currentColor" />
          <path class="dci-cut" d="M8 5.8v3.2" stroke-width="1.4" stroke-linecap="round" fill="none" />
          <circle class="dci-cut-dot" cx="8" cy="11.3" r="0.8" />
        </svg>
        <span key="open">{{ count }} {{ openCount === 1 ? 'needs' : 'need' }} your input</span>
      </template>
      <template v-else>
        <svg class="dci-glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <circle cx="8" cy="8" r="6.5" fill="currentColor" />
          <path class="dci-cut" d="m5.3 8.2 1.8 1.8 3.6-3.8" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span key="clear">All caught up</span>
      </template>
    </header>

    <div class="dci-card">
      <div v-for="d in decisions" :key="d.id" class="dci-row" :data-gone="stateOf(d).gone || undefined" :inert="stateOf(d).gone || undefined">
        <div class="dci-row-inner">
          <div class="dci-item" :data-open="stateOf(d).open || undefined" :data-answered="stateOf(d).answered ? true : undefined">
            <p v-if="stateOf(d).open" class="dci-title" dir="auto">
              {{ d.title }}
            </p>
            <button v-else type="button" class="dci-title dci-title-folded" dir="auto" :title="d.title" @click="patch(d.id, { open: true })">
              {{ d.title }}
            </button>
            <div class="dci-body" :data-open="stateOf(d).open || undefined">
              <div class="dci-body-inner">
                <p v-if="d.detail" class="dci-detail" dir="auto">
                  {{ d.detail }}
                </p>
                <div class="dci-actions">
                  <span v-if="stateOf(d).answered" class="dci-done" role="status">
                    <svg class="dci-glyph" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                      <circle cx="8" cy="8" r="6.5" fill="currentColor" />
                      <path class="dci-cut" d="m5.3 8.2 1.8 1.8 3.6-3.8" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                    <span dir="auto">{{ stateOf(d).answered }}</span>
                  </span>
                  <template v-else>
                    <button type="button" class="dci-btn dci-btn-primary" dir="auto" @click="decide(d, 'primary')">
                      {{ d.primary }}
                    </button>
                    <button type="button" class="dci-btn" dir="auto" @click="decide(d, 'secondary')">
                      {{ d.secondary }}
                    </button>
                  </template>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <p class="dci-empty">
        Nothing waiting on you – new decisions show up here.
      </p>
    </div>
  </section>
</template>

<style>
.dci {
  --dci-card: #ffffff;
  --dci-strong: #000000;
  --dci-ink: rgba(0, 0, 0, 0.88);
  --dci-text: rgba(0, 0, 0, 0.61);
  --dci-muted: rgba(0, 0, 0, 0.45);
  --dci-line: rgba(0, 0, 0, 0.06);
  --dci-wash: rgba(0, 0, 0, 0.03);
  --dci-alert: #e8b000;
  --dci-ok: #1e8a4f;
  --dci-ok-bg: color-mix(in srgb, #5fc88a 8%, transparent);
  --dci-solid: rgba(0, 0, 0, 0.88);
  --dci-solid-hover: rgba(0, 0, 0, 0.8);
  --dci-on-solid: #fcfcfc;
  --dci-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --dci-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 1px 1px -1px rgba(0, 0, 0, 0.12), 0 1px 3px 0 rgba(0, 0, 0, 0.07);
  --dci-focus: rgba(0, 96, 226, 0.7);
  --dci-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
  container-type: inline-size;
  width: 100%;
  max-width: 440px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--dci-card);
  box-shadow: var(--dci-shadow);
  font-size: 13px;
  font-weight: 400;
  line-height: 20px;
  color: var(--dci-ink);
  text-align: left;
  -webkit-font-smoothing: antialiased;
}
.dark .dci {
  --dci-card: #1c1c1e;
  --dci-strong: #ffffff;
  --dci-ink: rgba(255, 255, 255, 0.9);
  --dci-text: rgba(255, 255, 255, 0.62);
  --dci-muted: rgba(255, 255, 255, 0.46);
  --dci-line: rgba(255, 255, 255, 0.08);
  --dci-wash: rgba(255, 255, 255, 0.04);
  --dci-alert: #e6c24d;
  --dci-ok: #5fc88a;
  --dci-ok-bg: color-mix(in srgb, #7dcf9f 14%, transparent);
  --dci-solid: rgba(255, 255, 255, 0.9);
  --dci-solid-hover: rgba(255, 255, 255, 0.82);
  --dci-on-solid: #161618;
  --dci-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --dci-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --dci-focus: rgba(77, 141, 255, 0.8);
}
.dci *, .dci *::before, .dci *::after { box-sizing: border-box; }
:where(.dci) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; }
:where(.dci) svg { display: block; flex: none; }
.dci button:focus-visible { outline: 2px solid var(--dci-focus); outline-offset: 2px; }

.dci-glyph { width: 16px; height: 16px; }
.dci-cut { stroke: var(--dci-card); }
.dci-cut-dot { fill: var(--dci-card); }

/* An amber mark while something waits, a green one when all is done */
.dci-head {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 16px;
  border-bottom: 0.5px solid var(--dci-line);
  font-weight: 500;
  color: var(--dci-ink);
}
.dci-head .dci-glyph { color: var(--dci-alert); animation: dci-pop 360ms var(--dci-ease) backwards; }
.dci[data-clear] .dci-head .dci-glyph { color: var(--dci-ok); }
.dci-head span { animation: dci-in 320ms var(--dci-ease) backwards; }

/* Rows fold away with a height transition once answered */
.dci-row { display: grid; grid-template-rows: 1fr; transition: grid-template-rows 460ms var(--dci-ease), opacity 300ms ease; }
.dci-row[data-gone] { grid-template-rows: 0fr; opacity: 0; }
.dci-row-inner { min-height: 0; overflow: hidden; }
.dci-row + .dci-row .dci-item { border-top: 0.5px solid var(--dci-line); }
.dci-row[data-gone] + .dci-row .dci-item { border-top-color: transparent; }

.dci-item { padding: 14px 16px 16px; }
.dci-item:not([data-open]) { padding: 0; }
.dci-title {
  display: block;
  width: 100%;
  margin: 0;
  font-size: 13px;
  font-weight: 500;
  line-height: 20px;
  text-align: start;
  color: var(--dci-strong);
  overflow-wrap: anywhere;
}
/* A folded decision: one muted line that opens on click */
:where(.dci) .dci-title-folded {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  padding: 14px 16px;
  font-weight: 400;
  color: var(--dci-muted);
  transition: color 140ms ease, background-color 140ms ease;
}
.dci-title-folded:hover { background: var(--dci-wash); color: var(--dci-ink); }
.dci button.dci-title-folded:focus-visible { outline-offset: -2px; }

.dci-body { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 420ms var(--dci-ease); }
.dci-body[data-open] { grid-template-rows: 1fr; }
/* Room around the buttons so the clipping for the fold never cuts their focus ring and shadow */
.dci-body-inner { min-height: 0; overflow: hidden; margin: 0 -4px -4px; padding: 0 4px 4px; }
.dci-detail { margin: 2px 0 0; color: var(--dci-text); white-space: pre-line; overflow-wrap: anywhere; }
.dci-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 28px; margin-top: 12px; }

.dci-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  max-width: 100%;
  min-height: 28px;
  border-radius: 6px;
  text-align: center;
  overflow-wrap: anywhere;
  font-weight: 500;
  transition: background-color 140ms ease, box-shadow 140ms ease, transform 160ms var(--dci-ease);
}
:where(.dci) .dci-btn { padding: 4px 10px; background: var(--dci-card); box-shadow: var(--dci-shadow); color: var(--dci-strong); }
.dci-btn:hover { box-shadow: var(--dci-shadow-hover); }
.dci-btn:active { transform: scale(0.97); }
:where(.dci) .dci-btn-primary { background: var(--dci-solid); box-shadow: none; color: var(--dci-on-solid); }
.dci-btn-primary:hover { background: var(--dci-solid-hover); box-shadow: none; }

/* The answer: a minimal green fill in the place of the buttons */
.dci-done {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
  min-height: 28px;
  padding: 4px 10px 4px 8px;
  border-radius: 6px;
  background: var(--dci-ok-bg);
  font-weight: 500;
  color: var(--dci-ok);
  overflow-wrap: anywhere;
  animation: dci-in 360ms var(--dci-ease);
}
.dci-done > span { min-width: 0; }

.dci-empty { display: none; margin: 0; padding: 14px 16px; color: var(--dci-muted); }
.dci[data-clear] .dci-empty { display: block; animation: dci-in 420ms var(--dci-ease) 300ms backwards; }

@keyframes dci-in { from { opacity: 0; transform: translateY(3px); } }
@keyframes dci-pop { from { opacity: 0; transform: scale(0.6); } }

@container (max-width: 340px) {
  .dci-head { padding: 0 14px; }
  .dci-item { padding: 12px 14px 14px; }
  :where(.dci) .dci-title-folded { padding: 14px; }
  .dci-empty { padding: 14px; }
}
@media (pointer: coarse) {
  :where(.dci) .dci-btn, .dci-done { min-height: 36px; padding: 8px 14px; }
  .dci-done { padding: 8px 14px 8px 12px; }
  .dci-actions { min-height: 36px; }
}
@media (prefers-reduced-motion: reduce) {
  .dci-row, .dci-body { transition: none; }
  .dci-done, .dci-empty, .dci-head .dci-glyph, .dci-head span { animation: none !important; }
}
</style>
