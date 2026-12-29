<script setup lang="ts">
import { computed } from 'vue'
import SignalMark from './SignalMark.vue'
import SignalTip from './SignalTip.vue'
import { tone, usePoint } from './signals'
import type { LanesView, LaneTask, Tip } from './signals'

const props = defineProps<{ view: LanesView }>()
const PITCH = 26
const LANES = 26

const agents = computed(() => props.view.agents.slice(0, 3))
const lane = (t: LaneTask) => agents.value.findIndex(a => a.id === t.agent)
const tasks = computed(() => props.view.tasks.filter(t => lane(t) >= 0))
const range = computed(() => {
  const from = Math.min(...tasks.value.map(t => t.start))
  const to = Math.max(...tasks.value.map(t => t.end))
  return { from, size: Math.max(1e-9, to - from) }
})
const pct = (v: number) => Math.min(100, Math.max(0, ((v - range.value.from) / range.value.size) * 100))
const now = computed(() => props.view.now ?? range.value.from + range.value.size)
const offset = computed(() => ((3 - agents.value.length) * PITCH) / 2)
const top = (i: number) => offset.value + 3 + i * PITCH

const bars = computed(() => tasks.value.map((t, i) => {
  const row = lane(t)
  const done = Math.min(1, Math.max(0, (now.value - t.start) / Math.max(1e-9, t.end - t.start)))
  return {
    task: t,
    row,
    done,
    left: pct(t.start),
    width: pct(t.end) - pct(t.start),
    color: tone(agents.value[row]!.color, row),
    delay: `${100 + i * 110}ms`,
    state: done >= 1 ? 'Done' : done > 0 ? 'Working' : 'Queued',
  }
}))
// From under the end of one bar to the middle of the start of the next
const links = computed(() => bars.value.flatMap((b, i) => {
  const from = bars.value.find(o => o.task.id === b.task.from)
  if (!from || from.row === b.row) return []
  const x = from.left + from.width
  const down = b.row > from.row
  const a = top(from.row) + (down ? 19 : 1)
  const z = top(b.row) + 10
  return [{ id: b.task.id, down, left: x, right: b.left, top: Math.min(a, z), height: Math.abs(z - a) + 0.75, lit: b.done > 0, delay: `${60 + i * 110}ms` }]
}))

const { at, on } = usePoint()
const active = computed(() => {
  if (!at.value) return null
  const width = at.value.width - LANES
  const x = ((at.value.x - LANES) / width) * 100
  const row = Math.round((at.value.y - offset.value - 13) / PITCH)
  return bars.value.find(b => b.row === row && x >= b.left && x <= b.left + b.width) ?? null
})
const tip = computed<Tip | null>(() => {
  if (!at.value || !active.value) return null
  const { task, row, state } = active.value
  const giver = tasks.value.find(t => t.id === task.from)
  const from = giver && agents.value[lane(giver)]
  return {
    x: at.value.x,
    width: at.value.width,
    title: task.label,
    value: task.took,
    rows: [
      { label: agents.value[row]!.name, value: state, agent: { ...agents.value[row]!, working: false } },
      ...(from && from.id !== task.agent ? [{ label: from.name, value: 'From', agent: { ...from, working: false } }] : []),
    ],
  }
})
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <SignalMark v-for="(a, i) in agents" :key="a.id" class="absolute left-0" :agent="a" :index="i" :style="{ top: `${top(i) + 2}px` }" />
    <div class="absolute inset-y-0 right-0 left-[26px]">
      <span
        v-for="l in links"
        :key="l.id"
        class="aobc-link"
        :data-lit="l.lit || undefined"
        :data-up="!l.down || undefined"
        :class="active && 'opacity-35'"
        :style="{ left: `calc(${l.left}% - 8px)`, width: `calc(${l.right - l.left}% + 8px)`, top: `${l.top}px`, height: `${l.height}px`, animationDelay: l.delay }"
      />
      <span
        v-for="b in bars"
        :key="b.task.id"
        class="aobc-bar"
        :class="active && active !== b && 'opacity-35'"
        :style="{ '--c': b.color, 'left': `${b.left}%`, 'width': `${b.width}%`, 'top': `${top(b.row)}px`, 'animationDelay': b.delay }"
      >
        <span class="aobc-bar-label">{{ b.task.label }}</span>
        <span v-if="b.done > 0" class="aobc-bar-done" :style="{ clipPath: `inset(0 ${(1 - b.done) * 100}% 0 0)` }">
          <span class="aobc-bar-label" :class="b.done < 1 && 'aobc-shimmer'">{{ b.task.label }}</span>
        </span>
      </span>
      <span v-if="view.now != null" class="aobc-now" :style="{ left: `${pct(now)}%` }" />
    </div>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-link {
  position: absolute;
  border: solid var(--aobc-idle);
  border-width: 0 0 1.5px 1.5px;
  border-end-start-radius: 6px;
  transition: opacity 0.16s ease;
  animation: aobc-fade 0.2s ease backwards;
}
.aobc-link[data-up] { border-width: 1.5px 0 0 1.5px; border-radius: 6px 0 0; }
.aobc-link[data-lit] { border-color: var(--aobc-blue); }
.aobc-bar {
  position: absolute;
  height: 20px;
  overflow: hidden;
  border-radius: 5px;
  background: var(--aobc-lane);
  font-size: 11px;
  font-weight: 500;
  line-height: 20px;
  color: var(--aobc-dim);
  transition: opacity 0.16s ease;
  animation: aobc-bar 0.36s cubic-bezier(0.32, 0.72, 0, 1) backwards;
}
.aobc-bar-label { display: block; overflow: hidden; padding-inline: 7px; text-overflow: ellipsis; white-space: nowrap; }
.aobc-bar-done { position: absolute; inset: 0; background: color-mix(in srgb, var(--c) 15%, var(--aobc-bg)); color: color-mix(in srgb, var(--c) 78%, var(--aobc-pole)); }
.aobc-now { position: absolute; top: 0; width: 1.5px; height: 77px; margin-left: -0.75px; border-radius: 1px; background: var(--aobc-blue); animation: aobc-fade 0.28s ease 0.5s backwards; }
.aobc-shimmer { mask: linear-gradient(90deg, #000 38%, rgb(0 0 0 / 0.4) 50%, #000 62%) 100% 0 / 250% 100%; animation: aobc-shimmer 2.2s linear infinite; }
@keyframes aobc-bar { from { clip-path: inset(0 100% 0 0 round 5px); } to { clip-path: inset(0 0 0 0 round 5px); } }
@keyframes aobc-shimmer { from { mask-position: 100% 0; } to { mask-position: 0 0; } }
</style>
