<script setup lang="ts">
import { computed } from 'vue'
import SignalMark from './SignalMark.vue'
import SignalTip from './SignalTip.vue'
import { usePoint } from './signals'
import type { CrewView, Tip } from './signals'

const props = defineProps<{ view: CrewView }>()
const ROW = 29
const MID = 38

const crew = computed(() => props.view.agents.slice(0, 3).map((a, i, all) => ({
  ...a,
  state: a.state ?? 'queued',
  working: a.state === 'working',
  y: MID + (i - (all.length - 1) / 2) * ROW,
})))
const busy = computed(() => crew.value.some(a => a.working))
function link(y: number) {
  if (y === MID) return `M10 ${MID}H30`
  const r = 5
  const s = y < MID ? -1 : 1
  return `M10 ${MID}H15Q18 ${MID} 18 ${MID + s * 3}V${y - s * r}Q18 ${y} ${18 + r} ${y}H30`
}

const { at, on } = usePoint()
const active = computed(() => (at.value ? crew.value.find(a => Math.abs(a.y - at.value!.y) <= ROW / 2) : undefined))
const STATE = { queued: 'Queued', working: 'Working', done: 'Done' }
const tip = computed<Tip | null>(() => (at.value && active.value
  ? {
      x: at.value.x,
      width: at.value.width,
      title: active.value.name,
      value: STATE[active.value.state],
      rows: active.value.details?.length ? active.value.details.slice(0, 3) : [{ label: 'Task', value: active.value.time ?? '–' }],
    }
  : null))
</script>

<template>
  <div class="absolute inset-0" v-on="on">
    <SignalMark class="absolute top-[30px] left-0" :agent="{ ...view.lead, working: view.lead.working ?? busy }" :index="1" />
    <svg class="aobc-links" width="38" height="76" viewBox="0 0 38 76" fill="none" stroke-width="1.5">
      <path v-for="(a, i) in crew" :key="a.id" class="aobc-draw" pathLength="1" :d="link(a.y)" :stroke="a.state === 'queued' ? 'var(--aobc-idle)' : 'var(--aobc-blue)'" :style="{ animationDelay: `${100 + i * 60}ms` }" />
      <circle v-for="a in crew" :key="`${a.id}-end`" cx="33" :cy="a.y" r="2.75" :stroke="a.state === 'queued' ? 'var(--aobc-idle)' : 'var(--aobc-blue)'" />
      <circle cx="7" :cy="MID" r="2.75" stroke="var(--aobc-blue)" />
    </svg>
    <ul class="absolute inset-y-0 right-0 left-[65px]">
      <li
        v-for="(a, i) in crew"
        :key="a.id"
        class="aobc-crew"
        :class="active && active !== a && 'opacity-35'"
        :style="{ top: `${a.y - ROW / 2}px`, animationDelay: `${200 + i * 60}ms` }"
        :data-state="a.state"
      >
        <SignalMark :agent="a" :index="i" />
        <span class="min-w-0 truncate">{{ a.task }}</span>
        <span class="ms-auto flex shrink-0 items-center gap-1 ps-2 text-(--aobc-dim) tabular-nums">
          <UIcon v-if="a.state === 'done'" name="i-lucide-check" class="size-3" />
          {{ a.state === 'working' ? a.time ?? 'Working' : STATE[a.state] }}
        </span>
      </li>
    </ul>
    <SignalTip :tip="tip" />
  </div>
</template>

<style>
.aobc-links { position: absolute; top: 0; left: 21px; }
.aobc-draw { stroke-dasharray: 1; animation: aobc-draw 0.32s cubic-bezier(0.32, 0.72, 0, 1) backwards; }
.aobc-crew {
  position: absolute;
  inset-inline: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 29px;
  font-size: 12px;
  line-height: 16px;
  color: var(--aobc-fg);
  transition: opacity 0.16s ease;
  animation: aobc-in 0.28s cubic-bezier(0.32, 0.72, 0, 1) backwards;
}
.aobc-crew[data-state="queued"] { color: var(--aobc-dim); }
.aobc-crew[data-state="queued"] .pxmk { color: var(--aobc-idle) !important; }
@keyframes aobc-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@keyframes aobc-in { from { opacity: 0; translate: 0 5px; } }
</style>
