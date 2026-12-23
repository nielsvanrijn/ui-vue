<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import PixelMark from '../../agents/_shared/PixelMark.vue'
import { rolledPattern } from '../../agents/_shared/pixel-patterns'
import ToolLogo from './ToolLogo.vue'
import type { AvailableTool, ToolCallsAgent, ToolCallsTool } from './tool-calls'

const props = defineProps<{
  agent: ToolCallsAgent
  connected: ToolCallsTool[]
  available: AvailableTool[]
}>()

const emit = defineEmits<{
  close: []
  connect: [tool: AvailableTool]
  openTool: [id: string]
}>()

type Entry = { id: string, name: string, logo?: AvailableTool['logo'], color?: string, icon?: string, source: string, description: string, features?: string[], connected: boolean }

const uid = useId()
const query = ref('')
const input = ref<HTMLInputElement>()
const list = ref<HTMLElement>()
const kind = (source: string) => source.split(' · ')[0]!

const entries = computed<Entry[]>(() => {
  const q = query.value.trim().toLowerCase()
  const all: Entry[] = [
    ...props.connected.map(t => ({ id: t.id, name: t.name, logo: t.logo, color: t.color, icon: t.icon, source: t.source, description: t.description, connected: true })),
    ...props.available.map(t => ({ ...t, connected: false })),
  ]
  return q ? all.filter(e => `${e.name} ${e.source} ${e.description}`.toLowerCase().includes(q)) : all
})
const groups = computed(() => [
  { label: 'Connected', items: entries.value.filter(e => e.connected) },
  { label: 'Available', items: entries.value.filter(e => !e.connected) },
].filter(g => g.items.length))

const active = ref<string | null>(null)
const current = computed(() => entries.value.find(e => e.id === active.value) ?? entries.value[0])
watch(entries, (list) => {
  if (!list.some(e => e.id === active.value)) active.value = list.find(e => !e.connected)?.id ?? list[0]?.id ?? null
}, { immediate: true })

function move(step: number) {
  const list = entries.value
  if (!list.length) return
  const i = list.findIndex(e => e.id === current.value?.id)
  active.value = list[(i + step + list.length) % list.length]!.id
  nextTick(() => document.getElementById(`${uid}-${active.value}`)?.scrollIntoView({ block: 'nearest' }))
}
function choose(e: Entry | undefined) {
  if (!e) return
  if (e.connected) emit('openTool', e.id)
  else emit('connect', props.available.find(t => t.id === e.id)!)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    move(e.key === 'ArrowDown' ? 1 : -1)
  }
  else if (e.key === 'Enter') {
    e.preventDefault()
    choose(current.value)
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    emit('close')
  }
}
onMounted(() => input.value?.focus())
</script>

<template>
  <div class="atc-overlay absolute inset-0 z-50 grid place-items-center" @click.self="emit('close')">
    <div class="atc-picker flex h-[444px] w-[660px] max-w-[calc(100%-24px)] flex-col overflow-hidden" role="dialog" aria-label="Connect a tool" @keydown="onKey">
      <header class="flex h-12 shrink-0 items-center gap-2 px-3">
        <button type="button" class="as-icon-btn size-6!" aria-label="Close" @click="emit('close')">
          <UIcon name="i-hugeicons-arrow-left-01" class="size-4" />
        </button>
        <span class="rounded-[5px] bg-(--as-chip) px-1.5 text-[12.5px]/5 font-medium text-(--as-text)">Tools</span>
        <input
          ref="input"
          v-model="query"
          type="text"
          role="combobox"
          aria-expanded="true"
          :aria-controls="`${uid}-list`"
          :aria-activedescendant="current ? `${uid}-${current.id}` : undefined"
          aria-autocomplete="list"
          aria-label="Search tools"
          placeholder="Search tools"
          class="h-full min-w-0 flex-1 bg-transparent text-[13px] text-(--as-ink) outline-none placeholder:text-(--as-muted)"
        >
        <kbd class="atc-kbd">⌘/</kbd>
      </header>
      <div class="grid min-h-0 flex-1 grid-cols-[280px_1fr]">
        <div :id="`${uid}-list`" ref="list" class="atc-picker__list min-h-0 overflow-auto px-1.5 pb-2" role="listbox" aria-label="Tools">
          <p v-if="!groups.length" class="px-2 py-3 text-(--as-muted)">
            No tool matches “{{ query }}”
          </p>
          <div v-for="g in groups" :key="g.label" role="group" :aria-label="g.label">
            <p class="m-0 px-2 pt-2.5 pb-1 text-[10.5px]/4 font-medium tracking-[0.5px] text-(--as-muted) uppercase">
              {{ g.label }}
            </p>
            <div
              v-for="e in g.items"
              :id="`${uid}-${e.id}`"
              :key="e.id"
              role="option"
              :aria-selected="current?.id === e.id"
              class="atc-opt flex h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2"
              @mousemove="active = e.id"
              @click="choose(e)"
            >
              <span class="atc-mark size-6 rounded-md!"><ToolLogo :logo="e.logo" :color="e.color" :icon="e.icon" :size="13" /></span>
              <span class="grid min-w-0">
                <span class="truncate text-[13px]/[18px] text-(--as-ink)">{{ e.name }}</span>
                <span class="truncate text-xs/4 text-(--as-muted)">{{ kind(e.source) }}</span>
              </span>
            </div>
          </div>
        </div>
        <div v-if="current" class="min-h-0 overflow-auto p-2">
          <div class="atc-art relative grid h-[104px] place-items-center overflow-hidden rounded-lg" aria-hidden="true">
            <span class="atc-art__rings" />
            <span class="relative flex items-center gap-5">
              <span class="atc-mark size-10 rounded-[10px]!"><PixelMark :cells="agent.id === 'ops' ? [1, 1, 1, 0, 0, 0, 1, 0, 1] : rolledPattern(agent.id)" color="var(--atc-pixel)" :size="18" transition="opacity 240ms ease" /></span>
              <UIcon name="i-hugeicons-arrow-data-transfer-horizontal" class="size-3.5 text-(--as-faint)" />
              <Transition name="atc-swap" mode="out-in">
                <span :key="current.id" class="atc-mark size-10 rounded-[10px]!"><ToolLogo :logo="current.logo" :color="current.color" :icon="current.icon" :size="20" /></span>
              </Transition>
            </span>
          </div>
          <div class="px-2 pt-4">
            <p class="m-0 text-sm/5 font-medium text-(--as-strong)">
              {{ agent.name }} + {{ current.name }}
            </p>
            <p class="m-0 text-xs/4 text-(--as-muted)">
              {{ current.source }}
            </p>
            <p class="mt-3 mb-0 text-[13px]/5 text-(--as-ink)">
              {{ current.description }}
            </p>
            <ul v-if="current.features?.length" class="m-0 mt-2 grid list-none gap-1 p-0">
              <li v-for="f in current.features" :key="f" class="flex items-center gap-2 text-[13px]/5 text-(--as-text)">
                <UIcon name="i-hugeicons-tick-02" class="size-3.5 text-(--as-muted)" /> {{ f }}
              </li>
            </ul>
            <button v-if="!current.connected" type="button" class="atc-connect mt-5" @click="choose(current)">
              Connect
            </button>
            <button v-else type="button" class="atc-btn mt-5" @click="choose(current)">
              <UIcon name="i-hugeicons-tick-02" class="size-3.5" /> Connected · open
            </button>
          </div>
        </div>
      </div>
      <footer class="flex h-10 shrink-0 items-center gap-2 px-3 text-xs text-(--as-muted)">
        <span class="size-1.5 rounded-full bg-[#34c759]" aria-hidden="true" />
        {{ connected.length }} of {{ connected.length + available.length }} connected
        <span class="ml-auto flex items-center gap-1"><kbd class="atc-kbd">↑</kbd><kbd class="atc-kbd">↓</kbd> to move</span>
        <span class="ml-2 flex items-center gap-1"><kbd class="atc-kbd">↵</kbd> to {{ current?.connected ? 'open' : 'connect' }}</span>
      </footer>
    </div>
  </div>
</template>

<style>
.atc-overlay { background: rgba(0, 0, 0, 0.16); animation: atc-fade 200ms ease; }
:where(.dark, [data-theme='dark']) .atc-overlay { background: rgba(0, 0, 0, 0.5); }
.atc-picker {
  animation: atc-pop 240ms cubic-bezier(0.22, 1, 0.36, 1);
  border-radius: 12px;
  background: var(--as-card);
  box-shadow: 0 0 0 0.5px var(--as-line-strong), 0 16px 48px rgba(0, 0, 0, 0.18), 0 2px 6px rgba(0, 0, 0, 0.08);
}
.atc-picker > header { box-shadow: inset 0 -1px 0 var(--as-line); }
.atc-picker > footer { box-shadow: inset 0 1px 0 var(--as-line); }
.atc-picker__list { box-shadow: inset -1px 0 0 var(--as-line); }
.atc-opt[aria-selected='true'] { background: var(--as-select); }
.atc-kbd {
  display: inline-grid;
  min-width: 18px;
  height: 18px;
  place-items: center;
  padding: 0 4px;
  border-radius: 4px;
  box-shadow: inset 0 0 0 1px var(--as-line-strong);
  color: var(--as-muted);
  font-family: inherit;
  font-size: 10.5px;
}
.atc-art { background: var(--as-tray); box-shadow: inset 0 0 0 1px var(--as-line); }
.atc-art__rings {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle, transparent 46px, var(--as-line) 46.5px, transparent 47.5px, transparent 86px, var(--as-line) 86.5px, transparent 87.5px);
}
.atc-connect {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--as-strong);
  color: var(--as-main);
  font-size: 13px;
  font-weight: 500;
}
.atc-connect:hover { opacity: 0.88; }
.atc-connect:focus-visible { outline: 2px solid var(--as-focus); outline-offset: 2px; }
.atc-swap-enter-active,
.atc-swap-leave-active { transition: opacity 140ms ease, transform 140ms ease; }
.atc-swap-enter-from { opacity: 0; transform: translateY(4px); }
.atc-swap-leave-to { opacity: 0; transform: translateY(-4px); }
@keyframes atc-fade { from { opacity: 0; } }
@keyframes atc-pop { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
@media (prefers-reduced-motion: reduce) {
  .atc-overlay, .atc-picker { animation: none; }
  .atc-swap-enter-active,
  .atc-swap-leave-active { transition: none; }
}
</style>
