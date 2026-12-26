<script lang="ts">
type Color = 'brand' | 'gray' | 'success' | 'warning' | 'error'

// Full class strings per colour so Tailwind sees them
const light: Record<Color, { root: string, addon: string, icon: string }> = {
  brand: { root: 'bg-(--uui-brand-50) text-(--uui-brand-700) ring-(--uui-brand-200) hover:bg-(--uui-brand-100)', addon: 'ring-(--uui-brand-200)', icon: 'text-(--uui-brand-500)' },
  gray: { root: 'bg-(--uui-neutral-50) text-(--uui-neutral-700) ring-(--uui-neutral-200) hover:bg-(--uui-neutral-100)', addon: 'ring-(--uui-neutral-200)', icon: 'text-(--uui-neutral-500)' },
  error: { root: 'bg-(--uui-red-50) text-(--uui-red-700) ring-(--uui-red-200) hover:bg-(--uui-red-100)', addon: 'ring-(--uui-red-200)', icon: 'text-(--uui-red-500)' },
  warning: { root: 'bg-(--uui-yellow-50) text-(--uui-yellow-700) ring-(--uui-yellow-200) hover:bg-(--uui-yellow-100)', addon: 'ring-(--uui-yellow-200)', icon: 'text-(--uui-yellow-500)' },
  success: { root: 'bg-(--uui-green-50) text-(--uui-green-700) ring-(--uui-green-200) hover:bg-(--uui-green-100)', addon: 'ring-(--uui-green-200)', icon: 'text-(--uui-green-500)' },
}
const dots: Record<Color, string> = {
  brand: 'bg-(--uui-brand-500) outline-(--uui-brand-100)',
  gray: 'bg-(--uui-neutral-500) outline-(--uui-neutral-100)',
  error: 'bg-(--uui-red-500) outline-(--uui-red-100)',
  warning: 'bg-(--uui-yellow-500) outline-(--uui-yellow-100)',
  success: 'bg-(--uui-green-500) outline-(--uui-green-100)',
}
</script>

<script setup lang="ts">
import { computed, useSlots } from 'vue'

export interface BadgeGroupProps {
  /** Text of the small pill at the start (leading) or end (trailing) */
  addonText: string
  size?: 'md' | 'lg'
  /** In `light` it tints the whole group; in `modern` only the status dot */
  color?: Color
  /** `light` is a tinted pill, `modern` a white shadowed group with a status dot */
  theme?: 'light' | 'modern'
  align?: 'leading' | 'trailing'
  /** Iconify name at the end; `false` hides it. The `trailing` slot overrides it */
  trailingIcon?: string | false
}

const props = withDefaults(defineProps<BadgeGroupProps>(), {
  size: 'md',
  color: 'brand',
  theme: 'light',
  align: 'leading',
  trailingIcon: 'i-lucide-arrow-right',
})
defineSlots<{ default?: () => unknown, trailing?: () => unknown }>()
const slots = useSlots()

const hasText = computed(() => !!slots.default)
const hasIcon = computed(() => !!slots.trailing || !!props.trailingIcon)
const modern = computed(() => props.theme === 'modern')

const rootClass = computed(() => {
  const md = props.size === 'md'
  const text = md ? 'text-xs/4.5' : 'text-sm'
  const pad = props.align === 'leading'
    ? ['py-1 pl-1', hasText.value || hasIcon.value ? 'pr-2' : 'pr-1']
    : ['py-1 pr-1', modern.value && md ? 'pl-2.5' : 'pl-3']
  const look = modern.value
    ? 'rounded-[10px] bg-default text-toned shadow-xs ring-accented hover:bg-muted'
    : ['rounded-full', light[props.color].root]
  return ['inline-flex w-max max-w-full cursor-pointer items-center font-medium ring-1 ring-inset transition duration-100 ease-linear', text, pad, look]
})

const addonClass = computed(() => {
  const md = props.size === 'md'
  let pad: string
  if (props.align === 'leading') {
    pad = modern.value ? (md ? 'gap-1 px-1.5' : 'gap-1.5 px-2') : (md ? 'px-2' : 'px-2.5')
    pad += hasText.value ? ' mr-2' : ''
  }
  else {
    pad = modern.value || md ? 'pr-1.5 pl-2' : 'pr-2 pl-2.5'
    pad += hasText.value ? ' ml-2' : ''
  }
  const look = modern.value
    ? 'rounded-md bg-default shadow-xs ring-accented'
    : ['rounded-full bg-default text-current', light[props.color].addon]
  return ['inline-flex shrink-0 items-center py-0.5 whitespace-nowrap ring-1 ring-inset', pad, look]
})

const dotClass = computed(() => [
  'inline-block size-2 shrink-0 rounded-full outline-3 -outline-offset-1',
  props.align === 'trailing' && (props.size === 'md' ? 'mr-1.5' : 'mr-2'),
  dots[props.color],
])

const iconClass = computed(() => [
  'shrink-0',
  props.align === 'leading' ? 'ml-1 size-4' : `${props.size === 'md' ? 'ml-0.5' : 'ml-1'} size-3 ubg-icon-bold`,
  modern.value ? 'text-(--uui-neutral-500)' : light[props.color].icon,
])
</script>

<template>
  <div :class="rootClass">
    <template v-if="align === 'trailing'">
      <span v-if="modern" :class="dotClass" />
      <slot />
      <span :class="addonClass">
        {{ addonText }}
        <slot name="trailing">
          <UIcon v-if="trailingIcon" :name="trailingIcon" :class="iconClass" />
        </slot>
      </span>
    </template>
    <template v-else>
      <span :class="addonClass">
        <span v-if="modern" :class="dotClass" />
        {{ addonText }}
      </span>
      <slot />
      <slot name="trailing">
        <UIcon v-if="trailingIcon" :name="trailingIcon" :class="iconClass" />
      </slot>
    </template>
  </div>
</template>

<style>
.ubg-icon-bold { --icon-stroke: 3; }
</style>
