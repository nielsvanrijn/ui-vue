<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { asksFirst, LEVELS, type AgentAction, type AutonomyLevel } from './autonomy'

export interface AutonomyDialProps {
  actions: AgentAction[]
  /** Controlled level, for v-model:level – 0 Always ask, 1 If risky, 2 Full auto */
  level?: AutonomyLevel
  defaultLevel?: AutonomyLevel
  /** Controlled ids of actions that always ask, for v-model:pinned */
  pinned?: string[]
  defaultPinned?: string[]
  title?: string
  subtitle?: string
}

const props = withDefaults(defineProps<AutonomyDialProps>(), {
  level: undefined,
  defaultLevel: 1,
  pinned: undefined,
  defaultPinned: () => [],
  title: 'Agent permissions',
  subtitle: 'What it may do without asking you',
})
const emit = defineEmits<{
  'update:level': [level: AutonomyLevel]
  'update:pinned': [pinned: string[]]
}>()
defineSlots<{ icon?: () => unknown }>()

const id = useId()
const levelState = ref<AutonomyLevel>(props.defaultLevel)
const pinnedState = ref<string[]>([...props.defaultPinned])
const current = computed<AutonomyLevel>(() => props.level ?? levelState.value)
const pins = computed(() => props.pinned ?? pinnedState.value)

function setLevel(next: AutonomyLevel) {
  if (next === current.value) return
  if (props.level === undefined) levelState.value = next
  emit('update:level', next)
}

function togglePin(actionId: string) {
  const next = pins.value.includes(actionId) ? pins.value.filter(p => p !== actionId) : [...pins.value, actionId]
  if (props.pinned === undefined) pinnedState.value = next
  emit('update:pinned', next)
}

const groups = computed(() => {
  const asks = props.actions.filter(a => asksFirst(a, current.value, pins.value))
  const runs = props.actions.filter(a => !asks.includes(a))
  return [
    { key: 'run', label: 'Runs on its own', items: runs, empty: 'Every action waits for you' },
    { key: 'ask', label: 'Asks you first', items: asks, empty: 'Every action runs on its own' },
  ]
})

const announce = ref('')
watch([current, () => pins.value.length], () => {
  const [runs, asks] = groups.value
  announce.value = `${LEVELS[current.value].label}: ${runs!.items.length} on its own, ${asks!.items.length} ask you first`
})

const radios = ref<HTMLButtonElement[]>([])
function onKey(e: KeyboardEvent) {
  const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
  if (!step) return
  e.preventDefault()
  const next = ((current.value + step + 3) % 3) as AutonomyLevel
  setLevel(next)
  nextTick(() => radios.value[next]?.focus())
}

// FLIP: rows glide to their new place one after the other, the card's height and the counts follow
const card = ref<HTMLElement>()
const list = ref<HTMLElement>()
const EASE = 'cubic-bezier(0.4, 0, 0.2, 1)'
let running: Animation[] = []

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

function snapshot() {
  const tops = new Map<string, number>()
  list.value?.querySelectorAll<HTMLElement>('[data-row]').forEach(el => tops.set(el.dataset.row!, el.offsetTop))
  const counts = new Map<string, number>()
  list.value?.querySelectorAll<HTMLElement>('[data-count]').forEach(el => counts.set(el.dataset.count!, Number(el.textContent)))
  return { tops, counts, height: card.value?.offsetHeight ?? 0 }
}

watch([current, pins, () => props.actions], () => {
  if (!card.value || reduced()) return
  const before = snapshot()
  running.forEach(a => a.cancel())
  running = []
  nextTick(() => {
    const after = snapshot()
    if (before.height !== after.height)
      running.push(card.value!.animate({ height: [`${before.height}px`, `${after.height}px`] }, { duration: 420, easing: EASE }))
    let k = 0
    list.value?.querySelectorAll<HTMLElement>('[data-row]').forEach((el) => {
      const was = before.tops.get(el.dataset.row!)
      if (was === undefined) {
        running.push(el.animate({ opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, { duration: 280, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }))
        return
      }
      const dy = was - after.tops.get(el.dataset.row!)!
      if (!dy) return
      running.push(el.animate({ transform: [`translateY(${dy}px)`, 'none'] }, { duration: 420, easing: EASE, delay: 20 * k++, fill: 'backwards' }))
    })
    list.value?.querySelectorAll<HTMLElement>('[data-count]').forEach((el) => {
      const was = before.counts.get(el.dataset.count!)
      const now = Number(el.textContent)
      if (was === undefined || was === now) return
      const from = now > was ? '70%' : '-70%'
      running.push(el.animate({ opacity: [0, 1], transform: [`translateY(${from})`, 'none'] }, { duration: 360, easing: 'cubic-bezier(0.32, 0.72, 0.24, 1)' }))
    })
  })
}, { flush: 'pre' })

onBeforeUnmount(() => running.forEach(a => a.cancel()))
</script>

<template>
  <section
    ref="card"
    class="ad @container w-full max-w-[400px] overflow-hidden rounded-[10px] text-[13px] leading-5"
    :aria-labelledby="`${id}-title`"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <header class="flex items-center gap-2.5 px-4 pt-4">
      <span class="grid h-3.5 w-4 shrink-0 place-items-center text-primary" aria-hidden="true">
        <slot name="icon">
          <svg viewBox="0 0 14 14" class="size-3.5" fill="currentColor">
            <path d="M7 1.3c.4 2.8 1.9 4.3 4.7 4.7-2.8.4-4.3 1.9-4.7 4.7-.4-2.8-1.9-4.3-4.7-4.7 2.8-.4 4.3-1.9 4.7-4.7Z" />
            <circle cx="11.6" cy="11.4" r="1.1" opacity=".55" />
          </svg>
        </slot>
      </span>
      <span class="flex min-w-0 flex-col">
        <h3 :id="`${id}-title`" class="m-0 truncate text-[13px] leading-5 font-medium text-highlighted">{{ title }}</h3>
        <span class="ad-muted truncate text-[12px] leading-4">{{ subtitle }}</span>
      </span>
    </header>

    <div class="px-4 pt-4 pb-[18px]">
      <div
        class="grid grid-cols-3 gap-2 @max-[340px]:gap-1"
        role="radiogroup"
        aria-label="Autonomy"
        :aria-describedby="`${id}-means`"
        @keydown="onKey"
      >
        <button
          v-for="l in LEVELS"
          :key="l.value"
          ref="radios"
          type="button"
          role="radio"
          :aria-checked="current === l.value"
          :tabindex="current === l.value ? 0 : -1"
          class="ad-seg h-6 cursor-pointer truncate rounded-md px-2 py-[3px] text-[12px] leading-[18px] font-medium focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary @max-[340px]:px-1 [@media(hover:none)]:h-9"
          @click="setLevel(l.value)"
        >
          {{ l.label }}
        </button>
      </div>
      <p :id="`${id}-means`" class="sr-only">{{ LEVELS[current].means }}</p>
    </div>

    <div ref="list" class="ad-list relative px-2.5 pt-3.5 pb-3">
      <section
        v-for="(g, gi) in groups"
        :key="g.key"
        :class="gi ? 'mt-3.5' : ''"
        :aria-labelledby="`${id}-${g.key}`"
      >
        <h4 :id="`${id}-${g.key}`" class="ad-muted m-0 flex items-center gap-1.5 px-1.5 text-[12px] leading-4 font-normal">
          {{ g.label }}
          <span class="ad-raised inline-grid h-4 min-w-4 place-items-center overflow-hidden rounded-[4px] px-1 text-[10px] leading-4 font-medium tabular-nums">
            <span :data-count="g.key">{{ g.items.length }}</span>
          </span>
        </h4>
        <ul class="m-0 mt-1 flex list-none flex-col p-0">
          <li
            v-if="!g.items.length"
            :data-row="`empty-${g.key}`"
            class="ad-empty mt-[3px] mb-px flex h-[30px] items-center justify-center rounded-md px-2.5 text-[12px] leading-4"
          >
            {{ g.empty }}
          </li>
          <li
            v-for="a in g.items"
            :key="a.id"
            :data-row="a.id"
            class="ad-row group relative flex min-h-[30px] items-center gap-3 rounded-md pr-1 pl-1.5 [@media(hover:none)]:min-h-10"
          >
            <UIcon :name="a.icon ?? 'i-lucide-circle-dot'" class="ad-icon size-4 shrink-0" :style="a.iconColor ? { color: a.iconColor } : undefined" />
            <span class="flex min-w-0 flex-1 flex-col">
              <span class="flex min-w-0 items-center gap-2">
                <span class="ad-label truncate">{{ a.label }}</span>
                <span
                  v-if="a.risk !== 'safe'"
                  class="inline-flex h-[18px] shrink-0 items-center gap-1 rounded-[4px] pr-1.5 pl-1 text-[11px] leading-4 font-medium"
                  :class="a.risk === 'risky' ? 'ad-risky' : 'ad-destructive'"
                >
                  <UIcon :name="a.risk === 'risky' ? 'i-hugeicons-alert-02' : 'i-hugeicons-alert-diamond'" class="size-3" />
                  {{ a.risk === 'risky' ? 'Risky' : 'Destructive' }}
                </span>
              </span>
              <span v-if="a.detail" class="ad-muted truncate text-[11px] leading-4 @max-[340px]:hidden">{{ a.detail }}</span>
            </span>
            <button
              type="button"
              class="ad-pin grid size-7 shrink-0 cursor-pointer place-items-center rounded-md focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-primary group-hover:opacity-100 [@media(hover:none)]:opacity-100"
              :class="pins.includes(a.id) ? 'ad-pinned opacity-100' : 'opacity-0'"
              :aria-pressed="pins.includes(a.id)"
              :aria-label="`Always ask before: ${a.label}`"
              :title="pins.includes(a.id) ? 'Always asks – click to unlock' : 'Always ask first'"
              @click="togglePin(a.id)"
            >
              <UIcon :name="pins.includes(a.id) ? 'i-hugeicons-square-lock-02' : 'i-hugeicons-square-unlock-02'" class="size-4" />
            </button>
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<style>
.ad {
  --ad-ink: var(--ui-text-highlighted);
  --ad-card: var(--ui-bg);
  --ad-hair: color-mix(in srgb, var(--ad-ink) 6%, transparent);
  --ad-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ad-ink) 6%, transparent), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ad-risky-fg: rgb(178 94 0);
  --ad-risky-bg: rgb(255 156 0 / 0.16);
  --ad-destructive-fg: rgb(215 36 0 / 0.86);
  --ad-destructive-bg: rgb(245 43 0 / 0.094);
  background: var(--ad-card);
  box-shadow: var(--ad-shadow);
  color: color-mix(in srgb, var(--ad-ink) 62%, transparent);
}
.dark .ad {
  --ad-card: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --ad-hair: color-mix(in srgb, var(--ad-ink) 8%, transparent);
  --ad-shadow: 0 0 0 0.5px color-mix(in srgb, var(--ad-ink) 10%, transparent), 0 1px 2px rgb(0 0 0 / 0.4);
  --ad-risky-fg: rgb(255 179 92);
  --ad-risky-bg: rgb(251 106 0 / 0.145);
  --ad-destructive-fg: rgb(255 138 122);
  --ad-destructive-bg: rgb(255 53 35 / 0.17);
}
.ad-muted { color: color-mix(in srgb, var(--ad-ink) 45%, transparent); }
.ad-label { color: color-mix(in srgb, var(--ad-ink) 90%, transparent); }
.ad-icon { color: color-mix(in srgb, var(--ad-ink) 50%, transparent); }
.ad-seg {
  background: var(--ad-hair);
  transition: color 0.18s, background-color 0.18s, box-shadow 0.18s;
}
.ad-seg[aria-checked='false']:hover,
.ad-seg[aria-checked='true'] { color: var(--ad-ink); }
.ad-seg[aria-checked='true'],
.ad-raised {
  background: var(--ad-card);
  box-shadow: var(--ad-shadow);
}
.ad-list { border-top: 1px solid var(--ad-hair); }
.ad-row {
  background: var(--ad-card);
  transition: background-color 0.16s;
}
.ad-row:hover { background: color-mix(in srgb, var(--ad-ink) 4%, var(--ad-card)); }
.ad-empty {
  background: color-mix(in srgb, var(--ad-ink) 4%, transparent);
  color: color-mix(in srgb, var(--ad-ink) 45%, transparent);
}
.ad-pin {
  color: color-mix(in srgb, var(--ad-ink) 28%, transparent);
  transition: opacity 0.16s, color 0.16s, background-color 0.16s;
}
.ad-pin.ad-pinned,
.ad-pin:hover { color: color-mix(in srgb, var(--ad-ink) 50%, transparent); }
.ad-risky { color: var(--ad-risky-fg); background: var(--ad-risky-bg); }
.ad-destructive { color: var(--ad-destructive-fg); background: var(--ad-destructive-bg); }
@media (prefers-reduced-motion: reduce) {
  .ad, .ad * { transition: none !important; }
}
</style>
