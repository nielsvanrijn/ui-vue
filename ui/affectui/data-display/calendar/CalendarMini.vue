<script setup lang="ts">
import { computed } from 'vue'
import { MONTHS, dayKey, monthGrid } from './calendar'

const props = defineProps<{
  year: number
  month: number
  today: string
  /** Highlighted with a soft circle */
  selected?: string
  /** Meetings per day key */
  count: (key: string) => number
  /** Year view: only the month's own days, with a dot under days that have meetings */
  dots?: boolean
}>()
const emit = defineEmits<{ pick: [key: string] }>()

const days = computed(() => {
  const g = monthGrid(props.year, props.month)
  // The side panel keeps six rows so it doesn't jump between months
  if (props.dots || g.length >= 42) return g
  const last = g.at(-1)!
  return [...g, ...Array.from({ length: 42 - g.length }, (_, i) => new Date(last.getFullYear(), last.getMonth(), last.getDate() + i + 1))]
})
const name = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
function aria(d: Date) {
  const n = props.count(dayKey(d))
  return `${name(d)}, ${n ? `${n} meeting${n === 1 ? '' : 's'}` : 'no meetings'}`
}
</script>

<template>
  <div class="grid grid-cols-7 text-center">
    <span v-for="(w, i) in ['M', 'T', 'W', 'T', 'F', 'S', 'S']" :key="i" class="text-[11px]/6 text-dimmed" aria-hidden="true">{{ w }}</span>
    <template v-for="d in days" :key="dayKey(d)">
      <span v-if="dots && d.getMonth() !== month" aria-hidden="true" />
      <button
        v-else
        type="button"
        class="cal-mday relative mx-auto grid h-7 place-items-center rounded-full text-xs tabular-nums"
        :class="[
          d.getMonth() !== month ? 'text-dimmed' : (d.getDay() + 6) % 7 >= 5 ? 'text-muted' : 'text-highlighted',
          dayKey(d) === today && 'cal-today-txt font-medium',
          dayKey(d) === selected && 'bg-elevated',
          dots ? 'w-[26px]' : 'w-7',
        ]"
        :aria-label="aria(d)"
        :aria-current="dayKey(d) === today ? 'date' : undefined"
        @click="emit('pick', dayKey(d))"
      >
        {{ d.getDate() }}
        <span v-if="dots && count(dayKey(d))" class="cal-dot absolute -bottom-0.5 left-1/2 size-[3px] -translate-x-1/2 rounded-full" aria-hidden="true" />
      </button>
    </template>
  </div>
</template>
