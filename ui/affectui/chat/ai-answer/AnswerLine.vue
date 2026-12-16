<script lang="ts">
function host(href?: string) {
  if (!href) return ''
  try {
    return new URL(href).hostname.replace(/^www\./, '')
  }
  catch {
    return ''
  }
}
</script>

<script setup lang="ts">
import type { AnswerSource, AnswerUnit } from './answer'

defineProps<{
  units: AnswerUnit[]
  /** Units with a lower index are on screen */
  shown: number
  /** Index after which the pulsing dot sits, or -1 */
  cursor: number
  sources: AnswerSource[]
  /** Sources lit by hovering a card */
  lit: number[]
  /** Words fade in out of a blur */
  animate: boolean
}>()
const emit = defineEmits<{ hover: [refs: number[] | null] }>()
</script>

<template>
  <template v-for="u in units" :key="u.i">
    <template v-if="u.i < shown">
      <span v-if="u.type === 'word'" :class="[animate && 'aia-word', u.bold && 'font-medium text-highlighted']">{{ u.text }}</span>
      <UTooltip
        v-else
        :delay-duration="120"
        :content="{ side: 'bottom', align: 'start', sideOffset: 6 }"
        :ui="{ content: 'h-auto max-w-72 flex-col items-stretch gap-0 rounded-xl p-0 text-left select-text divide-y divide-default' }"
      >
        <button
          type="button"
          class="mx-0.5 inline-flex h-5 cursor-pointer items-center gap-1 rounded-md px-1.5 align-[0.1em] text-[11px] leading-none font-medium whitespace-nowrap text-muted ring transition-colors focus-visible:outline-2 focus-visible:outline-primary"
          :class="[animate && 'aia-chip', u.refs.some(r => lit.includes(r)) ? 'bg-accented text-highlighted ring-accented' : 'bg-elevated ring-default hover:bg-accented hover:text-highlighted']"
          :aria-label="`Sources: ${u.refs.map(r => sources[r]?.name).join(', ')}`"
          @mouseenter="emit('hover', u.refs)"
          @mouseleave="emit('hover', null)"
          @focus="emit('hover', u.refs)"
          @blur="emit('hover', null)"
        >
          {{ sources[u.refs[0]!]?.name }}<span v-if="u.refs.length > 1" class="text-dimmed">+{{ u.refs.length - 1 }}</span>
        </button>
        <template #content>
          <component
            :is="sources[r]?.href ? 'a' : 'div'"
            v-for="r in u.refs"
            :key="r"
            :href="sources[r]?.href"
            target="_blank"
            rel="noopener noreferrer"
            class="grid gap-1 px-3 py-2.5 text-[13px]"
            :class="sources[r]?.href && 'transition-colors hover:bg-elevated/60'"
          >
            <span class="flex items-center gap-1.5 text-xs text-muted">
              <UIcon :name="sources[r]?.icon ?? 'i-lucide-file-text'" class="size-3.5" />
              {{ host(sources[r]?.href) || sources[r]?.name }}
              <span class="ml-auto text-dimmed tabular-nums">{{ r + 1 }}</span>
            </span>
            <span class="font-medium text-highlighted">{{ sources[r]?.title }}</span>
            <span v-if="sources[r]?.snippet" class="line-clamp-3 font-normal text-muted">{{ sources[r]?.snippet }}</span>
          </component>
        </template>
      </UTooltip>
    </template>
    <span v-if="u.i === cursor" class="aia-cursor ml-1 inline-block size-1.5 rounded-full bg-(--ui-text-dimmed) align-[0.1em]" aria-hidden="true" />
  </template>
</template>
