<script lang="ts">
export interface FilterOption {
  id: string
  label: string
  /** A colour dot in front of the label – a calendar's or a tag's colour */
  color?: string
}

export interface FilterGroup {
  id: string
  label: string
  options: FilterOption[]
  /** Put in front of the option on its chip, e.g. "Score: " → "Score: 80–90" */
  chipPrefix?: string
}

/** Picked option ids per group id */
export type FilterValue = Record<string, string[]>

type Row
  = | { kind: 'group', group: FilterGroup, gi: number }
    | { kind: 'option', group: FilterGroup, option: FilterOption, gi: number, oi: number }

/** Gap between chips, in px – matches the CSS */
const CHIP_GAP = 4

const keyOf = (r: Row) => (r.kind === 'group' ? `g:${r.gi}` : `o:${r.gi}:${r.oi}`)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'

export interface FilterMenuProps {
  groups: FilterGroup[]
  /** Controlled value, for v-model */
  modelValue?: FilterValue
  /** Starting value when uncontrolled */
  defaultValue?: FilterValue
  /** Groups that start open – by default the first one */
  defaultOpen?: string[]
  title?: string
  /** Show the keyboard hints as the last row of the card */
  hints?: boolean
}

const props = withDefaults(defineProps<FilterMenuProps>(), {
  modelValue: undefined,
  defaultValue: () => ({}),
  defaultOpen: undefined,
  title: 'Filters',
  hints: true,
})
const emit = defineEmits<{ 'update:modelValue': [value: FilterValue] }>()

// Gaps, groups without an options list and options without a label are skipped; ids stay as given
const groups = computed<FilterGroup[]>(() =>
  (Array.isArray(props.groups) ? props.groups : [])
    .filter((g): g is FilterGroup => !!g && typeof g === 'object')
    .map(g => ({
      ...g,
      label: String(g.label ?? ''),
      options: (Array.isArray(g.options) ? g.options : [])
        .filter((o): o is FilterOption => !!o && typeof o === 'object')
        .map(o => ({ ...o, label: String(o.label ?? '') })),
    })),
)

const uid = useId()
const inner = ref<FilterValue>(props.defaultValue)
const picked = computed(() => props.modelValue ?? inner.value)
const open = ref(new Set(props.defaultOpen ?? groups.value.slice(0, 1).map(g => g.id)))
const focus = ref<string | null>(null)
const listRef = shallowRef<HTMLElement>()
const chipsOuter = shallowRef<HTMLElement>()
const chipsInner = shallowRef<HTMLElement>()
const measure = shallowRef<HTMLElement>()
const fit = ref(Infinity)

function commit(next: FilterValue) {
  if (props.modelValue === undefined) inner.value = next
  emit('update:modelValue', next)
}
// Only lists count – a string or a stray value picks nothing
const pickedIn = (g: string) => (Array.isArray(picked.value[g]) ? picked.value[g] : [])
const isOn = (g: string, o: string) => pickedIn(g).includes(o)
function toggle(g: string, o: string) {
  const cur = pickedIn(g)
  commit({ ...picked.value, [g]: cur.includes(o) ? cur.filter(x => x !== o) : [...cur, o] })
}
function toggleGroup(g: string) {
  const next = new Set(open.value)
  if (next.has(g)) next.delete(g)
  else next.add(g)
  open.value = next
}

// Chips in the order of the groups and their options – one per picked id, even if an id repeats
const chips = computed(() => {
  const seen = new Set<string>()
  return groups.value.flatMap(g =>
    g.options
      .filter((o) => {
        const k = `${g.id}\u0000${o.id}`
        if (!isOn(g.id, o.id) || seen.has(k)) return false
        seen.add(k)
        return true
      })
      .map(o => ({ group: g, option: o, label: `${g.chipPrefix ?? ''}${o.label}` })),
  )
})
const chipKey = computed(() => chips.value.map(c => `${c.group.id}:${c.option.id}:${c.label}`).join('|'))
const shown = computed(() => chips.value.slice(0, fit.value))
const hidden = computed(() => chips.value.slice(fit.value))
const hiddenLabels = computed(() => hidden.value.map(c => c.label).join(', '))

// One line only: as many chips as fit, the rest hide behind "+N" – a hidden copy (plus a "+99" sample) is measured first
function place() {
  const row = chipsInner.value
  const list = measure.value
  if (!row || !list) return
  const widths = [...list.children].map(el => (el as HTMLElement).offsetWidth + CHIP_GAP)
  const more = widths.pop() ?? 0
  const style = getComputedStyle(row)
  const room = row.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight) + CHIP_GAP
  let used = 0
  let n = 0
  for (; n < widths.length; n++) {
    const rest = n + 1 < widths.length ? more : 0
    if (used + widths[n]! + rest > room) break
    used += widths[n]!
  }
  fit.value = n
}

let ro: ResizeObserver | undefined
let frame = 0
onMounted(() => {
  // The chips' box follows the line's height, with a transition after the first frame
  const sync = () => {
    if (chipsOuter.value && chipsInner.value) chipsOuter.value.style.height = `${chipsInner.value.offsetHeight}px`
  }
  sync()
  place()
  ro = new ResizeObserver(() => {
    sync()
    place()
  })
  if (chipsInner.value) ro.observe(chipsInner.value)
  frame = requestAnimationFrame(() => chipsOuter.value?.setAttribute('data-smooth', ''))
})
onBeforeUnmount(() => {
  ro?.disconnect()
  cancelAnimationFrame(frame)
})
watch(chipKey, () => nextTick(place))

// Everything the arrow keys can reach, top to bottom – keys come from positions, so shared ids stay reachable
const rows = computed<Row[]>(() =>
  groups.value.flatMap((g, gi) => [
    { kind: 'group', group: g, gi } as Row,
    ...(open.value.has(g.id) ? g.options.map((o, oi) => ({ kind: 'option', group: g, option: o, gi, oi }) as Row) : []),
  ]),
)

function moveTo(key: string) {
  focus.value = key
  listRef.value?.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus()
}

function onKeydown(e: KeyboardEvent) {
  const list = rows.value
  const i = list.findIndex(r => keyOf(r) === focus.value)
  const row = list[i]
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const next = list[Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))] ?? list[0]
    if (next) moveTo(keyOf(next))
  }
  else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault()
    const next = list[e.key === 'Home' ? 0 : list.length - 1]
    if (next) moveTo(keyOf(next))
  }
  else if (row && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
    e.preventDefault()
    const g = row.group.id
    if (e.key === 'ArrowRight' && !open.value.has(g)) toggleGroup(g)
    if (e.key === 'ArrowLeft') {
      if (open.value.has(g)) toggleGroup(g)
      moveTo(`g:${row.gi}`)
    }
  }
  else if (row && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault()
    if (row.kind === 'group') toggleGroup(row.group.id)
    else toggle(row.group.id, row.option.id)
  }
}

const countIn = (g: FilterGroup) => new Set(pickedIn(g.id).filter(id => g.options.some(o => o.id === id))).size
</script>

<template>
  <div class="fmc">
    <div class="fmc__head">
      <span class="fmc__title" dir="auto" :title="title">{{ title }}</span>
      <button type="button" class="fmc__clear" :disabled="chips.length === 0" @click="commit({})">
        Clear all
      </button>
    </div>

    <!-- Active filters on one line – the box glides to its new height as the line appears or goes -->
    <div ref="chipsOuter" class="fmc__chips-outer">
      <div ref="chipsInner" class="fmc__chips" :data-empty="chips.length === 0 || undefined" aria-live="polite">
        <div ref="measure" class="fmc__measure" aria-hidden="true">
          <span v-for="(c, i) in chips" :key="i" class="fmc__chip">
            <span class="fmc__chip-label">{{ c.label }}</span>
            <span class="fmc__chip-x" />
          </span>
          <span class="fmc__chip fmc__more">+99</span>
        </div>
        <span v-for="(c, i) in shown" :key="i" class="fmc__chip">
          <span class="fmc__chip-label" dir="auto" :title="c.label">{{ c.label }}</span>
          <button type="button" class="fmc__chip-x" :aria-label="`Remove ${c.label}`" @click="toggle(c.group.id, c.option.id)">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7" /></svg>
          </button>
        </span>
        <span
          v-if="hidden.length > 0"
          class="fmc__chip fmc__more"
          :title="hiddenLabels"
          :aria-label="`${hidden.length} more: ${hiddenLabels}`"
        >
          <span :key="hidden.length" class="fmc__roll">+{{ hidden.length }}</span>
        </span>
      </div>
    </div>

    <div ref="listRef" class="fmc__groups" @keydown="onKeydown">
      <section
        v-for="(g, gi) in groups"
        :key="`${g.id}#${gi}`"
        class="fmc__group"
        :data-open="open.has(g.id) ? '' : undefined"
      >
        <button
          type="button"
          class="fmc__group-head"
          :data-key="`g:${gi}`"
          :tabindex="focus === `g:${gi}` || (focus === null && gi === 0) ? 0 : -1"
          :aria-expanded="open.has(g.id)"
          :aria-controls="`${uid}-${gi}`"
          @focus="focus = `g:${gi}`"
          @click="toggleGroup(g.id)"
        >
          <svg class="fmc__chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 6.25 8 9.75l3.5-3.5" /></svg>
          <span class="fmc__group-label" dir="auto" :title="g.label">{{ g.label }}</span>
          <span class="fmc__group-count">{{ g.options.length.toLocaleString('en-US') }}</span>
          <span class="fmc__group-picked" aria-live="polite">
            <span v-if="countIn(g) > 0" :key="countIn(g)" class="fmc__roll">
              {{ `${countIn(g)} filter${countIn(g) === 1 ? '' : 's'}` }}
            </span>
          </span>
        </button>
        <!-- Opens and closes by animating its grid row from 0 to the content height -->
        <div :id="`${uid}-${gi}`" class="fmc__panel" role="group" :aria-label="g.label">
          <div class="fmc__panel-inner">
            <button
              v-for="(o, oi) in g.options"
              :key="`${o.id}#${oi}`"
              type="button"
              role="checkbox"
              :aria-checked="isOn(g.id, o.id)"
              class="fmc__option"
              :data-key="`o:${gi}:${oi}`"
              :tabindex="open.has(g.id) && focus === `o:${gi}:${oi}` ? 0 : -1"
              @focus="focus = `o:${gi}:${oi}`"
              @click="toggle(g.id, o.id)"
            >
              <span class="fmc__box" aria-hidden="true">
                <svg viewBox="0 0 16 16"><path d="m4.25 8.25 2.5 2.5 5-5.5" /></svg>
              </span>
              <i v-if="o.color" class="fmc__option-dot" :style="{ background: o.color }" aria-hidden="true" />
              <span class="fmc__option-label" dir="auto" :title="o.label">{{ o.label }}</span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <div v-if="hints" class="fmc__hints" aria-hidden="true">
      <span class="fmc__hint"><kbd>↑</kbd><kbd>↓</kbd><span>to navigate</span></span>
      <span class="fmc__hint"><kbd>↵</kbd><span>to select</span></span>
    </div>
  </div>
</template>

<style>
/* Colors and motion as variables – override them on .fmc */
.fmc {
  --fmc-card: #ffffff;
  --fmc-ink: rgba(0, 0, 0, 0.88);
  --fmc-strong: #000000;
  --fmc-text: rgba(0, 0, 0, 0.61);
  --fmc-muted: rgba(0, 0, 0, 0.45);
  --fmc-faint: rgba(0, 0, 0, 0.27);
  --fmc-icon: rgba(0, 0, 0, 0.447);
  --fmc-line: rgba(0, 0, 0, 0.06);
  --fmc-fill: rgba(0, 0, 0, 0.06);
  --fmc-wash: rgba(0, 0, 0, 0.03);
  --fmc-box-ring: rgba(0, 0, 0, 0.22);
  --fmc-accent: rgba(0, 96, 226, 0.765);
  --fmc-check: #ffffff;
  --fmc-focus: rgba(0, 96, 226, 0.7);
  /* Strokes are shadows: a 0.5px hairline plus a soft lift */
  --fmc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --fmc-ease: cubic-bezier(0.22, 1, 0.36, 1);

  box-sizing: border-box;
  width: 100%;
  max-width: 400px;
  container-type: inline-size;
  /* Containment zeroes the content width; in a shrink-wrapped popover this is the width */
  contain-intrinsic-inline-size: 300px;
  overflow: hidden;
  border-radius: 10px;
  background: var(--fmc-card);
  box-shadow: var(--fmc-shadow);
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--fmc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .fmc {
  --fmc-card: #1c1c1e;
  --fmc-ink: rgba(255, 255, 255, 0.9);
  --fmc-strong: #ffffff;
  --fmc-text: rgba(255, 255, 255, 0.62);
  --fmc-muted: rgba(255, 255, 255, 0.46);
  --fmc-faint: rgba(255, 255, 255, 0.3);
  --fmc-icon: rgba(255, 255, 255, 0.5);
  --fmc-line: rgba(255, 255, 255, 0.08);
  --fmc-fill: rgba(255, 255, 255, 0.08);
  --fmc-wash: rgba(255, 255, 255, 0.04);
  --fmc-box-ring: rgba(255, 255, 255, 0.28);
  --fmc-accent: #4fb0fe;
  --fmc-check: #ffffff;
  --fmc-focus: rgba(77, 141, 255, 0.8);
  --fmc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.fmc *, .fmc *::before, .fmc *::after { box-sizing: border-box; }
:where(.fmc) button { margin: 0; padding: 0; border: 0; background: none; font: inherit; color: inherit; text-align: left; cursor: pointer; -webkit-tap-highlight-color: transparent; }
:where(.fmc) svg { display: block; flex: none; }
.fmc button:focus-visible { outline: 2px solid var(--fmc-focus); outline-offset: 2px; }

.fmc__head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 10px 8px 16px; }
.fmc__title { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; text-align: start; font-size: 15px; line-height: 24px; font-weight: 500; color: var(--fmc-strong); }
.fmc__clear { flex: none; height: 28px; padding: 0 8px !important; border-radius: 6px; font-size: 13px; font-weight: 500; color: var(--fmc-text); transition: color 160ms ease, background-color 160ms ease; }
.fmc__clear:hover:not(:disabled) { background: var(--fmc-wash); color: var(--fmc-ink); }
.fmc__clear:disabled { color: var(--fmc-faint); cursor: default; }

.fmc__chips-outer { overflow: hidden; }
.fmc__chips-outer[data-smooth] { transition: height 320ms var(--fmc-ease); }
.fmc__chips { position: relative; display: flex; flex-wrap: nowrap; gap: 4px; padding: 0 16px 12px; overflow: hidden; }
.fmc__chips[data-empty] { padding-bottom: 0; }
.fmc__measure { position: absolute; top: 0; left: 0; display: flex; gap: 4px; width: max-content; visibility: hidden; pointer-events: none; }
.fmc__chip {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 2px;
  height: 24px;
  padding: 0 3px 0 8px;
  border-radius: 6px;
  background: var(--fmc-fill);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--fmc-ink);
  white-space: nowrap;
  animation: fmc-chip-in 260ms var(--fmc-ease) backwards;
}
.fmc__chip-label { min-width: 0; max-width: 180px; overflow: hidden; text-overflow: ellipsis; }
.fmc__chip-x { display: grid; place-items: center; flex: none; width: 18px; height: 18px; border-radius: 4px; color: var(--fmc-icon); transition: background-color 140ms ease, color 140ms ease; }
.fmc__chip-x:hover { background: var(--fmc-fill); color: var(--fmc-ink); }
.fmc__chip-x svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.4; stroke-linecap: round; }
.fmc__more { padding: 0 8px; color: var(--fmc-text); font-variant-numeric: tabular-nums; cursor: default; }
.fmc__roll { display: inline-block; animation: fmc-roll 300ms var(--fmc-ease) backwards; }

.fmc__groups { display: grid; grid-template-columns: minmax(0, 1fr); padding: 4px; border-top: 0.5px solid var(--fmc-line); }
.fmc__group-head { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 8px !important; border-radius: 6px; transition: background-color 140ms ease; }
/* Hover comes in crisp and fades out when the pointer moves on */
.fmc__group-head:hover { background: var(--fmc-wash); transition-duration: 90ms; }
.fmc__group-head:focus-visible, .fmc__option:focus-visible { outline-offset: -2px; }
.fmc__chevron { width: 16px; height: 16px; fill: none; stroke: var(--fmc-icon); stroke-width: 1.1; stroke-linecap: round; stroke-linejoin: round; transform: rotate(-90deg); transition: transform 260ms var(--fmc-ease); }
.fmc__group[data-open] .fmc__chevron { transform: none; }
.fmc__group-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; text-align: start; font-weight: 500; color: var(--fmc-ink); white-space: nowrap; }
.fmc__group-count { flex: none; font-size: 12px; line-height: 16px; color: var(--fmc-faint); font-variant-numeric: tabular-nums; }
.fmc__group-picked { display: inline-flex; flex: none; margin-left: auto; overflow: hidden; font-size: 12px; line-height: 16px; color: var(--fmc-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }

.fmc__panel { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 320ms var(--fmc-ease); }
.fmc__group[data-open] .fmc__panel { grid-template-rows: 1fr; }
.fmc__panel-inner { display: grid; grid-template-columns: minmax(0, 1fr); min-height: 0; overflow: hidden; padding: 0; opacity: 0; transition: opacity 220ms ease, padding 320ms var(--fmc-ease); }
/* A long list scrolls inside the open group, so the card keeps a sane height */
.fmc__group[data-open] .fmc__panel-inner { opacity: 1; padding: 0 0 4px; max-height: 320px; overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; }

.fmc__option { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 8px 0 32px !important; border-radius: 6px; color: var(--fmc-ink); transition: background-color 140ms ease; }
.fmc__option:hover { background: var(--fmc-wash); transition-duration: 90ms; }
.fmc__option-label { min-width: 0; text-align: start; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.fmc__option-dot { flex: none; width: 8px; height: 8px; border-radius: 3px; }
/* Checkbox: 14px with a hairline, blue when picked; the check draws itself in */
.fmc__box { display: grid; place-items: center; flex: none; width: 14px; height: 14px; border-radius: 4px; background: var(--fmc-card); box-shadow: inset 0 0 0 0.5px var(--fmc-box-ring), 0 1px 1px 0 rgba(0, 0, 0, 0.04); transition: background-color 160ms ease, box-shadow 160ms ease; }
.fmc__box svg { width: 12px; height: 12px; fill: none; stroke: var(--fmc-check); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 12; stroke-dashoffset: 12; transition: stroke-dashoffset 240ms var(--fmc-ease); }
.fmc__option[aria-checked="true"] .fmc__box { background: var(--fmc-accent); box-shadow: none; }
.fmc__option[aria-checked="true"] .fmc__box svg { stroke-dashoffset: 0; transition-delay: 40ms; }

.fmc__hints { display: flex; align-items: center; justify-content: space-between; gap: 12px; height: 32px; padding: 0 12px; border-top: 0.5px solid var(--fmc-line); font-size: 12px; line-height: 16px; color: var(--fmc-muted); }
.fmc__hint { display: inline-flex; align-items: center; gap: 2px; white-space: nowrap; }
.fmc__hint > span { margin-left: 4px; }
.fmc kbd { display: inline-grid; place-items: center; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 4px; background: var(--fmc-card); box-shadow: var(--fmc-shadow); font-family: inherit; font-size: 10px; line-height: 16px; font-weight: 500; color: var(--fmc-text); }

@keyframes fmc-chip-in { from { opacity: 0; transform: scale(0.9); } }
@keyframes fmc-roll { from { opacity: 0; transform: translateY(60%); } to { opacity: 1; transform: none; } }

@container (max-width: 320px) {
  .fmc__head { padding-left: 14px; }
  .fmc__chips { padding-left: 14px; padding-right: 14px; }
  .fmc__chip-label { max-width: 132px; }
}
@media (hover: none) and (pointer: coarse) {
  .fmc__clear { height: 36px; }
  .fmc__chip { height: 32px; }
  .fmc__chip-x { width: 26px; height: 26px; }
  .fmc__group-head, .fmc__option { height: 44px; }
  .fmc__box { width: 18px; height: 18px; border-radius: 5px; }
  .fmc__box svg { width: 14px; height: 14px; }
  .fmc__hints { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .fmc *, .fmc *::before, .fmc *::after { animation: none !important; transition: none !important; }
}
</style>
