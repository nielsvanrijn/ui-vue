<script lang="ts">
export interface ResearchItem {
  id: string
  label: string
  /** Iconify name; without one the row starts with its words */
  icon?: string
  /** An agent runs this place: the pixel mark in place of the icon */
  agent?: boolean
  /** The mark twinkles */
  busy?: boolean
  /** Quiet text on the right */
  meta?: string | number
  /** Gray count on the right */
  badge?: string | number
  /** Keys on the right, e.g. "⌘J" */
  shortcut?: string
  /** A small button on the right; a plus unless it has an icon */
  action?: { label: string, icon?: string, onClick?: () => void }
}

const has = (v: unknown) => v !== undefined && v !== null && v !== ''
/** "⌘⇧N" as its keys, "Ctrl K" split on the space */
export const keys = (shortcut: string) => (/\s|\+/.test(shortcut) ? shortcut.split(/[\s+]+/) : [...shortcut]).filter(Boolean)
</script>

<script setup lang="ts">
import { computed } from 'vue'
import AgentMark from '../../agents/deep-research-progress/AgentMark.vue'

const props = defineProps<{ item: ResearchItem, current?: boolean, folded?: boolean, page?: boolean }>()
const emit = defineEmits<{ pick: [id: string] }>()
defineSlots<{ icon?: (p: { item: ResearchItem }) => unknown }>()

const spoken = computed(() => (props.folded ? [props.item.label, props.item.badge].filter(has).join(', ') : undefined))
</script>

<template>
  <button
    type="button"
    class="rsb-row"
    :data-page="page || undefined"
    :data-action="!!item.action || undefined"
    :aria-current="current ? 'page' : undefined"
    :aria-label="spoken"
    :title="item.label"
    @click="emit('pick', item.id)"
  >
    <span v-if="item.agent || item.icon || $slots.icon" class="rsb-lead">
      <slot name="icon" :item="item">
        <AgentMark v-if="item.agent" :id="item.id" :working="item.busy" color="var(--rsb-agent)" />
        <UIcon v-else-if="item.icon" :name="item.icon" class="size-4" />
      </slot>
    </span>
    <span class="rsb-label rsb-fade">{{ item.label }}</span>
    <span v-if="!item.action && (has(item.badge) || has(item.shortcut) || has(item.meta))" class="rsb-end rsb-fade">
      <span v-if="has(item.badge)" class="rsb-badge">{{ item.badge }}</span>
      <kbd v-else-if="item.shortcut" class="rsb-kbd" dir="ltr"><span v-for="(k, i) in keys(item.shortcut)" :key="i">{{ k }}</span></kbd>
      <template v-else>{{ item.meta }}</template>
    </span>
  </button>
  <button
    v-if="item.action"
    type="button"
    class="rsb-icon rsb-action rsb-fade"
    :inert="folded"
    :aria-label="item.action.label"
    :title="item.action.label"
    @click="item.action.onClick?.()"
  >
    <UIcon :name="item.action.icon ?? 'i-hugeicons-plus-sign'" class="size-4" />
  </button>
</template>
