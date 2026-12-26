<script lang="ts">
export type IllustrationType = 'box' | 'cloud' | 'credit-card' | 'documents'

const WRAP = {
  'box': { sm: 'h-31.5 w-38', md: 'h-37 w-43', lg: 'h-45.25 w-55' },
  'cloud': { sm: 'h-30 w-38', md: 'h-32 w-43', lg: 'h-40 w-55' },
  'credit-card': { sm: 'h-29.5 w-38', md: 'h-35.75 w-45', lg: 'h-41.75 w-55' },
  'documents': { sm: 'h-30 w-40.25', md: 'h-34.25 w-46.25', lg: 'h-41.5 w-57.5' },
} as const

const ICON = {
  'box': 'i-lucide-cloud-upload',
  'cloud': 'i-lucide-search',
  'credit-card': 'i-lucide-circle-alert',
  'documents': 'i-lucide-cloud-upload',
} as const
</script>

<script setup lang="ts">
import { computed, useId } from 'vue'
import IllustrationBox from './IllustrationBox.vue'
import IllustrationCloud from './IllustrationCloud.vue'
import IllustrationCreditCard from './IllustrationCreditCard.vue'
import IllustrationDocuments from './IllustrationDocuments.vue'

export interface IllustrationProps {
  type: IllustrationType
  /** sm 152px · md 172–185px · lg 220–230px wide */
  size?: 'sm' | 'md' | 'lg'
  /** Iconify name in the floating badge; `false` hides the badge. The default slot overrides it */
  icon?: string | false
  /** Classes on the inline svg */
  svgClass?: unknown
  /** Classes on the badge */
  badgeClass?: unknown
}

const props = withDefaults(defineProps<IllustrationProps>(), { size: 'lg', icon: undefined })
defineSlots<{ default?: () => unknown }>()

const art = { 'box': IllustrationBox, 'cloud': IllustrationCloud, 'credit-card': IllustrationCreditCard, 'documents': IllustrationDocuments }
const u = `uil-${useId()}-`
const iconName = computed(() => (props.icon === undefined ? ICON[props.type] : props.icon))
</script>

<template>
  <div class="uil relative" :class="WRAP[type][size]">
    <component :is="art[type]" :size="size" :u="u" class="size-full" :class="svgClass" />
    <span
      v-if="$slots.default || iconName"
      class="uil-badge absolute z-10 flex items-center justify-center rounded-full text-white backdrop-blur-xs"
      :class="[size === 'sm' ? 'bottom-2 left-13 size-12' : ['left-1/2 size-14 -translate-x-1/2', size === 'md' ? 'bottom-3' : 'bottom-5'], badgeClass]"
    >
      <slot>
        <UIcon v-if="iconName" :name="iconName" :class="size === 'sm' ? 'size-6' : 'size-7'" />
      </slot>
    </span>
  </div>
</template>

<style>
/* Their border-secondary_alt and alpha-black/20 (white in dark mode) */
.uil { --uil-line: rgb(0 0 0 / 0.1); }
.dark .uil { --uil-line: var(--ui-color-neutral-800); }
.uil-badge { background: rgb(0 0 0 / 0.2); }
.dark .uil-badge { background: rgb(255 255 255 / 0.2); }
</style>
