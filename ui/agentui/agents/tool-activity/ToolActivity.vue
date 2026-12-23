<script lang="ts">
export interface ActivityTool {
  id: string
  name: string
  /** CSS color – defaults to the palette, in order */
  color?: string
}

export interface ActivityDay {
  /** "14" – must be unique */
  label: string
  /** Calls per tool id */
  counts: Record<string, number>
}

const PALETTE = 8
// Below this many px per label, labels thin out
const LABEL_SPACING = 64

/** 1,794 – or 128k, 1.29M once it grows */
function formatTotal(n: number) {
  if (n >= 1e6) return `${Number((n / 1e6).toFixed(2))}M`
  if (n >= 1e5) return `${Math.round(n / 1e3)}k`
  return n.toLocaleString('en-US')
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

export interface ToolActivityProps {
  /** One row each, top to bottom */
  tools: ActivityTool[]
  /** Oldest first – the last one is today */
  days: ActivityDay[]
  unit?: string
  title?: string
  /** Iconify name of the mark before the title – or use the `icon` slot */
  icon?: string
  actionLabel?: string
  /** Shows the button top right */
  onAction?: () => void
}

const props = withDefaults(defineProps<ToolActivityProps>(), {
  unit: 'calls',
  title: 'Tool Activity',
  icon: undefined,
  actionLabel: 'Open',
  onAction: undefined,
})
defineSlots<{ icon?: () => unknown }>()

const uid = useId()

const colorOf = (t: ActivityTool, i: number) => t.color ?? `var(--ui-aact-c${i % PALETTE})`
const countOf = (d: ActivityDay, t: ActivityTool) => Math.max(0, d.counts[t.id] ?? 0)

// Each tool against its own busiest day, so a quiet tool still reads
const busiest = computed(() => props.tools.map(t => Math.max(0, ...props.days.map(d => countOf(d, t)))))
const strength = (d: ActivityDay, ti: number) => {
  const n = countOf(d, props.tools[ti]!)
  const max = busiest.value[ti] ?? 0
  return n && max ? 0.35 + 0.65 * (n / max) : 0
}

const total = computed(() => props.days.reduce((s, d) => s + props.tools.reduce((a, t) => a + countOf(d, t), 0), 0))
const today = computed(() => {
  const d = props.days.at(-1)
  return d ? props.tools.reduce((a, t) => a + countOf(d, t), 0) : 0
})

/* ---------- Day labels ---------- */
const field = ref<HTMLElement>()
const fieldWidth = ref(270)
let ro: ResizeObserver | undefined
onMounted(() => {
  if (!field.value) return
  ro = new ResizeObserver(([e]) => { if (e) fieldWidth.value = e.contentRect.width })
  ro.observe(field.value)
})
onBeforeUnmount(() => ro?.disconnect())

const labelEvery = computed(() => {
  const col = fieldWidth.value / Math.max(1, props.days.length)
  const longest = Math.max(1, ...props.days.map(d => d.label.length))
  return Math.max(1, Math.ceil(Math.max(LABEL_SPACING, longest * 7 + 16) / col))
})
const labelShown = (di: number) => (props.days.length - 1 - di) % labelEvery.value === 0

/* ---------- Picking a dot ---------- */
const active = ref<{ day: number, tool: number } | null>(null)
const keyboard = ref(false)
const activeInfo = computed(() => {
  const a = active.value
  if (!a) return null
  const d = props.days[a.day]
  const t = props.tools[a.tool]
  if (!d || !t) return null
  const n = countOf(d, t)
  return { day: d, tool: t, color: colorOf(t, a.tool), count: n, text: `${t.name}, day ${d.label}: ${n.toLocaleString('en-US')} ${props.unit}` }
})

function onKey(e: KeyboardEvent) {
  const nd = props.days.length
  const nt = props.tools.length
  if (!nd || !nt) return
  const cur = active.value ?? { day: nd - 1, tool: 0 }
  let { day, tool } = cur
  if (e.key === 'ArrowRight') day = Math.min(nd - 1, day + 1)
  else if (e.key === 'ArrowLeft') day = Math.max(0, day - 1)
  else if (e.key === 'ArrowDown') tool = Math.min(nt - 1, tool + 1)
  else if (e.key === 'ArrowUp') tool = Math.max(0, tool - 1)
  else if (e.key === 'Home') day = 0
  else if (e.key === 'End') day = nd - 1
  else if (e.key === 'Escape') { active.value = null; return }
  else return
  e.preventDefault()
  keyboard.value = true
  active.value = { day, tool }
}
function hover(day: number, tool: number) {
  keyboard.value = false
  active.value = { day, tool }
}

/* ---------- Motion: a dot lighting up for the first time pops once ---------- */
const lit = ref(new Set<string>())
const popping = ref(new Set<string>())
const mounted = ref(false)
const intro = ref(true)
let introTimer: ReturnType<typeof setTimeout> | undefined
watch(() => props.days, (days) => {
  const next = new Set<string>()
  const pops = new Set<string>()
  days.forEach(d => props.tools.forEach((t) => {
    if (!countOf(d, t)) return
    const k = `${d.label}:${t.id}`
    next.add(k)
    if (mounted.value && !lit.value.has(k)) pops.add(k)
  }))
  lit.value = next
  if (pops.size) popping.value = pops
}, { immediate: true, deep: true })
onMounted(() => {
  mounted.value = true
  introTimer = setTimeout(() => { intro.value = false }, 800)
})
onBeforeUnmount(() => clearTimeout(introTimer))

const tipStyle = computed(() => {
  const a = active.value
  if (!a) return {}
  // The field sits inside the plot's padding; place the tip by its dot's centre
  const frac = (a.day + 0.5) / Math.max(1, props.days.length)
  const top = `${22 + (a.tool + 0.5) * 16.4}px`
  return frac > 0.5
    ? { right: `calc(var(--aact-pad) + (100% - 2 * var(--aact-pad)) * ${1 - frac} + 10px)`, top }
    : { left: `calc(var(--aact-pad) + (100% - 2 * var(--aact-pad)) * ${frac} + 10px)`, top }
})
</script>

<template>
  <div class="ui-aact @container w-full min-w-0" :data-intro="intro || undefined">
    <header class="aact-head">
      <span class="aact-mark" aria-hidden="true">
        <slot name="icon">
          <UIcon v-if="icon" :name="icon" class="size-4" />
          <svg v-else width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M9.2 1.6 3.4 9h4.1l-.9 5.4L12.6 7H8.4l.8-5.4Z" fill="currentColor" /></svg>
        </slot>
      </span>
      <h3 class="aact-title">
        {{ title }}
      </h3>
      <button v-if="onAction" type="button" class="aact-action" @click="onAction()">
        {{ actionLabel }}
        <svg class="aact-action-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12h16m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    </header>

    <div class="aact-card">
      <div class="aact-stats">
        <span class="aact-today">Today<span class="aact-sep" aria-hidden="true">·</span><b>{{ today.toLocaleString('en-US') }}</b></span>
        <span class="aact-total">{{ formatTotal(total) }} <span class="aact-unit">{{ unit }}</span></span>
        <span class="aact-sub">{{ days.length }} {{ days.length === 1 ? 'day' : 'days' }} · {{ tools.length }} {{ tools.length === 1 ? 'tool' : 'tools' }}</span>
      </div>

      <div
        role="group"
        tabindex="0"
        class="aact-plot"
        :data-kb="keyboard || undefined"
        :aria-label="`${title}: ${total.toLocaleString('en-US')} ${unit} over ${days.length} days – arrow keys read each day and tool`"
        :aria-describedby="activeInfo ? `${uid}-desc` : undefined"
        @keydown="onKey"
        @blur="active = null"
        @pointerleave="active = null"
      >
        <div ref="field" class="aact-field" :data-picking="active ? '' : undefined">
          <div class="aact-grid" :style="{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${tools.length}, 16.4px)` }">
            <template v-for="(d, di) in days" :key="d.label">
              <span
                v-for="(t, ti) in tools"
                :key="t.id"
                class="aact-cell"
                :style="{ gridColumn: di + 1, gridRow: ti + 1 }"
                @pointerenter="hover(di, ti)"
              >
                <span
                  class="aact-dot"
                  :data-on="strength(d, ti) ? '' : undefined"
                  :data-pop="popping.has(`${d.label}:${t.id}`) ? '' : undefined"
                  :data-dim="active && active.day !== di && active.tool !== ti ? '' : undefined"
                  :data-active="active && active.day === di && active.tool === ti ? '' : undefined"
                  :style="{
                    '--aact-dot': strength(d, ti) ? `color-mix(in srgb, ${colorOf(t, ti)} ${(strength(d, ti) * 100).toFixed(2)}%, transparent)` : undefined,
                    animationDelay: intro && !popping.has(`${d.label}:${t.id}`) ? `${(di + ti) * 22}ms` : undefined,
                  }"
                />
              </span>
            </template>
          </div>
        </div>
        <div class="aact-days" :style="{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }" aria-hidden="true">
          <span
            v-for="(d, di) in days"
            :key="d.label"
            class="aact-day"
            :data-shown="(active ? active.day === di : labelShown(di)) || undefined"
            :data-active="active?.day === di || undefined"
          >{{ d.label }}</span>
        </div>

        <div v-if="activeInfo" class="aact-tip" :style="tipStyle" aria-hidden="true">
          <span class="aact-tip-name"><i :style="{ background: activeInfo.color }" />{{ activeInfo.tool.name }}</span>
          <span class="aact-tip-row">Day {{ activeInfo.day.label }}<b>{{ activeInfo.count.toLocaleString('en-US') }} {{ unit }}</b></span>
        </div>
        <span :id="`${uid}-desc`" class="sr-only">{{ activeInfo?.text }}</span>
      </div>
    </div>
  </div>
</template>

<style>
.ui-aact {
  --aact-focus: rgb(0 96 226 / 0.7);
  --ui-aact-c0: #0190fe;
  --ui-aact-c1: #ee3e9e;
  --ui-aact-c2: #a651f0;
  --ui-aact-c3: #14b3f0;
  --ui-aact-c4: #f28a2e;
  --ui-aact-c5: #22c55e;
  --ui-aact-c6: #14b8a6;
  --ui-aact-c7: #e8a80c;
  --ui-aact-off: rgba(0, 0, 0, 0.08);
  --aact-frame: rgba(0, 0, 0, 0.02);
  --aact-frame-line: rgba(0, 0, 0, 0.06);
  --aact-card: #fff;
  --aact-strong: #000;
  --aact-ink: rgba(0, 0, 0, 0.88);
  --aact-muted: rgba(0, 0, 0, 0.45);
  --aact-body: rgba(0, 0, 0, 0.61);
  --aact-faint: rgba(0, 0, 0, 0.27);
  --aact-pink: #ee3e9e;
  --aact-bolt: #f28a2e;
  --aact-raised: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --aact-pop: 0 0 0 0.5px rgba(0, 0, 0, 0.08), 0 6px 16px -4px rgba(0, 0, 0, 0.14), 0 1px 2px rgba(0, 0, 0, 0.06);
  --aact-ring: #0b84f3;

  border-radius: 12px;
  background: var(--aact-frame);
  box-shadow: inset 0 0 0 0.5px var(--aact-frame-line);
  padding: 2px;
  font-size: 13px;
  line-height: 20px;
  color: var(--aact-body);
}
.dark .ui-aact,
[data-theme='dark'] .ui-aact {
  --aact-focus: rgb(77 141 255 / 0.8);
  --ui-aact-c0: #2f9bff;
  --ui-aact-c1: #f45cae;
  --ui-aact-c2: #b77cf5;
  --ui-aact-c3: #14b3f0;
  --ui-aact-c4: #f28a2e;
  --ui-aact-c5: #34d399;
  --ui-aact-c6: #2dd4bf;
  --ui-aact-c7: #f5b83d;
  --ui-aact-off: rgba(255, 255, 255, 0.1);
  --aact-frame: rgba(255, 255, 255, 0.024);
  --aact-frame-line: rgba(255, 255, 255, 0.08);
  --aact-card: #1c1c1f;
  --aact-strong: #fff;
  --aact-ink: rgba(255, 255, 255, 0.9);
  --aact-muted: rgba(255, 255, 255, 0.45);
  --aact-body: rgba(255, 255, 255, 0.62);
  --aact-faint: rgba(255, 255, 255, 0.28);
  --aact-pink: #f45cae;
  --aact-bolt: #f5a15c;
  --aact-raised: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --aact-pop: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 6px 16px -4px rgba(0, 0, 0, 0.5);
}

.aact-head { display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 10px 0 12px; }
.aact-mark { display: grid; place-items: center; flex-shrink: 0; width: 28px; height: 28px; border-radius: 8px; background: var(--aact-card); box-shadow: var(--aact-raised); color: var(--aact-bolt); }
.aact-title { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 500; line-height: 20px; color: var(--aact-strong); }
.aact-action {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px 0 10px; border-radius: 6px;
  background: var(--aact-card); box-shadow: var(--aact-raised); font-size: 13px; font-weight: 500; line-height: 20px; color: var(--aact-strong); cursor: pointer;
}
.aact-action-icon { width: 14px; height: 14px; color: var(--aact-muted); transition: transform 160ms ease; }
.aact-action:hover .aact-action-icon { transform: translateX(2px); }
.aact-action:focus-visible { outline: 2px solid var(--aact-focus); outline-offset: 2px; }

.aact-card { display: grid; grid-template-columns: 40% 60%; height: 150px; border-radius: 10px; background: var(--aact-card); box-shadow: var(--aact-raised); }
.aact-stats { display: flex; flex-direction: column; justify-content: center; align-items: flex-start; min-width: 0; padding: 0 18px; box-shadow: inset -0.5px 0 0 var(--aact-frame-line); }
.aact-today {
  display: inline-flex; align-items: center; gap: 4px; height: 22px; padding: 0 8px; border-radius: 6px; background: var(--aact-card); box-shadow: var(--aact-raised);
  font-size: 10px; font-weight: 500; line-height: 16px; letter-spacing: 0.05em; text-transform: uppercase; color: var(--aact-ink);
}
.aact-sep { color: var(--aact-faint); }
.aact-today b { font-weight: 500; color: var(--aact-pink); font-variant-numeric: tabular-nums; }
.aact-total { margin-top: 12px; font-size: 18px; font-weight: 500; line-height: 24px; letter-spacing: -0.2px; color: var(--aact-strong); white-space: nowrap; font-variant-numeric: tabular-nums; }
.aact-unit { font-weight: 400; color: var(--aact-muted); }
.aact-sub { margin-top: 2px; font-size: 12px; line-height: 16px; color: var(--aact-muted); white-space: nowrap; }

.aact-plot { --aact-pad: 14px; position: relative; min-width: 0; padding: 22px var(--aact-pad) 0; border-radius: 0 10px 10px 0; outline: none; }
.aact-plot[data-kb]:focus-visible { outline: 2px solid var(--aact-focus); outline-offset: -2px; }
.aact-field, .aact-days { mask-image: linear-gradient(90deg, transparent, #000 22px); }
.aact-grid { display: grid; }
.aact-cell { display: grid; place-items: center; }
.aact-dot {
  width: 7px; height: 7px; border-radius: 50%; background: var(--aact-dot, var(--ui-aact-off));
  transition: opacity 160ms ease, transform 160ms ease;
}
.ui-aact[data-intro] .aact-dot { animation: aact-in 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.ui-aact .aact-dot[data-pop] { animation: aact-pop 360ms 170ms backwards; }
.aact-field[data-picking] .aact-dot[data-dim] { opacity: 0.22; }
.aact-dot[data-active] { transform: scale(1.4); }
.aact-days { display: grid; height: 14px; margin-top: 10px; }
.aact-day { visibility: hidden; text-align: center; font-size: 10px; line-height: 14px; color: var(--aact-faint); white-space: nowrap; font-variant-numeric: tabular-nums; }
.aact-day[data-shown] { visibility: visible; }
.aact-day[data-active] { color: var(--aact-ink); }

.aact-tip {
  position: absolute; z-index: 2; display: flex; flex-direction: column; gap: 2px; transform: translateY(-50%); padding: 7px 10px; border-radius: 9px;
  background: var(--aact-card); box-shadow: var(--aact-pop); pointer-events: none; white-space: nowrap; font-size: 12px; line-height: 16px;
}
.aact-tip-name { display: flex; align-items: center; gap: 7px; font-weight: 500; color: var(--aact-ink); }
.aact-tip-name i { width: 7px; height: 7px; border-radius: 50%; }
.aact-tip-row { display: flex; gap: 24px; color: var(--aact-muted); }
.aact-tip-row b { margin-left: auto; font-weight: 500; color: var(--aact-ink); }

@keyframes aact-in { from { opacity: 0; transform: scale(0.3); } to { opacity: 1; transform: none; } }
@keyframes aact-pop {
  0% { opacity: 0; transform: scale(0.3); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  58% { opacity: 1; transform: scale(1.6); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  100% { transform: none; }
}

@container (max-width: 400px) {
  .aact-card { grid-template-columns: 36% 64%; }
  .aact-stats { padding: 0 12px; }
  .aact-plot { --aact-pad: 8px; }
  .aact-dot { width: 5px; height: 5px; }
}
@media (prefers-reduced-motion: reduce) {
  .ui-aact * { animation: none !important; transition: none !important; }
}
</style>
