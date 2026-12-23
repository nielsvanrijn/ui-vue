<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  /** The formatted number, e.g. "€270.82" */
  value: string
}>()

interface Cell { key: number, c: string, old?: string, n: number, down?: boolean }

const isDigit = (c: string) => c >= '0' && c <= '9'
const numberOf = (v: string) => Number.parseFloat(v.replace(/[^\d.-]/g, '')) || 0
// Keyed from the right, so the ones keep their place when the number grows a digit
const split = (v: string): Cell[] => [...v].map((c, i, all) => ({ key: all.length - i, c, n: 0 }))

const cells = ref<Cell[]>(split(props.value))
watch(() => props.value, (v, was) => {
  const down = numberOf(v) < numberOf(was)
  const prev = new Map(cells.value.map(c => [c.key, c]))
  cells.value = split(v).map((cell) => {
    const p = prev.get(cell.key)
    if (p?.c === cell.c) return p
    if (!isDigit(cell.c)) return cell
    return { ...cell, old: p && isDigit(p.c) ? p.c : undefined, n: (p?.n ?? 0) + 1, down }
  })
})
</script>

<!-- Digits roll like an odometer: only the ones that change move, up from below (down when the number drops) -->
<template>
  <span class="agu-roll">
    <span class="sr-only">{{ value }}</span>
    <span class="agu-roll__track" aria-hidden="true">
      <template v-for="ch in cells" :key="ch.key">
        <span v-if="isDigit(ch.c)" class="agu-roll__c" :data-down="ch.down || undefined">
          <span v-if="ch.old" :key="`o${ch.n}`" class="agu-roll__n agu-roll__n--out">{{ ch.old }}</span>
          <span :key="ch.n" class="agu-roll__n" :data-in="ch.n > 0 || undefined">{{ ch.c }}</span>
        </span>
        <span v-else>{{ ch.c }}</span>
      </template>
    </span>
  </span>
</template>

<style>
.agu-roll { display: inline-block; white-space: nowrap; font-variant-numeric: tabular-nums; }
.agu-roll__track { display: inline-flex; }
.agu-roll__c {
  position: relative;
  display: inline-block;
  height: 1lh;
  overflow: hidden;
  mask-image: linear-gradient(transparent, #000 20%, #000 80%, transparent);
}
.agu-roll__n { display: block; }
.agu-roll__n[data-in] { animation: agu-roll-in 600ms cubic-bezier(0.23, 1, 0.32, 1) both; }
.agu-roll__n--out { position: absolute; inset: 0; animation: agu-roll-out 600ms cubic-bezier(0.23, 1, 0.32, 1) both; }
.agu-roll__c[data-down] > [data-in] { animation-name: agu-roll-in-down; }
.agu-roll__c[data-down] > .agu-roll__n--out { animation-name: agu-roll-out-down; }
@keyframes agu-roll-in { from { transform: translateY(100%); opacity: 0; } }
@keyframes agu-roll-out { to { transform: translateY(-100%); opacity: 0; } }
@keyframes agu-roll-in-down { from { transform: translateY(-100%); opacity: 0; } }
@keyframes agu-roll-out-down { to { transform: translateY(100%); opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .agu-roll__n[data-in] { animation: none; }
  .agu-roll__n--out { display: none; }
}
</style>
