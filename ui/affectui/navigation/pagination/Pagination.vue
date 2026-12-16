<script lang="ts">
export interface PaginationProps {
  /** The page shown, from 1 – for v-model:page */
  page?: number
  defaultPage?: number
  /** All rows – shows the range ("1–20 of 1,284") and works out the pages */
  total?: number
  /** Rows on a page – for v-model:page-size */
  pageSize?: number
  defaultPageSize?: number
  /** The number of pages, when you don't know the total rows */
  pageCount?: number
  /** Shows a rows-per-page choice with these sizes, e.g. [10, 20, 50] */
  pageSizes?: number[]
  /** Page numbers on each side of the current one */
  siblings?: number
  /** Only the range and the arrows – no page numbers, e.g. under a small table */
  compact?: boolean
  /** While rows load: shown, but nothing can be pressed */
  disabled?: boolean
  ariaLabel?: string
}

const fmt = new Intl.NumberFormat('en-US')

/**
 * The page numbers – always the same number of slots once there are more pages than fit (first, last, the current
 * with its siblings and a … on either side), so the row never changes width. 0 stands for …
 */
function slots(page: number, count: number, sib: number): number[] {
  const n = 2 * sib + 5
  const run = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
  if (count <= n) return run(1, count)
  if (page - sib <= 3) return [...run(1, n - 2), 0, count]
  if (page + sib >= count - 2) return [1, 0, ...run(count - (n - 3), count)]
  return [1, 0, ...run(page - sib, page + sib), 0, count]
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<PaginationProps>(), {
  page: undefined,
  defaultPage: 1,
  pageSize: undefined,
  defaultPageSize: 20,
  siblings: 1,
  compact: false,
  disabled: false,
  ariaLabel: 'Pagination',
})
const emit = defineEmits<{ 'update:page': [page: number], 'update:pageSize': [pageSize: number] }>()

const uid = useId()
const ownPage = ref(props.defaultPage)
const ownSize = ref(props.defaultPageSize)
const size = computed(() => Math.max(1, Math.floor(props.pageSize ?? ownSize.value) || 1))
const rows = computed(() => (props.total != null && Number.isFinite(props.total) ? Math.max(0, Math.floor(props.total)) : null))
const count = computed(() => Math.max(1, rows.value != null ? Math.ceil(rows.value / size.value) : Math.floor(props.pageCount ?? 1) || 1))
const page = computed(() => Math.min(count.value, Math.max(1, Math.floor(props.page ?? ownPage.value) || 1)))
const sib = computed(() => Math.max(0, Math.floor(props.siblings) || 0))

function setPage(p: number) {
  if (props.page === undefined) ownPage.value = p
  emit('update:page', p)
}

// Too narrow for the numbers: only the range and the arrows (checked after each render, again when it gets wider)
const nav = ref<HTMLElement>()
const tight = ref(false)
let tightAt = 0
watch(() => [count.value, sib.value, props.compact], () => (tight.value = false))
function measure() {
  const el = nav.value
  if (!el || tight.value || props.compact) return
  if (el.scrollWidth > el.clientWidth + 1) {
    tightAt = el.clientWidth
    tight.value = true
  }
}
let ro: ResizeObserver | undefined
onMounted(() => {
  measure()
  const el = nav.value
  if (!el || typeof ResizeObserver === 'undefined') return
  ro = new ResizeObserver(() => {
    if (el.clientWidth > tightAt + 1) tight.value = false
  })
  ro.observe(el)
})
onUpdated(measure)
onBeforeUnmount(() => ro?.disconnect())

// After a number is pressed, the focus follows the page to its new slot
let follow = false
watch(page, async (p) => {
  if (!follow) return
  follow = false
  await nextTick()
  nav.value?.querySelector<HTMLElement>(`[data-page="${p}"]`)?.focus({ preventScroll: true })
})

function go(to: number, fromNumber = false) {
  if (props.disabled) return
  const next = Math.min(count.value, Math.max(1, to))
  if (next === page.value) return
  follow = fromNumber && !!nav.value?.contains(document.activeElement)
  setPage(next)
}

function onSize(e: Event) {
  const next = Number((e.target as HTMLSelectElement).value)
  // Keep the first row you saw on screen
  const keep = Math.floor(((page.value - 1) * size.value) / next) + 1
  if (props.pageSize === undefined) ownSize.value = next
  emit('update:pageSize', next)
  if (keep !== page.value) setPage(keep)
}

const first = computed(() => (rows.value === 0 ? 0 : (page.value - 1) * size.value + 1))
const last = computed(() => (rows.value == null ? 0 : Math.min(page.value * size.value, rows.value)))
const numbers = computed(() => !props.compact && !tight.value)
const sizes = computed(() => (props.pageSizes?.length ? [...new Set([...props.pageSizes, size.value])].filter(s => s > 0).sort((a, b) => a - b) : null))
const list = computed(() => slots(page.value, count.value, sib.value))
</script>

<template>
  <nav
    ref="nav"
    :aria-label="ariaLabel"
    class="pgnc"
    :data-disabled="disabled || undefined"
    :style="{ '--pgnc-digits': fmt.format(count).length }"
  >
    <div class="pgnc__info">
      <label v-if="sizes" class="pgnc__size">
        <span class="pgnc__size-label">Rows per page</span>
        <span class="pgnc__select">
          <select :id="`${uid}-size`" :value="size" :disabled="disabled" @change="onSize">
            <option v-for="s in sizes" :key="s" :value="s">{{ fmt.format(s) }}</option>
          </select>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="M18 9s-4.42 6-6 6-6-6-6-6" /></svg>
        </span>
      </label>
      <span class="pgnc__range" aria-live="polite" aria-atomic="true">
        <template v-if="rows != null">
          <template v-if="rows === 0">0 of 0</template>
          <template v-else>{{ fmt.format(first) }}–{{ fmt.format(last) }} <span class="pgnc__of">of</span> {{ fmt.format(rows) }}</template>
        </template>
        <template v-else>Page {{ fmt.format(page) }} <span class="pgnc__of">of</span> {{ fmt.format(count) }}</template>
      </span>
    </div>

    <ul class="pgnc__pages">
      <li>
        <button type="button" class="pgnc__step" aria-label="Previous page" :aria-disabled="disabled || page <= 1 || undefined" @click="go(page - 1)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="M15 6s-6 4.42-6 6 6 6 6 6" /></svg>
        </button>
      </li>
      <template v-if="numbers">
        <template v-for="(p, i) in list" :key="i">
          <li v-if="p === 0" class="pgnc__gap" aria-hidden="true">
            …
          </li>
          <li v-else>
            <button
              type="button"
              class="pgnc__num"
              :data-page="p"
              :aria-label="`Page ${fmt.format(p)}`"
              :aria-current="p === page ? 'page' : undefined"
              :aria-disabled="disabled || undefined"
              @click="go(p, true)"
            >
              {{ fmt.format(p) }}
            </button>
          </li>
        </template>
      </template>
      <li>
        <button type="button" class="pgnc__step" aria-label="Next page" :aria-disabled="disabled || page >= count || undefined" @click="go(page + 1)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" focusable="false" aria-hidden="true"><path d="M9 6s6 4.42 6 6-6 6-6 6" /></svg>
        </button>
      </li>
    </ul>
  </nav>
</template>

<style>
/* Colors as variables – override them on .pgnc */
.pgnc {
  --pgnc-ink: rgba(0, 0, 0, 0.88);
  --pgnc-text: rgba(0, 0, 0, 0.61);
  --pgnc-muted: rgba(0, 0, 0, 0.45);
  --pgnc-faint: rgba(0, 0, 0, 0.27);
  --pgnc-wash: rgba(0, 0, 0, 0.04);
  --pgnc-active: rgba(0, 0, 0, 0.06);
  --pgnc-surface: #ffffff;
  --pgnc-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --pgnc-shadow-hover: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 2px 6px -1px rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --pgnc-focus: rgba(0, 96, 226, 0.7);
  --pgnc-radius: 6px;
  --pgnc-h: 28px;

  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-width: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
  color: var(--pgnc-muted);
  white-space: nowrap;
  -webkit-font-smoothing: antialiased;
}
.dark .pgnc {
  --pgnc-ink: rgba(255, 255, 255, 0.9);
  --pgnc-text: rgba(255, 255, 255, 0.62);
  --pgnc-muted: rgba(255, 255, 255, 0.45);
  --pgnc-faint: rgba(255, 255, 255, 0.28);
  --pgnc-wash: rgba(255, 255, 255, 0.06);
  --pgnc-active: rgba(255, 255, 255, 0.09);
  --pgnc-surface: #1b1b1e;
  --pgnc-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --pgnc-shadow-hover: 0 0 0 0.5px rgba(255, 255, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.4);
  --pgnc-focus: rgba(77, 141, 255, 0.8);
  color-scheme: dark;
}
.pgnc *, .pgnc *::before, .pgnc *::after { box-sizing: border-box; }
.pgnc svg { display: block; flex: none; }

.pgnc__info { display: flex; align-items: center; gap: 16px; min-width: 0; }
.pgnc__range { color: var(--pgnc-text); }
.pgnc__of { color: var(--pgnc-muted); }

/* Rows per page: a quiet label and a small field – the browser's own list opens from it */
.pgnc__size { display: inline-flex; align-items: center; gap: 8px; cursor: default; }
.pgnc__select { position: relative; display: inline-flex; align-items: center; }
.pgnc__select > select {
  appearance: none;
  height: var(--pgnc-h);
  margin: 0;
  padding: 0 26px 0 10px;
  border: 0;
  border-radius: var(--pgnc-radius);
  background: var(--pgnc-surface);
  box-shadow: var(--pgnc-shadow);
  font: inherit;
  font-weight: 500;
  color: var(--pgnc-ink);
  cursor: pointer;
  transition: box-shadow 140ms ease;
}
.pgnc__select > select:hover:not(:disabled) { box-shadow: var(--pgnc-shadow-hover); }
.pgnc__select > svg { position: absolute; right: 8px; width: 12px; height: 12px; color: var(--pgnc-muted); pointer-events: none; }
.pgnc__select > select:dir(rtl) { padding: 0 10px 0 26px; }
.pgnc__select > select:dir(rtl) + svg { right: auto; left: 8px; }

/* The arrows and the numbers: one row, every number as wide as the longest */
.pgnc__pages { display: flex; align-items: center; gap: 2px; margin: 0 0 0 auto; padding: 0; list-style: none; }
.pgnc__pages > li { display: flex; }
.pgnc__num,
.pgnc__step {
  position: relative;
  display: inline-grid;
  place-items: center;
  height: var(--pgnc-h);
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--pgnc-radius);
  background: none;
  font: inherit;
  color: var(--pgnc-text);
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 120ms ease, color 120ms ease;
}
.pgnc__num { min-width: max(var(--pgnc-h), calc(var(--pgnc-digits, 1) * 1ch + 14px)); padding: 0 7px; }
.pgnc__step { width: var(--pgnc-h); color: var(--pgnc-muted); }
.pgnc__step > svg { width: 14px; height: 14px; }
.pgnc__step > svg:dir(rtl) { transform: scaleX(-1); }
.pgnc__num:hover:not([aria-disabled]),
.pgnc__step:hover:not([aria-disabled]) { background: var(--pgnc-wash); color: var(--pgnc-ink); }
/* The page you're on: a gray fill, like an active tab */
.pgnc__num[aria-current="page"],
.pgnc__num[aria-current="page"]:hover { background: var(--pgnc-active); color: var(--pgnc-ink); font-weight: 500; cursor: default; }
.pgnc__step[aria-disabled] { opacity: 0.4; cursor: default; }
.pgnc__num:focus-visible,
.pgnc__step:focus-visible,
.pgnc__select > select:focus-visible { outline: 2px solid var(--pgnc-focus); outline-offset: 2px; }
.pgnc__select > select:focus:not(:focus-visible) { outline: none; }
.pgnc__gap { display: grid; place-items: center; min-width: 20px; height: var(--pgnc-h); color: var(--pgnc-faint); user-select: none; }

/* While rows load: everything stays, nothing can be pressed */
.pgnc[data-disabled] .pgnc__pages,
.pgnc[data-disabled] .pgnc__size { opacity: 0.5; }
.pgnc[data-disabled] button { cursor: default; }
.pgnc[data-disabled] .pgnc__num[aria-current="page"] { background: var(--pgnc-active); }

@media (pointer: coarse) {
  .pgnc { --pgnc-h: 36px; font-size: 15px; }
}
@media (prefers-reduced-motion: reduce) {
  .pgnc__num, .pgnc__step, .pgnc__select > select { transition-duration: 1ms; }
}
</style>
