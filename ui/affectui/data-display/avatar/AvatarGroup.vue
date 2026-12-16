<script lang="ts">
import { Comment, Fragment, Text, type VNode } from 'vue'

/** The slot's elements, with v-for fragments opened up and text and comments left out */
function elements(nodes: VNode[] | undefined): VNode[] {
  return (nodes ?? []).flatMap((node) => {
    if (node.type === Fragment) return elements(Array.isArray(node.children) ? node.children as VNode[] : [])
    return node.type === Comment || node.type === Text ? [] : [node]
  })
}
</script>

<script setup lang="ts">
import { computed, provide, toRef } from 'vue'
import Avatar from './Avatar.vue'
import { avatarGroupKey, sizeOf, type AvatarSize } from './avatar'

export interface AvatarGroupProps {
  /** How many avatars show before the rest becomes +N */
  max?: number
  /** The size of every avatar in the group and of the +N */
  size?: AvatarSize
  /** How many there are in all, when you pass only the first few – +N counts from it */
  total?: number
}

const props = withDefaults(defineProps<AvatarGroupProps>(), {
  max: 4,
  size: 32,
})
const slots = defineSlots<{ default?: () => VNode[] }>()

const scale = computed(() => sizeOf(props.size))
provide(avatarGroupKey, toRef(() => scale.value))

const limit = computed(() => Math.max(1, Math.floor(Number.isFinite(props.max) ? props.max : 4)))

// Re-read on every render, like the slot itself
function layout() {
  const items = elements(slots.default?.())
  const all = Math.max(items.length, Math.floor(props.total !== undefined && Number.isFinite(props.total) ? props.total : 0))
  const shown = items.slice(0, limit.value)
  const more = all - shown.length
  const lastProps = (shown[shown.length - 1]?.type === Avatar ? shown[shown.length - 1]!.props : null) as Record<string, unknown> | null
  const last = lastProps?.shape ?? (lastProps?.kind === 'agent' ? 'square' : 'circle')
  return { shown, more, last }
}
</script>

<template>
  <div role="group" class="avt-group" :data-size="scale">
    <template v-for="l in [layout()]" :key="0">
      <component :is="node" v-for="(node, i) in l.shown" :key="node.key ?? i" />
      <span
        v-if="l.more > 0"
        class="avt-more"
        :data-shape="l.last"
        role="img"
        :aria-label="`${new Intl.NumberFormat().format(l.more)} more`"
      >{{ l.more > 99 ? '99+' : `+${l.more}` }}</span>
    </template>
  </div>
</template>
