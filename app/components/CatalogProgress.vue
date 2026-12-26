<script setup lang="ts">
import Badge, { type BadgeTone } from '../../ui/agentui/data-display/badge/Badge.vue'
import GridBackground from '../../ui/agentui/motion/grid-background/GridBackground.vue'
import NumberTicker from '../../ui/agentui/motion/number-ticker/NumberTicker.vue'
import ShimmerText from '../../ui/agentui/motion/shimmer-loader/ShimmerText.vue'

const props = defineProps<{ progress: CatalogProgress }>()
const sections = computed(() => props.progress.sections)
const all = computed(() => props.progress.all)

const LOOK: Record<string, { icon: string, color: string }> = {
  Components: { icon: 'i-lucide-component', color: 'bg-blue-500' },
  Foundations: { icon: 'i-lucide-layers', color: 'bg-violet-500' },
  Assets: { icon: 'i-lucide-image', color: 'bg-amber-500' },
  Blocks: { icon: 'i-lucide-layout-template', color: 'bg-violet-500' },
  Illustrations: { icon: 'i-lucide-shapes', color: 'bg-pink-500' },
  Motion: { icon: 'i-lucide-sparkles', color: 'bg-amber-500' },
  Screens: { icon: 'i-lucide-monitor', color: 'bg-emerald-500' },
}
const look = (name: string) => LOOK[name] ?? { icon: 'i-lucide-box', color: 'bg-inverted' }
const TONE: Record<string, BadgeTone> = { high: 'warning', medium: 'info', low: 'neutral' }

const percent: Intl.NumberFormatOptions = { style: 'percent', maximumFractionDigits: 0 }
const built = (s: { done: number, partial: number }) => s.done + s.partial
</script>

<template>
  <section aria-labelledby="cpg-title" class="mt-8">
    <GridBackground class="cpg-panel rounded-2xl" :size="32" :speed="4" :fade="90">
      <div class="grid gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-12">
        <div class="min-w-0">
          <Badge :tone="all.open ? 'info' : 'success'" :live="all.open > 0" size="md">
            {{ all.open ? 'Rebuilding' : 'Complete' }}
          </Badge>
          <h2 id="cpg-title" class="mt-4 text-sm font-medium text-muted">
            Catalogue rebuilt
          </h2>
          <div class="mt-1 text-[56px]/none font-semibold tracking-[-0.04em] text-highlighted sm:text-[64px]/none">
            <NumberTicker :value="all.share" :format="percent" locale="en-US" :duration="1400" />
          </div>
          <p class="mt-3 text-sm text-muted">
            <span class="font-medium text-default">{{ built(all) }}</span> of {{ all.planned }} items
            <template v-if="all.open">
              · {{ all.open }} to go
            </template>
          </p>

          <div class="mt-5 flex h-2 gap-0.5" aria-hidden="true">
            <div
              v-for="(s, i) in sections"
              :key="s.name"
              class="cpg-track relative overflow-hidden rounded-full"
              :style="{ flexGrow: s.planned }"
            >
              <div class="cpg-fill absolute inset-y-0 left-0 rounded-full" :class="look(s.name).color" :style="{ width: `${s.share * 100}%`, animationDelay: `${i * 90}ms` }" />
            </div>
          </div>

          <p v-if="all.next" class="mt-5 truncate text-[13px]">
            <ShimmerText :duration="2.6">
              Up next: {{ all.next.name }} · {{ all.next.size }}
            </ShimmerText>
          </p>
        </div>

        <ul class="grid gap-4 sm:gap-3">
          <li
            v-for="(s, i) in sections"
            :key="s.name"
            class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[11rem_minmax(0,1fr)_6rem]"
          >
            <div class="flex min-w-0 items-center gap-2">
              <span class="grid size-7 shrink-0 place-items-center rounded-lg ring ring-default bg-default">
                <UIcon :name="look(s.name).icon" class="size-3.5 text-muted" />
              </span>
              <span class="truncate text-sm font-medium text-highlighted">{{ s.name }}</span>
              <Badge :tone="TONE[s.priority] ?? 'neutral'" class="shrink-0">
                {{ s.priority }}
              </Badge>
            </div>
            <div class="cpg-track relative col-span-2 h-1.5 overflow-hidden rounded-full sm:col-span-1 sm:row-start-1 sm:col-start-2" role="progressbar" :aria-label="`${s.name} rebuilt`" :aria-valuenow="Math.round(s.share * 100)" aria-valuemin="0" aria-valuemax="100">
              <div class="cpg-fill absolute inset-y-0 left-0 rounded-full" :class="look(s.name).color" :style="{ width: `${s.share * 100}%`, animationDelay: `${200 + i * 90}ms` }" />
            </div>
            <div class="row-start-1 col-start-2 flex items-center justify-end gap-1.5 whitespace-nowrap text-[13px] tabular-nums sm:col-start-3">
              <span class="font-medium text-highlighted"><NumberTicker :value="built(s)" locale="en-US" :delay="200 + i * 90" /></span>
              <span class="text-dimmed">/ {{ s.planned }}</span>
              <UIcon v-if="s.share === 1" name="i-lucide-circle-check" class="size-3.5 text-success" />
            </div>
          </li>
        </ul>
      </div>
    </GridBackground>
  </section>
</template>

<style>
.cpg-panel {
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-border), 0 1px 2px rgba(0, 0, 0, 0.04);
}
.dark .cpg-panel {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}
.cpg-track { background: var(--ui-bg-accented); }
.cpg-fill {
  transform-origin: left;
  animation: cpg-grow 1.1s cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes cpg-grow {
  from { transform: scaleX(0); }
}
@media (prefers-reduced-motion: reduce) {
  .cpg-fill { animation: none; }
}
</style>
