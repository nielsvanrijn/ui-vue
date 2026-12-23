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

// Steps are keyed "section-step"; each one unlocks the next in its section
const done = ref(new Set(props.guide.flatMap((s, i) => s.steps.flatMap((t, j) => (t.done ? [`${i}-${j}`] : [])))))
const total = computed(() => props.guide.reduce((n, s) => n + s.steps.length, 0))
const count = computed(() => done.value.size)
const pct = computed(() => (total.value ? Math.round((count.value / total.value) * 100) : 0))
const sectionDone = (i: number) => props.guide[i]!.steps.length > 0 && props.guide[i]!.steps.every((_, j) => done.value.has(`${i}-${j}`))
const unlocked = (i: number, j: number) => j === 0 || done.value.has(`${i}-${j}`) || done.value.has(`${i}-${j - 1}`)
function toggle(i: number, j: number) {
  const next = new Set(done.value)
  const key = `${i}-${j}`
  if (next.has(key)) next.delete(key)
  else next.add(key)
  done.value = next
}
const section = ref(Math.max(0, props.guide.findIndex((_, i) => !sectionDone(i))))

// The card grows out of the compact one over the news stack: its height follows the content,
// and only animates while it opens or closes
const guideOpen = ref(false)
const view = ref<'compact' | 'full' | 'closing'>('compact')
const morph = ref(false)
const height = ref<number>()
const inner = useTemplateRef<HTMLElement>('inner')
const compactBtn = useTemplateRef<HTMLButtonElement>('compactBtn')
const closeBtn = useTemplateRef<HTMLButtonElement>('closeBtn')
const compactH = ref(70)
let timer: ReturnType<typeof setTimeout> | undefined
let observer: ResizeObserver | undefined

function startMorph() {
  morph.value = true
  clearTimeout(timer)
}
async function openGuide() {
  startMorph()
  guideOpen.value = true
  view.value = 'full'
  await nextTick()
  closeBtn.value?.focus({ preventScroll: true })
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
    <div v-if="stack.length" class="relative" :class="stack.length > 1 ? 'pt-[30px]' : ''" :inert="guideOpen || undefined">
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

          <section v-else :id="`${uid}-guide`" class="as-sg pt-2.5 pr-1 pb-[3px] pl-[3px]" :class="view === 'closing' ? 'as-guide-out' : 'as-guide-in'" aria-label="Getting started" :inert="view === 'closing' || undefined">
            <!-- The Setup Guide's own metrics, zoomed down to the sidebar -->
            <div class="as-sg-zoom text-[13px]/5">
              <header class="flex items-start justify-between gap-2 pt-3 pr-2.5 pl-[13px]">
                <h3 class="mt-0.5 truncate text-[15px]/6 font-medium text-(--as-strong)">
                  Getting started
                </h3>
                <button ref="closeBtn" type="button" class="as-sg-btn grid size-7 shrink-0 place-items-center rounded-md" aria-label="Close setup guide" @click="closeGuide">
                  <svg viewBox="0 0 16 16" class="size-4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" aria-hidden="true">
                    <path d="m4 4 8 8M12 4l-8 8" />
                  </svg>
                </button>
              </header>
              <div class="flex items-center gap-2.5 pt-2 pr-4 pb-3 pl-[13px]">
                <span role="progressbar" aria-label="Getting started progress" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pct" class="as-sg-track relative h-1 flex-1 overflow-hidden rounded-sm">
                  <span class="as-sg-fill absolute inset-0 origin-left rounded-sm" :style="{ transform: `scaleX(${total ? count / total : 0})` }" />
                </span>
                <span class="as-sg-muted text-xs tabular-nums" aria-hidden="true">{{ count }}/{{ total }}</span>
              </div>
              <div class="as-sg-line flex flex-col gap-0.5 p-1">
                <div v-for="(s, i) in guide" :key="s.title" class="as-sg-group rounded-lg" :data-open="section === i || undefined">
                  <button
                    :id="`${uid}-${i}-head`"
                    type="button"
                    class="as-sg-head flex w-full items-center justify-between gap-2 rounded-lg py-2 pr-2 pl-3 text-left"
                    :aria-expanded="section === i"
                    :aria-controls="`${uid}-${i}`"
                    @click="section = section === i ? -1 : i"
                  >
                    <span class="as-sg-title relative truncate font-medium" :data-done="sectionDone(i) || undefined">{{ s.title }}</span>
                    <svg viewBox="0 0 16 16" class="as-sg-chev as-sg-icon size-4 shrink-0" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="m4.5 6.25 3.5 3.5 3.5-3.5" />
                    </svg>
                  </button>
                  <div :id="`${uid}-${i}`" role="region" :aria-labelledby="`${uid}-${i}-head`" class="as-sg-fold grid" :data-open="section === i || undefined" :inert="section !== i || undefined">
                    <ul class="min-h-0 overflow-hidden px-1">
                      <li v-for="(step, j) in s.steps" :key="step.label" :class="j === s.steps.length - 1 && 'pb-1.5'">
                        <button
                          type="button"
                          class="as-sg-task flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left"
                          :aria-pressed="done.has(`${i}-${j}`)"
                          :disabled="!unlocked(i, j)"
                          @click="toggle(i, j)"
                        >
                          <span class="as-sg-check grid size-4 shrink-0 place-items-center rounded-full" :data-state="done.has(`${i}-${j}`) ? 'done' : unlocked(i, j) ? 'open' : 'locked'" aria-hidden="true">
                            <svg v-if="done.has(`${i}-${j}`)" viewBox="0 0 16 16" class="as-sg-pop size-4">
                              <circle cx="8" cy="8" r="7" fill="currentColor" />
                              <path d="m5.2 8.2 1.9 1.9 3.7-3.9" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" />
                            </svg>
                            <svg v-else-if="!unlocked(i, j)" viewBox="0 0 16 16" class="size-4">
                              <circle cx="8" cy="8" r="6.5" fill="none" stroke="currentColor" stroke-width="1.1" stroke-dasharray="2 2" />
                            </svg>
                          </span>
                          <span class="as-sg-label truncate" :data-done="done.has(`${i}-${j}`) || undefined">{{ step.label }}</span>
                        </button>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </section>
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

/* The setup guide inside the card (the Setup Guide component's clean look, sized for the sidebar) */
.as-sg {
  --as-sg-icon: rgba(0, 0, 0, 0.447);
  --as-sg-circle: rgba(0, 0, 0, 0.2);
  --as-sg-track: rgba(0, 0, 0, 0.06);
  --as-sg-fill: rgba(0, 96, 226, 0.765);
  --as-sg-layer: rgba(0, 0, 0, 0.024);
  --as-sg-hover: rgba(0, 0, 0, 0.03);
  color: var(--as-ink);
}
:where(.dark, [data-theme="dark"]) .as-sg {
  --as-sg-icon: rgba(255, 255, 255, 0.5);
  --as-sg-circle: rgba(255, 255, 255, 0.26);
  --as-sg-track: rgba(255, 255, 255, 0.08);
  --as-sg-fill: rgb(79, 176, 254);
  --as-sg-layer: rgba(255, 255, 255, 0.03);
  --as-sg-hover: rgba(255, 255, 255, 0.04);
}
.as-sg-zoom { zoom: 0.86; }
.as-sg-muted { color: var(--as-muted); }
.as-sg-icon { color: var(--as-sg-icon); }
.as-sg-line { border-top: 1px solid var(--as-line); }
.as-sg-btn { color: var(--as-sg-icon); transition: background-color 0.1s, color 0.1s; }
.as-sg-btn:hover { background: var(--as-sg-hover); color: var(--as-ink); }
.as-sg-track { background: var(--as-sg-track); }
.as-sg-fill { background: var(--as-sg-fill); transition: transform 0.7s var(--as-ease); }
.as-sg-group { transition: background-color 0.2s; }
.as-sg-group[data-open] { background: var(--as-sg-layer); }
.as-sg-head { transition: background-color 0.1s; }
.as-sg-group:not([data-open]) .as-sg-head:hover { background: var(--as-sg-hover); }
.as-sg-title { color: var(--as-strong); transition: color 0.3s; }
.as-sg-title[data-done] { color: var(--as-muted); text-decoration: line-through; }
.as-sg-chev { transition: transform 0.32s var(--as-ease); }
.as-sg-group[data-open] .as-sg-chev { transform: rotate(180deg); }
.as-sg-fold { grid-template-rows: 0fr; transition: grid-template-rows 0.38s var(--as-ease); }
.as-sg-fold[data-open] { grid-template-rows: 1fr; }
.as-sg-task {
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 0.26s, transform 0.32s var(--as-ease), background-color 0.1s;
}
.as-sg-fold[data-open] .as-sg-task { opacity: 1; transform: none; transition-delay: 0.08s, 0.08s, 0s; }
.as-sg-task:not(:disabled):hover { background: var(--as-sg-hover); }
.as-sg-label { color: var(--as-ink); transition: color 0.26s; }
.as-sg-task:disabled .as-sg-label, .as-sg-label[data-done] { color: var(--as-muted); }
.as-sg-label[data-done] { text-decoration: line-through; }
.as-sg-check { transition: box-shadow 0.16s; }
.as-sg-check[data-state="open"] { box-shadow: inset 0 0 0 1px var(--as-sg-circle); }
.as-sg-task:not(:disabled):hover .as-sg-check[data-state="open"] { box-shadow: inset 0 0 0 1px var(--as-sg-fill); }
.as-sg-check[data-state="locked"] { color: var(--as-faint); }
.as-sg-check[data-state="done"] { color: var(--as-sg-fill); }
.as-sg-pop { animation: as-sg-pop 0.42s var(--as-ease); }
@keyframes as-sg-pop {
  from { transform: scale(0.5); opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .as-guide, .as-guide * { transition: none !important; animation: none !important; }
}
</style>
