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
  /** Element the source preview stays inside */
  boundary?: HTMLElement
}>()
const emit = defineEmits<{ hover: [refs: number[] | null] }>()
</script>

<template>
  <template v-for="u in units" :key="u.i">
    <template v-if="u.i < shown">
      <!-- The caret rides inside the newest unit, so it fades in with it -->
      <span v-if="u.type === 'word'" :class="[animate && 'aia-word', u.bold && 'font-medium text-(--aia-strong)']">{{ u.text }}<span v-if="u.i === cursor" class="aia-caret" aria-hidden="true" /></span>
      <span v-else :class="animate && 'aia-word'"><UTooltip
        :delay-duration="120"
        :content="{ side: 'bottom', align: 'center', sideOffset: 6, collisionBoundary: boundary, collisionPadding: 8 }"
        :ui="{ content: 'aia-pop h-auto w-[300px] flex-col items-stretch gap-0.5 p-1 text-left select-text' }"
      >
        <button
          type="button"
          class="aia-cite"
          :class="[animate && 'aia-chip', u.refs.some(r => lit.includes(r)) && 'aia-cite-lit']"
          :aria-label="`Sources: ${u.refs.map(r => sources[r]?.title).join(', ')}`"
          @mouseenter="emit('hover', u.refs)"
          @mouseleave="emit('hover', null)"
          @focus="emit('hover', u.refs)"
          @blur="emit('hover', null)"
        >
          {{ sources[u.refs[0]!]?.name }}<span v-if="u.refs.length > 1" class="opacity-70">+{{ u.refs.length - 1 }}</span>
        </button>
        <template #content>
          <component
            :is="sources[r]?.href ? 'a' : 'div'"
            v-for="r in u.refs"
            :key="r"
            :href="sources[r]?.href"
            target="_blank"
            rel="noopener noreferrer"
            class="aia-pop-item grid gap-0.5 rounded-md px-2.5 pt-2 pb-[9px] text-[13px]/5"
          >
            <span class="flex items-center gap-1.5 text-xs/4 text-(--aia-muted)">
              <span class="aia-fav"><UIcon :name="sources[r]?.icon ?? 'i-lucide-file-text'" class="size-[10.5px]" /></span>
              <span class="min-w-0 flex-1 truncate">{{ host(sources[r]?.href) || sources[r]?.name }}</span>
              <span class="text-[10px]/4 font-medium tracking-[0.5px] text-(--aia-dim) tabular-nums">{{ r + 1 }}</span>
            </span>
            <span class="font-medium text-(--aia-strong)">{{ sources[r]?.title }}</span>
            <span v-if="u.refs.length === 1 && sources[r]?.snippet" class="line-clamp-3 text-xs/4 text-(--aia-muted)">{{ sources[r]?.snippet }}</span>
          </component>
        </template>
      </UTooltip><span v-if="u.i === cursor" class="aia-caret" aria-hidden="true" /></span>
    </template>
  </template>
</template>
