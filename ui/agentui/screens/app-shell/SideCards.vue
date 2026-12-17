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
import { computed, ref } from 'vue'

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

const dismissed = ref(0)
const stack = computed(() => props.news.slice(dismissed.value))

const steps = computed(() => props.guide.flatMap(s => s.steps))
const done = computed(() => steps.value.filter(s => s.done).length)
const pct = computed(() => (steps.value.length ? Math.round((done.value / steps.value.length) * 100) : 0))
const guideOpen = ref(false)
const guideHidden = ref(false)
const section = ref(0)
</script>

<!-- The cards at the bottom of the sidebar: what's new (a stack) and Getting started -->
<template>
  <div class="flex flex-col gap-2">
    <div v-if="stack.length && !guideOpen" class="relative" :class="stack.length > 1 ? 'pt-[30px]' : ''">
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

    <div v-if="!guideHidden" class="as-card overflow-hidden rounded-xl">
      <button v-if="!guideOpen" type="button" class="grid w-full gap-[3px] px-2.5 pt-2.5 pb-[9px] text-left" :aria-expanded="false" @click="guideOpen = true">
        <span class="flex items-center justify-between text-[13px]/[18px] font-medium text-(--as-ink)">
          Getting started
          <UIcon name="i-hugeicons-arrow-right-01" class="size-3.5 text-(--as-faint)" />
        </span>
        <span class="text-[12.5px]/[17px] text-(--as-muted)">{{ pct }}% done · <span class="text-(--as-accent)">{{ done ? 'Great start!' : 'Let\'s go' }}</span></span>
        <span class="mt-1.5 h-1 overflow-hidden rounded-xs bg-(--as-tray)">
          <i class="block h-full rounded-xs bg-(--as-accent)" :style="{ width: `${pct}%` }" />
        </span>
      </button>

      <div v-else class="as-guide p-1.5">
        <div class="flex items-center justify-between px-2 pt-2">
          <span class="text-[13px]/[18px] font-medium text-(--as-ink)">Getting started</span>
          <span class="flex">
            <button type="button" class="grid size-6 place-items-center rounded-md text-(--as-muted) hover:bg-(--as-chip)" aria-label="Minimize setup guide" @click="guideOpen = false">
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5" />
            </button>
            <button type="button" class="grid size-6 place-items-center rounded-md text-(--as-muted) hover:bg-(--as-chip)" aria-label="Close setup guide" @click="guideHidden = true">
              <UIcon name="i-hugeicons-multiplication-sign" class="size-3.5" />
            </button>
          </span>
        </div>
        <div class="flex items-center gap-2 px-2 pt-2 pb-2.5">
          <span class="h-[3px] flex-1 overflow-hidden rounded-xs bg-(--as-tray)"><i class="block h-full bg-(--as-accent)" :style="{ width: `${pct}%` }" /></span>
          <span class="text-[11px] text-(--as-muted) tabular-nums">{{ done }}/{{ steps.length }}</span>
        </div>
        <div class="flex flex-col gap-1 border-t border-(--as-line-soft) pt-1">
          <div v-for="(s, i) in guide" :key="s.title" class="rounded-lg bg-(--as-hover)">
            <button type="button" class="flex h-8 w-full items-center justify-between px-2 text-[12px] font-medium text-(--as-ink)" :aria-expanded="section === i" @click="section = section === i ? -1 : i">
              {{ s.title }}
              <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 text-(--as-muted) transition-transform" :class="section === i && 'rotate-180'" />
            </button>
            <ul v-if="section === i" class="flex flex-col gap-0.5 px-2 pb-2">
              <li v-for="step in s.steps" :key="step.label" class="flex h-[26px] items-center gap-2 text-[11.5px]" :class="step.done ? 'text-(--as-faint) line-through' : 'text-(--as-text)'">
                <span class="grid size-3.5 place-items-center rounded-full" :class="step.done ? 'bg-(--as-accent) text-white' : 'border border-(--as-line-strong)'">
                  <UIcon v-if="step.done" name="i-hugeicons-tick-02" class="size-2.5" />
                </span>
                {{ step.label }}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
