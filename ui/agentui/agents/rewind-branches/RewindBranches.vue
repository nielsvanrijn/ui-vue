<script lang="ts">
// Lane geometry in px
const LANE = 52
const LABEL_Y = 2
const BLOCK_Y = 23
const LINE_Y = 34
const R = 10
const STEP = 26
const DEFAULT_W = 732
// Room after the last task for its result tag
const ROOM = 1.18

function tickStep(d: number) {
  return [5, 10, 15, 30, 60, 120, 300, 600].find(s => d / s <= 5) ?? 900
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import RewindMark from './RewindMark.vue'
import { clock, HOLD, PALETTE, segmentsOf, stateAt, tokens, type PlayState, type RewindBranch, type RewindCheckpoint } from './rewind'

export interface RewindBranchesProps {
  /** The run's name, in the bar */
  title?: string
  /** In the order they ran – the first is the run itself, every other one a rewind */
  branches: RewindBranch[]
  /** The agent that runs it – its pixel mark is drawn from it */
  agentId?: string
  /** The context window in tokens */
  contextLimit?: number
  /** How much faster than real time it plays */
  speed?: number
  /** Plays the run, the rewinds and the retries again and again; off, or with reduced motion, it shows the end */
  autoPlay?: boolean
}

const props = withDefaults(defineProps<RewindBranchesProps>(), {
  agentId: 'agent',
  contextLimit: 200_000,
  speed: 5,
  autoPlay: true,
})

/* ---------- Model ---------- */
const list = computed(() => props.branches)
const indexOf = computed(() => new Map(list.value.map((b, i) => [b.id, i])))
const tone = (i: number) => list.value[i]?.tone ?? PALETTE[i % PALETTE.length]!
const parentIdx = (i: number) => {
  const p = list.value[i]?.parent
  return p != null ? indexOf.value.get(p) ?? 0 : null
}
const cpOf = (i: number): RewindCheckpoint | undefined => {
  const pi = parentIdx(i)
  const b = list.value[i]
  return pi == null ? undefined : list.value[pi]?.checkpoints?.find(c => c.id === b?.checkpoint)
}
const starts = computed(() => list.value.map((b, i) => (i > 0 ? cpOf(i)?.at : undefined) ?? Math.min(0, ...b.tasks.map(t => t.start))))
const ends = computed(() => list.value.map((b, i) => Math.max(starts.value[i]!, ...b.tasks.map(t => t.end))))
const duration = computed(() => Math.max(1, ...ends.value))
const segs = computed(() => segmentsOf(starts.value, ends.value, props.speed))
const totalMs = computed(() => segs.value.reduce((s, x) => s + x.ms, 0))

/* ---------- Playback ---------- */
const reduced = ref(false)
const playing = ref(props.autoPlay)
const elapsed = ref(0)
const still = computed(() => !props.autoPlay || reduced.value)
const endState = computed<PlayState>(() => ({ k: list.value.length - 1, phase: 'done', p: 0, t: duration.value }))
const state = computed<PlayState>(() => (still.value ? endState.value : stateAt(segs.value, elapsed.value)))

function toggle() {
  if (still.value) return
  playing.value = !playing.value
  if (playing.value && state.value.phase === 'done') elapsed.value = 0
}

const plot = ref<HTMLElement>()
useTicker(plot, (dt) => {
  const next = elapsed.value + dt
  elapsed.value = next >= totalMs.value ? 0 : next
}, { active: () => playing.value && !still.value, fps: () => (state.value.phase === 'done' ? 10 : state.value.phase !== 'run' || pps.value * props.speed > 60 ? 60 : 30) })
const width = ref(DEFAULT_W)
let ro: ResizeObserver | undefined
onMounted(() => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (plot.value) {
    width.value = plot.value.clientWidth || DEFAULT_W
    ro = new ResizeObserver(() => (width.value = plot.value?.clientWidth || DEFAULT_W))
    ro.observe(plot.value)
  }
})
onBeforeUnmount(() => ro?.disconnect())

/* ---------- Where things stand ---------- */
const k = computed(() => state.value.k)
const phase = computed(() => state.value.phase)
const pps = computed(() => width.value / (duration.value * ROOM))
/** Rounded, so a picture that stays the same writes nothing */
const x = (s: number) => Math.round(s * pps.value * 10) / 10
const laneY = (i: number) => i * LANE

const started = (i: number) => i < k.value || (i === k.value && (phase.value === 'fork' || phase.value === 'run' || phase.value === 'done'))
const tNow = (i: number) => (i < k.value ? ends.value[i]! : i === k.value && started(i) ? Math.min(state.value.t, ends.value[i]!) : starts.value[i]!)
/** A retry has rewound this far: once the sweep is back on its checkpoint */
const reached = (b: number) => b < k.value || (b === k.value && phase.value !== 'rewind')
const discardFrom = (i: number) => {
  let at: number | null = null
  list.value.forEach((_, b) => {
    if (b > 0 && parentIdx(b) === i && reached(b)) at = Math.min(at ?? Infinity, starts.value[b]!)
  })
  return at as number | null
}
/** The attempt a running rewind sweeps back over */
const sweeping = (i: number) => k.value > 0 && phase.value === 'rewind' && parentIdx(k.value) === i
const ended = (i: number) => i < k.value || (i === k.value && phase.value === 'done')

function tokAt(i: number, time: number): number {
  const b = list.value[i]
  if (!b) return 0
  const pi = parentIdx(i)
  const restored = pi == null ? 0 : tokAt(pi, starts.value[i]!)
  const own = b.tasks.reduce((s, t) => s + (t.tokens ?? 0) * Math.min(1, Math.max(0, (time - t.start) / Math.max(1e-6, t.end - t.start))), 0)
  return restored + (b.base ?? 0) + own
}

/* ---------- Lanes ---------- */
const lanes = computed(() => list.value.map((b, i) => {
  const pi = parentIdx(i)
  const cx = x(starts.value[i]!)
  const y = laneY(i) + LINE_Y
  const x0 = pi == null ? x(starts.value[i]!) : cx + STEP
  const now = tNow(i)
  const cut = discardFrom(i)
  const forkP = i === k.value && phase.value === 'fork' ? state.value.p : started(i) ? 1 : 0
  const keepEnd = cut ?? ends.value[i]!
  return {
    b,
    i,
    tone: tone(i),
    started: started(i),
    working: i === k.value && phase.value === 'run',
    forkPath: pi == null ? null : `M${cx} ${laneY(pi) + LINE_Y}V${y - R}Q${cx} ${y} ${cx + R} ${y}H${cx + STEP}`,
    forkP,
    labelX: pi == null ? x(starts.value[i]!) : cx + 14,
    line: started(i) && x(Math.min(now, keepEnd)) > x0 ? `M${x0} ${y}H${x(Math.min(now, keepEnd))}` : null,
    dashed: cut != null ? `M${Math.max(x0, x(cut))} ${y}H${x(ends.value[i]!)}` : null,
    blocks: b.tasks.filter(t => started(i) && t.start < now).map((t, ti) => {
      const left = Math.max(x(t.start) + 1, ti === 0 && pi != null ? cx + STEP : -Infinity)
      const right = x(Math.min(t.end, now)) - 1
      return {
        t,
        left,
        w: Math.max(0, right - left),
        gray: cut != null && t.start >= cut - 1e-6,
        running: i === k.value && phase.value === 'run' && now < t.end,
        failed: !!t.failed && now >= t.end,
      }
    }),
    checkpoints: (b.checkpoints ?? []).filter(c => started(i) && now >= c.at).map(c => {
      const users = list.value.map((_, bi) => bi).filter(bi => bi > 0 && parentIdx(bi) === i && list.value[bi]!.checkpoint === c.id)
      return {
        c,
        cx: x(c.at),
        used: users.some(reached),
        target: users.includes(k.value) && (phase.value === 'rewind' || phase.value === 'restore'),
      }
    }),
    result: ended(i) && b.result ? { ...b.result, x: x(ends.value[i]!) + 8, dim: cut != null || sweeping(i) } : null,
  }
}))

const lineage = ref<Set<number> | null>(null)
function light(i: number | null) {
  if (i == null) {
    lineage.value = null
    return
  }
  const set = new Set<number>()
  for (let j: number | null = i; j != null && !set.has(j); j = parentIdx(j)) set.add(j)
  lineage.value = set
}
const dimmed = (i: number) => !!lineage.value && !lineage.value.has(i)

const ticks = computed(() => {
  const step = tickStep(duration.value)
  const out: number[] = []
  for (let s = 0; x(s) <= width.value - 24; s += step) out.push(s)
  return out
})

/* ---------- Bar, playhead, context ---------- */
const rewinding = computed(() => phase.value === 'rewind' || phase.value === 'restore')
const target = computed(() => (rewinding.value ? cpOf(k.value) : undefined))
const failedFrom = computed(() => (rewinding.value ? parentIdx(k.value) : null))
const drops = computed(() => {
  const pi = failedFrom.value
  if (pi == null) return 0
  return tokAt(pi, ends.value[pi]!) - tokAt(pi, starts.value[k.value]!)
})
const finalResult = computed(() => list.value[list.value.length - 1]?.result)
const rewinds = computed(() => Math.max(0, list.value.length - 1))
const status = computed(() => {
  if (rewinding.value) return { tone: 'warn', icon: 'i-lucide-history', text: `Rewinding to ${target.value?.label ?? 'a checkpoint'}` }
  if (phase.value === 'done') {
    const ok = finalResult.value?.ok !== false
    const n = `${rewinds.value} rewind${rewinds.value === 1 ? '' : 's'}`
    return { tone: ok ? 'ok' : 'fail', icon: null, text: rewinds.value ? `${ok ? 'Passed' : 'Failed'} after ${n}` : ok ? 'Passed' : 'Failed' }
  }
  return { tone: 'run', icon: null, text: `${list.value[k.value]?.name ?? ''} at work` }
})
const fading = computed(() => !still.value && phase.value === 'done' && state.value.p * (HOLD.done + HOLD.fade) > HOLD.done)

const context = computed(() => list.value.map((b, i) => {
  const pi = parentIdx(i)
  const restored = pi == null ? 0 : tokAt(pi, starts.value[i]!)
  const total = started(i) ? tokAt(i, tNow(i)) : 0
  const cut = discardFrom(i)
  const kept = cut != null ? tokAt(i, cut) : total
  const pct = (n: number) => `${Math.max(0, Math.min(100, (n / props.contextLimit) * 100)).toFixed(1)}%`
  const label = [
    `${tokens(total)} of ${tokens(props.contextLimit)} tokens`,
    restored ? `${tokens(restored)} restored from the checkpoint` : '',
    total > kept ? `${tokens(total - kept)} dropped by a rewind` : '',
  ].filter(Boolean).join(', ')
  return { b, i, started: started(i), total, restored: pct(started(i) ? restored : 0), own: pct(kept - (started(i) ? restored : 0)), dropped: pct(total - kept), label }
}))

function attemptLabel(i: number) {
  const b = list.value[i]!
  const cp = cpOf(i)
  const r = b.result
  const how = ended(i) && r ? `${r.ok ? 'passed' : 'failed'}: ${r.label}` : started(i) ? 'running' : 'waiting'
  return `${b.name}${cp ? `, from ${cp.label}` : ''}, ${how}`
}

/* ---------- Announcements ---------- */
// The names of the context bars follow the tokens once a second
const spoken = shallowRef<string[]>([])
const name = () => (spoken.value = context.value.map(c => c.label))
watch([() => Math.floor(elapsed.value / 1000), () => `${k.value}:${phase.value}`, endState], name, { immediate: true })
const announce = ref('')
watch(() => `${k.value}:${phase.value}`, () => {
  if (still.value) return
  if (phase.value === 'rewind') {
    const pi = parentIdx(k.value)
    const prev = pi == null ? undefined : list.value[k.value - 1]
    announce.value = `${prev?.name ?? ''} failed${prev?.result ? `: ${prev.result.label}` : ''}. Rewinding to ${target.value?.label ?? 'a checkpoint'}.`
  }
  else if (phase.value === 'done') announce.value = status.value.text
})
</script>

<template>
  <section class="rwb @container relative w-full text-(--rwb-fg)" :aria-label="title ?? 'Agent run with rewinds'">
    <div class="relative z-10 overflow-hidden rounded-xl bg-(--rwb-bg) shadow-(--rwb-shadow)">
      <!-- Bar -->
      <div class="flex items-center gap-2.5 border-b border-(--rwb-line) py-3 pr-3 pl-4">
        <UIcon name="i-lucide-history" class="m-[1.25px] size-[13.5px] shrink-0 text-(--rwb-muted)" aria-hidden="true" />
        <b v-if="title" class="min-w-0 truncate text-[13px]/5 font-medium text-(--rwb-strong)" :title="title">{{ title }}</b>
        <span class="min-w-0 flex-1">
          <Transition name="rwb-status" mode="out-in">
            <span :key="status.text" class="flex items-center gap-1.5 truncate text-xs" :data-tone="status.tone">
              <UIcon v-if="status.icon" :name="status.icon" class="rwb-back m-px size-2.5 shrink-0" aria-hidden="true" />
              <span v-else-if="status.tone === 'ok' || status.tone === 'fail'" class="size-1.5 shrink-0 rounded-full bg-current" aria-hidden="true" />
              <span v-else class="rwb-spin size-[9px] shrink-0 rounded-full border" aria-hidden="true" />
              <span class="truncate">{{ status.text }}</span>
            </span>
          </Transition>
        </span>
        <span class="shrink-0 rounded-md bg-(--rwb-chip) px-1.75 py-px text-xs font-medium text-(--rwb-toned) tabular-nums">{{ clock(state.t) }} / {{ clock(duration) }}</span>
        <button
          v-if="!still"
          type="button"
          class="rwb-btn grid size-6.5 shrink-0 place-items-center rounded-[7px] text-(--rwb-muted) hover:bg-(--rwb-chip) hover:text-(--rwb-fg)"
          :aria-label="playing ? 'Pause' : 'Play'"
          @click="toggle"
        >
          <svg viewBox="0 0 12 12" class="size-3" fill="currentColor" aria-hidden="true">
            <template v-if="playing"><rect x="3.5" y="2.5" width="1.6" height="7" rx="0.5" /><rect x="6.9" y="2.5" width="1.6" height="7" rx="0.5" /></template>
            <path v-else d="M3.5 2.6v6.8a.6.6 0 0 0 .9.5l5.6-3.4a.6.6 0 0 0 0-1L4.4 2.1a.6.6 0 0 0-.9.5Z" />
          </svg>
        </button>
      </div>

      <!-- Lanes -->
      <div class="px-5 pt-[30px] pb-4" dir="ltr">
        <div ref="plot" class="relative transition-opacity duration-400" :class="fading && 'opacity-0'" :style="{ height: `${list.length * LANE}px` }">
          <div v-for="s in ticks" :key="s" class="absolute top-0 bottom-0 border-l border-dashed border-(--rwb-grid)" :style="`left:${x(s)}px`" aria-hidden="true">
            <span class="absolute -top-[22px] -left-px text-[11px]/3.5 text-(--rwb-dim) tabular-nums" :class="s > 0 && '-translate-x-1/2'">{{ clock(s) }}</span>
          </div>
          <div v-for="l in lanes.slice(1)" :key="`rule-${l.i}`" class="absolute inset-x-0 border-t border-(--rwb-rule)" :style="`top:${laneY(l.i)}px`" aria-hidden="true" />

          <svg class="pointer-events-none absolute inset-0 overflow-visible" :width="width" :height="list.length * LANE" aria-hidden="true">
            <g v-for="l in lanes" :key="l.b.id" class="transition-opacity duration-200" :opacity="dimmed(l.i) ? 0.3 : 1">
              <path v-if="l.forkPath && l.forkP > 0" :d="l.forkPath" pathLength="1" fill="none" stroke-width="1.5" :stroke="l.tone" stroke-opacity="0.6" stroke-dasharray="1" :stroke-dashoffset="1 - l.forkP" />
              <path v-if="l.line" :d="l.line" fill="none" stroke-width="1.5" :stroke="l.tone" stroke-opacity="0.5" />
              <path v-if="l.dashed" :d="l.dashed" class="rwb-gone" fill="none" stroke-width="1.5" stroke-dasharray="2 4" />
            </g>
          </svg>

          <div v-for="l in lanes" :key="l.b.id" class="absolute inset-x-0 transition-opacity duration-200" :style="`top:${laneY(l.i)}px;height:${LANE}px;--rwb-tone:${l.tone}`" :class="dimmed(l.i) && 'opacity-30'">
            <span
              v-if="l.forkPath && l.forkP > 0 && l.forkP < 1"
              class="rwb-spark absolute size-1.5 rounded-full"
              :style="{ left: `${x(starts[l.i]!) + STEP - 3}px`, top: `${LINE_Y - 3}px` }"
              aria-hidden="true"
            />
            <Transition name="rwb-pop">
              <button
                v-if="l.started"
                type="button"
                class="rwb-btn rwb-name absolute flex h-4.5 max-w-40 items-center gap-1.5 rounded-[5px] pr-1 pl-0.5 text-xs/[18px] font-medium text-(--rwb-fg)"
                :style="`left:${l.labelX}px;top:${LABEL_Y}px`"
                :aria-label="attemptLabel(l.i)"
                :title="l.b.name"
                @pointerenter="light(l.i)"
                @pointerleave="light(null)"
                @focus="light(l.i)"
                @blur="light(null)"
              >
                <RewindMark :id="agentId" :color="l.tone" :working="l.working" />
                <span class="rwb-label truncate" dir="auto">{{ l.b.name }}</span>
              </button>
            </Transition>

            <span
              v-for="blk in l.blocks"
              :key="blk.t.id"
              class="rwb-block absolute flex h-5.5 items-center gap-1.25 overflow-hidden rounded-md px-1.75 text-[11.5px]/4 font-medium whitespace-nowrap"
              :data-state="blk.gray ? 'gone' : blk.failed ? 'failed' : blk.running ? 'running' : undefined"
              :style="`left:${blk.left}px;width:${blk.w.toFixed(1)}px;top:${BLOCK_Y}px`"
              :title="blk.t.label"
            >
              <UIcon v-if="blk.t.tool" :name="blk.t.tool" class="rwb-label size-3 shrink-0" aria-hidden="true" />
              <span class="rwb-label min-w-0 truncate" dir="auto">{{ blk.t.label }}</span>
            </span>

            <template v-for="cp in l.checkpoints" :key="cp.c.id">
              <i
                class="rwb-cp absolute size-[9px] rounded-[2px]"
                :data-used="cp.used || undefined"
                :data-target="cp.target || undefined"
                :style="`left:${cp.cx - 4.5}px;top:${LINE_Y - 4.5}px`"
                :title="cp.c.label"
                aria-hidden="true"
              />
              <Transition name="rwb-pop">
                <span
                  v-if="cp.target"
                  class="rwb-cp-label absolute z-10 -translate-x-1/2 rounded-[5px] px-1.5 text-[10.5px]/4 font-medium whitespace-nowrap"
                  :style="{ left: `${cp.cx}px`, top: `${BLOCK_Y + 21}px` }"
                >{{ cp.c.label }}</span>
              </Transition>
            </template>

            <Transition name="rwb-pop">
              <span
                v-if="l.result"
                class="rwb-result absolute flex h-4.5 items-center gap-1 rounded-[5px] pr-1.5 pl-1.25 text-[10.5px]/[18px] font-medium whitespace-nowrap transition-opacity duration-300"
                :data-ok="l.result.ok || undefined"
                :class="l.result.dim && 'opacity-55'"
                :style="{ left: `${l.result.x}px`, top: `${BLOCK_Y + 2}px` }"
              >
                <UIcon :name="l.result.ok ? 'i-lucide-check' : 'i-lucide-x'" class="size-2.5 shrink-0" aria-hidden="true" />
                {{ l.result.label }}
              </span>
            </Transition>
          </div>

          <!-- Playhead -->
          <div
            v-if="phase !== 'done'"
            class="rwb-head pointer-events-none absolute left-0 -top-1.5 bottom-0 w-px"
            :data-rewind="rewinding || undefined"
            :style="`transform:translateX(${x(state.t)}px)`"
            aria-hidden="true"
          >
            <span class="rwb-head-chip absolute -top-4 left-1/2 flex h-3.5 -translate-x-1/2 items-center rounded px-[5px] text-[10px]/3.5 font-medium whitespace-nowrap">
              <UIcon v-if="rewinding" name="i-lucide-history" class="rwb-back m-[0.75px] size-[8.5px]" />
              <template v-else>now</template>
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- Context -->
    <div class="relative -mt-3.5 rounded-xl border border-(--rwb-line-strong) bg-(--rwb-tray) px-4 pt-6 pb-3" role="group" aria-label="Context">
      <div class="flex items-center justify-between gap-3 text-[11px]/4">
        <span class="font-medium text-(--rwb-toned)">Context</span>
        <Transition name="rwb-status" mode="out-in">
          <span v-if="rewinding && drops > 0" key="drops" class="text-(--rwb-warn)">Rewind drops {{ tokens(drops) }}</span>
          <span v-else key="window" class="text-(--rwb-muted)">{{ tokens(contextLimit) }} window</span>
        </Transition>
      </div>
      <ul class="m-0 mt-1.5 list-none p-0">
        <li v-for="c in context" :key="c.b.id" class="flex h-5.5 items-center gap-2 transition-opacity duration-300" :class="[!c.started && 'opacity-45', dimmed(c.i) && 'opacity-30']">
          <RewindMark :id="agentId" :color="tone(c.i)" />
          <span class="w-26 shrink-0 truncate text-[11.5px]/5 text-(--rwb-toned) @max-[560px]:hidden" dir="auto">{{ c.b.name }}</span>
          <span class="flex h-1.25 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-(--rwb-track)" role="img" :aria-label="`${c.b.name}: ${spoken[c.i] ?? c.label}`" :style="`--rwb-tone:${tone(c.i)}`">
            <i class="rwb-seg-restored h-full" :style="`width:${c.restored}`" />
            <i class="rwb-seg-own h-full" :style="`width:${c.own}`" />
            <i class="rwb-seg-gone h-full" :style="`width:${c.dropped}`" />
          </span>
          <span class="w-7.5 shrink-0 text-right text-[11px]/5 font-medium text-(--rwb-fg) tabular-nums" aria-hidden="true">{{ c.started ? tokens(c.total) : '–' }}</span>
        </li>
      </ul>
    </div>

    <div class="sr-only" aria-live="polite">
      {{ announce }}
    </div>
  </section>
</template>

<style>
.rwb {
  --rwb-focus: rgb(0 96 226 / 0.7);
  --rwb-bg: #fff;
  --rwb-tray: #f5f5f5;
  --rwb-strong: #000;
  --rwb-fg: rgb(0 0 0 / 0.88);
  --rwb-toned: rgb(0 0 0 / 0.61);
  --rwb-muted: rgb(0 0 0 / 0.45);
  --rwb-dim: rgb(0 0 0 / 0.3);
  --rwb-line: rgb(0 0 0 / 0.08);
  --rwb-line-strong: rgb(0 0 0 / 0.08);
  --rwb-grid: rgb(0 0 0 / 0.08);
  --rwb-rule: rgb(0 0 0 / 0.05);
  --rwb-chip: rgb(0 0 0 / 0.04);
  --rwb-track: rgb(0 0 0 / 0.07);
  --rwb-gone: rgb(0 0 0 / 0.22);
  --rwb-gone-bg: #f5f5f5;
  --rwb-gone-edge: rgb(0 0 0 / 0.08);
  --rwb-gone-fg: rgb(0 0 0 / 0.3);
  --rwb-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --rwb-warn: rgb(194 124 0);
  --rwb-warn-bg: rgb(232 176 0 / 0.14);
  --rwb-warn-line: rgb(232 176 0 / 0.6);
  --rwb-now: rgb(0 112 214);
  --rwb-now-bg: rgb(1 144 254 / 0.1);
  --rwb-now-line: rgb(1 144 254 / 0.45);
  --rwb-spin: rgb(1 144 254);
  --rwb-fail: rgb(196 50 10);
  --rwb-fail-bg: rgb(245 43 0 / 0.09);
  --rwb-ok: rgb(30 138 79);
  --rwb-ok-bg: rgb(95 200 138 / 0.16);
  --rwb-tint: 11%;
  --rwb-ink: black 30%;
}
.dark .rwb,
[data-theme="dark"] .rwb {
  --rwb-focus: rgb(77 141 255 / 0.8);
  --rwb-bg: #1c1c1e;
  --rwb-tray: #252527;
  --rwb-strong: #fff;
  --rwb-fg: rgb(255 255 255 / 0.9);
  --rwb-toned: rgb(255 255 255 / 0.62);
  --rwb-muted: rgb(255 255 255 / 0.46);
  --rwb-dim: rgb(255 255 255 / 0.3);
  --rwb-line: rgb(255 255 255 / 0.12);
  --rwb-line-strong: rgb(255 255 255 / 0.12);
  --rwb-grid: rgb(255 255 255 / 0.12);
  --rwb-rule: rgb(255 255 255 / 0.06);
  --rwb-chip: rgb(255 255 255 / 0.06);
  --rwb-track: rgb(255 255 255 / 0.07);
  --rwb-gone: rgb(255 255 255 / 0.24);
  --rwb-gone-bg: #252527;
  --rwb-gone-edge: rgb(255 255 255 / 0.12);
  --rwb-gone-fg: rgb(255 255 255 / 0.3);
  --rwb-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.08), 0 1px 2px rgb(0 0 0 / 0.4);
  --rwb-warn: rgb(242 193 78);
  --rwb-warn-bg: rgb(242 193 78 / 0.14);
  --rwb-warn-line: rgb(242 193 78 / 0.6);
  --rwb-now: rgb(79 176 254);
  --rwb-now-bg: rgb(79 176 254 / 0.14);
  --rwb-now-line: rgb(79 176 254 / 0.45);
  --rwb-spin: rgb(79 176 254);
  --rwb-fail: rgb(255 138 122);
  --rwb-fail-bg: rgb(255 138 122 / 0.13);
  --rwb-ok: rgb(95 200 138);
  --rwb-ok-bg: rgb(95 200 138 / 0.15);
  --rwb-tint: 18%;
  --rwb-ink: white 35%;
  -webkit-font-smoothing: antialiased;
}

.rwb [data-tone="warn"] { color: var(--rwb-warn); }
.rwb [data-tone="run"], .rwb [data-tone="ok"], .rwb [data-tone="fail"] { color: var(--rwb-muted); }
.rwb [data-tone="ok"] span:first-child { color: var(--rwb-ok); }
.rwb [data-tone="fail"] span:first-child { color: var(--rwb-fail); }

.rwb-btn { outline: none; }
.rwb-btn:focus-visible { outline: 2px solid var(--rwb-focus); outline-offset: 2px; }

.rwb-block {
  background: color-mix(in srgb, var(--rwb-tone) var(--rwb-tint), var(--rwb-bg));
  color: color-mix(in srgb, var(--rwb-tone), var(--rwb-ink));
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rwb-tone) 30%, transparent);
  transition: background-color 300ms, color 300ms, box-shadow 300ms;
}
.rwb-block[data-state="running"] {
  background: color-mix(in oklab, var(--rwb-tone) calc(var(--rwb-tint) + 5%), var(--rwb-bg));
  box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rwb-tone) 45%, transparent);
}
.rwb-block[data-state="running"]::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--rwb-bg) 55%, transparent), transparent);
  transform: translateX(-100%);
  animation: rwb-shimmer 1.3s ease-in-out infinite;
}
.rwb-block[data-state="failed"] { background: color-mix(in srgb, var(--rwb-fail) 10%, var(--rwb-bg)); color: var(--rwb-fail); box-shadow: inset 0 0 0 0.5px color-mix(in srgb, var(--rwb-fail) 25%, transparent); }
.rwb-block[data-state="gone"] { background: var(--rwb-gone-bg); color: var(--rwb-gone-fg); box-shadow: inset 0 0 0 0.5px var(--rwb-gone-edge); }
.rwb-gone { stroke: var(--rwb-gone); }

.rwb-cp {
  background: var(--rwb-bg);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--rwb-tone) 70%, transparent);
  animation: rwb-in 240ms ease-out backwards;
  transition: background-color 300ms;
}
.rwb-cp[data-used] { background: color-mix(in srgb, var(--rwb-tone) 70%, var(--rwb-bg)); }
.rwb-cp[data-target] { animation: rwb-glow 0.9s ease-in-out infinite; background: color-mix(in srgb, var(--rwb-tone) 70%, var(--rwb-bg)); }
.rwb-cp-label { background: var(--rwb-warn-bg); color: var(--rwb-warn); }

.rwb-result { background: var(--rwb-fail-bg); color: var(--rwb-fail); }
.rwb-result[data-ok] { background: var(--rwb-ok-bg); color: var(--rwb-ok); }
.rwb-result svg { stroke-width: 3; }

.rwb-head { background: var(--rwb-now-line); }
.rwb-head-chip { background: var(--rwb-now-bg); color: var(--rwb-now); }
.rwb-head[data-rewind] { background: var(--rwb-warn-line); }
.rwb-head[data-rewind] .rwb-head-chip { background: var(--rwb-warn-bg); color: var(--rwb-warn); }

.rwb-spark { background: var(--rwb-tone); box-shadow: 0 0 6px 2px color-mix(in srgb, var(--rwb-tone) 60%, transparent); animation: rwb-spark 520ms ease-out both; }
.rwb-spin { border-color: color-mix(in srgb, var(--rwb-spin) 22%, transparent); border-top-color: var(--rwb-spin); animation: rwb-spin 0.8s linear infinite; }
.rwb-back { animation: rwb-spin 0.9s linear infinite reverse; }

.rwb-seg-restored { background: color-mix(in srgb, var(--rwb-tone) 30%, transparent); }
.rwb-seg-own { background: color-mix(in srgb, var(--rwb-tone) 70%, transparent); }
.rwb-seg-gone { background: var(--rwb-gone); transition: width 400ms ease; }

@container (max-width: 560px) {
  .rwb .rwb-name .rwb-label, .rwb .rwb-block .rwb-label { display: none; }
}

.rwb-status-enter-active { transition: opacity 200ms ease; }
.rwb-status-leave-active { transition: opacity 120ms ease; }
.rwb-status-enter-from, .rwb-status-leave-to { opacity: 0; }
.rwb-pop-enter-active { transition: opacity 220ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1); }
.rwb-pop-leave-active { transition: opacity 160ms ease; }
.rwb-pop-enter-from { opacity: 0; transform: translateY(2px); }
.rwb-cp-label.rwb-pop-enter-from { transform: translate(-50%, 2px); }
.rwb-pop-leave-to { opacity: 0; }
@keyframes rwb-shimmer { to { transform: translateX(100%); } }
@keyframes rwb-in { from { opacity: 0; transform: scale(0.4); } }
@keyframes rwb-glow { 50% { box-shadow: inset 0 0 0 1.5px var(--rwb-tone), 0 0 0 3px color-mix(in srgb, var(--rwb-tone) 22%, transparent); } }
@keyframes rwb-spark { from { opacity: 0; transform: scale(0.4); } 40% { opacity: 1; transform: scale(1.3); } to { opacity: 0; transform: scale(1); } }
@keyframes rwb-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) {
  .rwb *, .rwb *::before, .rwb *::after { transition: none !important; animation: none !important; }
}
</style>
