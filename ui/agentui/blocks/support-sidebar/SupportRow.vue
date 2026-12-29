<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AgentMark from '../../agents/deep-research-progress/AgentMark.vue'
import { has, presenceOf, type SupportItem, type SupportLabels } from './support'

const props = defineProps<{
  item: SupportItem
  labels: SupportLabels
  current?: boolean
  /** The place you're in is hidden under this row */
  within?: boolean
  folded?: boolean
  child?: boolean
}>()
const emit = defineEmits<{ pick: [id: string] }>()
defineSlots<{ icon?: (p: { item: SupportItem }) => unknown }>()

const presence = computed(() => presenceOf(props.item))
const agent = computed(() => {
  const a = props.item.agent
  return a ? { id: props.item.id, busy: false, ...(a === true ? {} : a) } : undefined
})
const broken = ref(false)
watch(() => props.item.person?.avatar, () => (broken.value = false))

// Dots, presence and what the rail hides are said in words
const spoken = computed(() => {
  const { item, labels } = props
  const said = [presence.value && labels[presence.value], agent.value?.busy && labels.busy, item.dot && labels.unread].filter(Boolean)
  if (!said.length && !props.folded) return undefined
  return [item.label, ...said, item.badge, item.meta].filter(has).join(', ')
})
</script>

<template>
  <button
    type="button"
    class="sps-row"
    :data-child="child || undefined"
    :data-within="within || undefined"
    :aria-current="current ? 'page' : undefined"
    :aria-label="spoken"
    :title="item.label"
    @click="emit('pick', item.id)"
  >
    <span class="sps-lead" :data-wide="!!(item.tile || item.person) || undefined">
      <slot name="icon" :item="item">
        <AgentMark v-if="agent" :id="agent.id" :working="agent.busy" color="var(--sps-agent)" />
        <span v-else-if="item.person" class="sps-person">
          <img v-if="item.person.avatar && !broken" :src="item.person.avatar" alt="" @error="broken = true">
          <span v-else class="sps-letter">{{ item.label.trim()[0] }}</span>
          <i v-if="presence" class="sps-presence" :data-presence="presence" />
        </span>
        <span v-else-if="item.tile" class="sps-tile" :data-solid="!!item.tile.color || undefined" :style="{ background: item.tile.color }">
          <UIcon :name="item.tile.icon" class="size-3" />
        </span>
        <UIcon v-else-if="item.icon" :name="item.icon" class="size-4" />
      </slot>
    </span>
    <span class="sps-label sps-fade">{{ item.label }}</span>
    <span v-if="has(item.badge) || has(item.meta) || item.dot" class="sps-end sps-fade">
      <span v-if="has(item.badge)" class="sps-count" data-badge>{{ item.badge }}</span>
      <span v-else-if="has(item.meta)" class="sps-count">{{ item.meta }}</span>
      <i v-else class="sps-dot" />
    </span>
  </button>
</template>
