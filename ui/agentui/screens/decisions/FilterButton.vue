<script setup lang="ts">
import { computed } from 'vue'
import FilterMenu, { type FilterGroup, type FilterValue } from '../../inputs/filter-menu/FilterMenu.vue'

// The screens' Filter button and its menu; an × in it clears what is picked
const props = defineProps<{
  groups: FilterGroup[]
  /** On a grey chip, 32px high, in place of the small raised button */
  flat?: boolean
}>()
const value = defineModel<FilterValue>({ required: true })

const count = computed(() => Object.values(value.value).reduce((n, v) => n + v.length, 0))
</script>

<template>
  <span class="flb relative inline-flex shrink-0" :data-flat="flat || undefined">
    <UPopover
      :content="{ align: 'end', sideOffset: 6, collisionPadding: 8 }"
      :ui="{ content: 'as-vars flb-pop bg-transparent shadow-none ring-0 data-[state=open]:animate-none data-[state=closed]:animate-none' }"
    >
      <button type="button" class="flb-btn" :aria-label="count ? `Filter, ${count} picked` : 'Filter'" aria-haspopup="dialog">
        <UIcon name="i-hugeicons-filter" class="size-[15px] shrink-0 text-(--as-muted)" />Filter
        <UIcon name="i-hugeicons-arrow-down-01" class="size-[13px] shrink-0 text-(--as-muted)" :class="count && 'invisible'" />
      </button>
      <template #content>
        <FilterMenu v-model="value" class="flb-menu" :groups="props.groups" :default-open="props.groups.map(g => g.id)" title="Filter" :hints="false" />
      </template>
    </UPopover>
    <button v-if="count" type="button" class="flb-x" aria-label="Clear the filter" title="Clear the filter" @click="value = {}">
      <UIcon name="i-hugeicons-cancel-01" class="size-3" />
    </button>
  </span>
</template>

<style>
.flb-btn { display: flex; align-items: center; gap: 7px; height: 28px; padding: 0 10px; border-radius: 6px; background: var(--as-card); box-shadow: var(--as-shadow-card); color: var(--as-text); font-size: 13px; cursor: pointer; transition: color 140ms, background-color 140ms; }
.flb-btn:is(:hover, [data-state="open"]) { color: var(--as-ink); }
.flb[data-flat] .flb-btn { height: 32px; background: var(--as-chip); box-shadow: none; }
.flb[data-flat] .flb-btn:is(:hover, [data-state="open"]) { background: var(--as-chip-hover); }
.flb-x { position: absolute; inset-block: 0; inset-inline-end: 4px; display: grid; place-items: center; width: 24px; border-radius: 5px; color: var(--as-muted); cursor: pointer; }
.flb-x:hover { color: var(--as-ink); }
:is(.flb-btn, .flb-x):focus-visible { outline: 2px solid var(--as-focus); outline-offset: 1px; }
.flb-pop { transform-origin: var(--reka-popover-content-transform-origin); }
.flb-pop[data-state="open"] { animation: flb-in 220ms cubic-bezier(0.22, 1, 0.36, 1); }
@keyframes flb-in { from { opacity: 0; transform: translateY(-4px) scale(0.98); } }
.fmc.flb-menu { position: relative; width: 240px; max-height: var(--reka-popover-content-available-height); padding: 0; border-radius: 12px; overflow-y: auto; box-shadow: var(--as-shadow-card), 0 12px 32px -8px rgba(0, 0, 0, 0.28); }
.flb-menu .fmc__head { padding: 6px 6px 6px 14px; }
.flb-menu .fmc__title { font-size: 13px; line-height: 20px; }
.flb-menu .fmc__chips { padding-inline: 14px; }
.flb-menu .fmc__group-head { height: 28px; }
.flb-menu .fmc__option { height: 26px; }
@media (hover: none) and (pointer: coarse) {
  .flb .flb-btn, .flb[data-flat] .flb-btn { height: 44px; }
  .flb-x { width: 32px; }
  .flb-menu :is(.fmc__group-head, .fmc__option) { height: 44px; }
}
@media (prefers-reduced-motion: reduce) {
  .flb-pop[data-state="open"] { animation: none; }
}
</style>
