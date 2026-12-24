<script lang="ts">
export interface ShellNews {
  kicker: string
  title: string
}

export interface ShellGuideSection {
  title: string
  steps: { label: string, done?: boolean }[]
}

export const DEFAULT_GUIDE: ShellGuideSection[] = [
  { title: 'Set up your workspace', steps: [{ label: 'Name your workspace', done: true }, { label: 'Invite your teammates' }, { label: 'Connect your first app' }] },
  { title: 'Start working', steps: [{ label: 'Start a chat' }, { label: 'Upload a file' }, { label: 'Create a project' }] },
  { title: 'Make it yours', steps: [{ label: 'Pick a theme' }, { label: 'Set your notifications' }] },
]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'
import SetupGuide, { type SetupGroup } from '../../feedback/setup-guide/SetupGuide.vue'

const props = withDefaults(defineProps<{
  news?: ShellNews[]
  guide?: ShellGuideSection[]
}>(), {
  news: () => [{ kicker: 'New in Acme', title: 'Shared folders' }, { kicker: 'New in Acme', title: 'Faster search' }],
  guide: () => DEFAULT_GUIDE,
})

const emit = defineEmits<{
  changelog: []
}>()

const uid = useId()
const dismissed = ref(0)
const stack = computed(() => props.news.slice(dismissed.value))

// Steps are keyed "section-step"; the guide keeps its own state while open and reports back
const done = ref(new Set(props.guide.flatMap((s, i) => s.steps.flatMap((t, j) => (t.done ? [`${i}-${j}`] : [])))))
const total = computed(() => props.guide.reduce((n, s) => n + s.steps.length, 0))
const count = computed(() => done.value.size)
const pct = computed(() => (total.value ? Math.round((count.value / total.value) * 100) : 0))
// Taken when the card opens, so the guide isn't reset by its own changes
const groups = ref<SetupGroup[]>([])
const toGroups = (): SetupGroup[] => props.guide.map((s, i) => ({ id: `${i}`, title: s.title, tasks: s.steps.map((t, j) => ({ id: `${i}-${j}`, label: t.label, done: done.value.has(`${i}-${j}`) })) }))
const onGuideChange = (ids: string[]) => (done.value = new Set(ids))

// The card grows out of the compact one over the news stack: its height follows the content,
// and only animates while it opens or closes
const guideOpen = ref(false)
const view = ref<'compact' | 'full' | 'closing'>('compact')
const morph = ref(false)
const height = ref<number>()
const inner = useTemplateRef<HTMLElement>('inner')
const compactBtn = useTemplateRef<HTMLButtonElement>('compactBtn')
const compactH = ref(70)
let timer: ReturnType<typeof setTimeout> | undefined
let observer: ResizeObserver | undefined

function startMorph() {
  morph.value = true
  clearTimeout(timer)
}
async function openGuide() {
  startMorph()
  groups.value = toGroups()
  guideOpen.value = true
  view.value = 'full'
  await nextTick()
  inner.value?.querySelector<HTMLElement>('[aria-label="Close setup guide"]')?.focus({ preventScroll: true })
  timer = setTimeout(() => (morph.value = false), 480)
}
function closeGuide() {
  startMorph()
  guideOpen.value = false
  view.value = 'closing'
  height.value = compactH.value
  timer = setTimeout(async () => {
    view.value = 'compact'
    morph.value = false
    await nextTick()
    compactBtn.value?.focus({ preventScroll: true })
  }, 420)
}

onMounted(() => {
  observer = new ResizeObserver(() => {
    const h = inner.value?.offsetHeight
    if (!h || view.value === 'closing') return
    if (view.value === 'compact') compactH.value = h
    height.value = h
  })
  if (inner.value) observer.observe(inner.value)
})
onBeforeUnmount(() => {
  observer?.disconnect()
  clearTimeout(timer)
})
</script>

<!-- The cards at the bottom of the sidebar: what's new (a stack) and Getting started -->
<template>
  <div class="flex flex-col gap-2">
    <div v-if="stack.length" class="as-news relative" :class="stack.length > 1 ? 'pt-[30px]' : ''" :inert="guideOpen || undefined">
      <div v-if="stack.length > 1" class="as-card absolute inset-x-2.5 top-0 flex h-12 justify-between rounded-xl px-[9px] pt-[9px] text-(--as-faint)" aria-hidden="true">
        <span class="truncate text-[11.5px]/[15px] font-medium text-(--as-accent)">{{ stack[1]!.kicker }}</span>
        <UIcon name="i-hugeicons-multiplication-sign" class="mt-px size-3" />
      </div>
      <div class="as-card relative rounded-xl px-2.5 pt-2.5">
        <div class="flex h-4 items-center justify-between gap-2">
          <span class="truncate text-[11.5px]/[15px] font-medium text-(--as-accent)">{{ stack[0]!.kicker }}</span>
          <button type="button" class="-mt-0.5 -mr-0.5 grid size-[18px] place-items-center rounded-md text-(--as-faint) hover:bg-(--as-chip) hover:text-(--as-ink)" aria-label="Dismiss" @click="dismissed++">
            <UIcon name="i-hugeicons-multiplication-sign" class="size-3" />
          </button>
        </div>
        <b class="mt-1 block truncate text-[13px]/[18px] font-medium text-(--as-ink)">{{ stack[0]!.title }}</b>
        <button type="button" class="-mx-2.5 mt-2.5 flex h-[34px] w-[calc(100%+20px)] items-center justify-between rounded-b-xl border-t border-(--as-line-soft) px-2.5 text-[12.5px] text-(--as-muted) hover:text-(--as-ink)" @click="emit('changelog')">
          Full changelog
          <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" />
        </button>
      </div>
    </div>

    <div class="relative" :style="{ height: `${compactH}px` }">
      <div
        class="as-guide as-card absolute inset-x-0 bottom-0 z-10 overflow-hidden rounded-xl"
        :data-open="guideOpen || undefined"
        :data-morph="morph || undefined"
        :style="height ? { height: `${height}px` } : undefined"
      >
        <div ref="inner">
          <button
            v-if="view === 'compact'"
            ref="compactBtn"
            type="button"
            class="as-guide-in grid w-full gap-[3px] px-2.5 pt-2.5 pb-[9px] text-left"
            :aria-expanded="false"
            :aria-controls="`${uid}-guide`"
            @click="openGuide"
          >
            <span class="flex items-center justify-between text-[13px]/[18px] font-medium text-(--as-ink)">
              Getting started
              <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5 text-(--as-faint)" />
            </span>
            <span class="text-[12.5px]/[17px] text-(--as-muted)">{{ pct }}% done · <span class="text-(--as-accent)">{{ count ? 'Great start!' : 'Let\'s go' }}</span></span>
            <span class="mt-1.5 h-1 overflow-hidden rounded-xs bg-(--as-tray)">
              <i class="block h-full rounded-xs bg-(--as-accent) transition-[width] duration-600 ease-(--as-ease)" :style="{ width: `${pct}%` }" />
            </span>
          </button>

          <div v-else :id="`${uid}-guide`" :class="view === 'closing' ? 'as-guide-out' : 'as-guide-in'" :inert="view === 'closing' || undefined">
            <!-- The Setup Guide itself, zoomed down to the sidebar -->
            <div class="as-sg-zoom">
              <SetupGuide embedded :minimizable="false" title="Getting started" :groups="groups" :on-close="closeGuide" @change="onGuideChange" />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.as-guide {
  transition: box-shadow 0.2s;
}
.as-guide[data-morph] {
  transition: box-shadow 0.2s, height 0.48s var(--as-ease);
}
.as-guide:not([data-open]):hover {
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.1), 0 2px 6px 0 rgba(0, 0, 0, 0.05);
}
.as-guide[data-open] {
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.1), 0 8px 24px -10px rgba(0, 0, 0, 0.14);
}
:where(.dark, [data-theme="dark"]) .as-guide:not([data-open]):hover {
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14), 0 2px 6px 0 rgba(0, 0, 0, 0.05);
}
:where(.dark, [data-theme="dark"]) .as-guide[data-open] {
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.14), 0 8px 24px -10px rgba(0, 0, 0, 0.14);
}
.as-guide-in {
  animation: as-guide-in 0.36s var(--as-ease);
}
.as-guide-out {
  opacity: 0;
  animation: as-guide-out 0.26s ease;
}
@keyframes as-guide-in {
  from { opacity: 0; transform: translateY(6px); }
}
@keyframes as-guide-out {
  from { opacity: 1; }
}

/* The Setup Guide, sized for the sidebar */
.as-sg-zoom { zoom: 0.86; }
@media (prefers-reduced-motion: reduce) {
  .as-guide, .as-guide * { transition: none !important; animation: none !important; }
}
</style>
