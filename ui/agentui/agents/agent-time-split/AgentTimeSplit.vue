<script lang="ts">
export interface TimeSlice {
  id: string
  label: string
  /** Time in ms; broken or negative values count as nothing */
  ms: number
  /** Any CSS color – by default blue, purple, pink, amber, then gray */
  color?: string
}

// 38h 48m below 100 hours, 4d 12h past that
export function formatTimeSplit(ms: number) {
  const m = Math.floor(Math.max(0, ms) / 60_000)
  if (m < 1) return `${Math.floor(Math.max(0, ms) / 1000)}s`
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 100) return `${h}h ${String(m % 60).padStart(2, '0')}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

// Splits total into whole parts by weight, so the parts always add up (largest remainder)
function apportion(weights: number[], total: number) {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum) return weights.map(() => 0)
  const exact = weights.map(w => (w / sum) * total)
  const out = exact.map(x => Math.floor(x))
  let rest = total - out.reduce((a, b) => a + b, 0)
  const order = exact.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0])
  for (let k = 0; rest > 0; k++, rest--) out[order[k % order.length]![1]]! += 1
  return out
}

// Every part with time keeps at least one tick, taken from the largest part
function tickCounts(weights: number[], total: number) {
  const out = apportion(weights, total)
  weights.forEach((w, i) => {
    if (w > 0 && !out[i]) {
      const big = out.indexOf(Math.max(...out))
      out[big]! -= 1
      out[i] = 1
    }
  })
  return out
}
</script>

<script setup lang="ts">
import { computed, ref } from 'vue'

export interface AgentTimeSplitProps {
  slices: TimeSlice[]
  /** The agent works right now – the last tick of the first part shimmers */
  live?: boolean
  /** Ticks in the strip (12–160) */
  ticks?: number
  title?: string
  /** Iconify name of the mark before the title; a stopwatch by default */
  icon?: string
  actionLabel?: string
  formatDuration?: (ms: number) => string
  /** Listening to @action shows the button on the top right */
  onAction?: () => void
}

const props = withDefaults(defineProps<AgentTimeSplitProps>(), {
  live: false,
  ticks: 60,
  title: 'Agent Time Split',
  actionLabel: 'Open',
  formatDuration: formatTimeSplit,
})
defineSlots<{ icon?: () => unknown }>()

type Part = { id: string, label: string, ms: number, color: string, ticks: number, share: string }

const parts = computed<Part[]>(() => {
  let list = (props.slices ?? []).map((s, i) => ({
    ...s,
    ms: Number.isFinite(s.ms) && s.ms > 0 ? s.ms : 0,
    color: s.color ?? `var(--ui-ats-c${Math.min(i, 3)})`,
  }))
  // More than four: the three largest stay in their order, the rest join one gray part
  if (list.length > 4) {
    const keep = new Set([...list].sort((a, b) => b.ms - a.ms).slice(0, 3).map(s => s.id))
    const rest = list.filter(s => !keep.has(s.id))
    list = list.filter(s => keep.has(s.id)).map((s, i) => ({ ...s, color: props.slices.find(x => x.id === s.id)?.color ?? `var(--ui-ats-c${i})` }))
    list.push({ id: '__other', label: `Other (${rest.length})`, ms: rest.reduce((a, s) => a + s.ms, 0), color: 'var(--ui-ats-c4)' })
  }
  const total = list.reduce((a, s) => a + s.ms, 0)
  const n = Math.min(160, Math.max(12, Math.round(props.ticks) || 60))
  const counts = tickCounts(list.map(s => s.ms), n)
  const shares = apportion(list.map(s => s.ms), 100)
  return list.map((s, i) => ({
    id: s.id,
    label: s.label,
    ms: s.ms,
    color: s.color,
    ticks: counts[i]!,
    share: s.ms > 0 && total && (s.ms / total) * 100 < 1 ? '<1%' : `${shares[i]}%`,
  }))
})

const total = computed(() => parts.value.reduce((a, p) => a + p.ms, 0))
const strip = computed(() => {
  const out: { part: number, last: boolean, color: string }[] = []
  parts.value.forEach((p, i) => {
    for (let k = 0; k < p.ticks; k++) out.push({ part: i, last: k === p.ticks - 1, color: p.color })
  })
  return out
})

// Long names: the legend steps aside and every part says its own name
const crowded = computed(() => parts.value.reduce((a, p) => a + p.label.length, 0) > 46)
const focus = ref<number | null>(null)
</script>

<template>
  <section class="ats w-full max-w-125" :data-crowded="crowded || undefined" :aria-label="title">
    <div class="ats-well rounded-xl p-0.5">
      <header class="flex h-12 items-center gap-2.5 pr-2.5 pl-3">
        <span class="ats-raise grid size-7 shrink-0 place-items-center rounded-lg" aria-hidden="true">
          <slot name="icon">
            <UIcon v-if="icon" :name="icon" class="size-4 text-(--ui-ats-c1)" />
            <svg v-else class="size-4 text-(--ui-ats-c1)" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13.6" r="7.9" /><path d="M10 2.75h4M12 9.5v4.1l2.6 1.85M17.8 7.6l1.85-1.85" /></svg>
          </slot>
        </span>
        <h3 class="m-0 min-w-0 flex-1 truncate text-[14px] leading-5 font-medium text-highlighted">{{ title }}</h3>
        <button
          v-if="onAction"
          type="button"
          class="ats-raise flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-md pr-2 pl-2.5 text-[13px] leading-5 font-medium text-highlighted outline-none focus-visible:ring-2 focus-visible:ring-primary"
          @click="onAction()"
        >
          {{ actionLabel }}
          <UIcon name="i-hugeicons-arrow-right-02" class="ats-mute size-3.5" />
        </button>
      </header>

      <div class="ats-raise ats-body rounded-[10px] px-4.5 py-6">
        <div class="flex items-center gap-3">
          <p class="m-0 shrink-0 text-[18px] leading-6 font-medium tracking-[-0.2px] text-highlighted tabular-nums">
            <span class="sr-only">Total: </span>{{ formatDuration(total) }}
          </p>
          <ul class="ats-legend m-0 ml-auto flex min-w-0 list-none flex-wrap justify-end gap-x-3.5 gap-y-1 p-0" aria-hidden="true">
            <li
              v-for="(p, i) in parts"
              :key="p.id"
              class="ats-fade ats-mute flex items-center gap-1.5 text-[12px] leading-4 whitespace-nowrap"
              :data-dim="focus !== null && focus !== i || undefined"
              @pointerenter="focus = i"
              @pointerleave="focus = null"
            >
              <span class="size-2 rounded-[2px]" :style="{ background: p.color }" />{{ p.label }}
            </li>
          </ul>
        </div>

        <div class="mt-3 flex h-5 gap-0.5" aria-hidden="true" @pointerleave="focus = null">
          <span
            v-for="(t, i) in strip"
            :key="i"
            class="ats-tick min-w-0 flex-1 rounded-[1.5px]"
            :class="live && t.part === 0 && t.last && 'ats-live'"
            :style="{ background: t.color, animationDelay: `${i * 9}ms` }"
            :data-dim="focus !== null && focus !== t.part || undefined"
            @pointerenter="focus = t.part"
          />
        </div>

        <ul class="ats-parts m-0 mt-3 grid list-none gap-3 p-0" :style="{ gridTemplateColumns: `repeat(${Math.max(parts.length, 1)}, minmax(0, 1fr))` }">
          <li
            v-for="(p, i) in parts"
            :key="p.id"
            class="ats-fade ats-part relative min-w-0 rounded-sm pl-2.5 outline-none focus-visible:ring-2 focus-visible:ring-primary"
            tabindex="0"
            :aria-label="`${p.label}: ${formatDuration(p.ms)}, ${p.share}`"
            :data-dim="focus !== null && focus !== i || undefined"
            @pointerenter="focus = i"
            @pointerleave="focus = null"
            @focus="focus = i"
            @blur="focus = null"
          >
            <span class="absolute top-0.5 bottom-0.5 left-0 w-[1.5px] rounded-[1px]" :style="{ background: p.color }" aria-hidden="true" />
            <span class="ats-name ats-mute block truncate text-[12px] leading-4" :title="p.label">{{ p.label }}</span>
            <span class="ats-value block truncate text-[13px] leading-5 font-medium tabular-nums">{{ formatDuration(p.ms) }}</span>
            <span class="ats-mute block truncate text-[11px] leading-3.5 tabular-nums">{{ p.share }}<span class="ats-tail"> · {{ p.label }}</span></span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<style>
.ats {
  container-type: inline-size;
  --ui-ats-c0: #0190fe;
  --ui-ats-c1: #a651f0;
  --ui-ats-c2: #ee3e9e;
  --ui-ats-c3: #e8b000;
  --ui-ats-c4: #a3a3a3;
  --ats-card: var(--ui-bg);
  --ats-well: rgb(0 0 0 / 0.02);
  --ats-well-ring: rgb(0 0 0 / 0.06);
  --ats-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ats-mute: rgb(0 0 0 / 0.45);
  --ats-value: rgb(0 0 0 / 0.88);
}
.dark .ats {
  --ui-ats-c0: #2f9bff;
  --ui-ats-c1: #b77cf5;
  --ui-ats-c2: #f45cae;
  --ui-ats-c3: #f0c23a;
  --ui-ats-c4: #737373;
  --ats-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ats-well: rgb(255 255 255 / 0.024);
  --ats-well-ring: rgb(255 255 255 / 0.08);
  --ats-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ats-mute: rgb(255 255 255 / 0.45);
  --ats-value: rgb(255 255 255 / 0.9);
}
.ats-well { background: var(--ats-well); box-shadow: inset 0 0 0 0.5px var(--ats-well-ring); }
.ats-raise { background: var(--ats-card); box-shadow: var(--ats-raise); }
.ats-mute { color: var(--ats-mute); }
.ats-value { color: var(--ats-value); }
.ats-name { display: none; }
.ats[data-crowded] .ats-legend { display: none; }
.ats[data-crowded] .ats-name { display: block; }
.ats-tail { display: none; }
/* Narrow: tighter padding, and each part's name follows its share */
@container (max-width: 420px) {
  .ats-legend, .ats .ats-name { display: none; }
  .ats-tail { display: inline; }
  .ats-body { padding-inline: 14px; }
  .ats-parts { column-gap: 6px; }
  .ats-part { padding-left: 8px; }
}
.ats-fade, .ats-tick { transition: opacity 200ms ease; }
.ats-fade[data-dim], .ats-tick[data-dim] { opacity: .25; }
.ats-tick { transform-origin: 50% 100%; animation: ats-grow 420ms cubic-bezier(0.32, 0.72, 0.24, 1) backwards; }
.ats-tick.ats-live { position: relative; overflow: hidden; }
.ats-live::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(to top, transparent, rgb(255 255 255 / .85), transparent) 0 100% / 100% 300% no-repeat;
  animation: ats-shine 1.3s linear infinite;
}
@keyframes ats-grow { from { transform: scaleY(0.2); opacity: 0; } }
@keyframes ats-shine { from { background-position-y: 100%; } to { background-position-y: -100%; } }
@media (prefers-reduced-motion: reduce) {
  .ats-tick { animation: none; }
  .ats-live::after { display: none; }
  .ats-fade, .ats-tick { transition: none; }
}
</style>
