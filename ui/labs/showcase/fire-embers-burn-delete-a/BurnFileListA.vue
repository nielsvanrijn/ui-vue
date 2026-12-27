<script lang="ts">
export interface BurnFile {
  id: string | number
  name: string
  /** Second line, e.g. size and date */
  meta?: string
  icon?: string
}
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import BurnRowA from './BurnRowA.vue'

const props = withDefaults(defineProps<{
  title?: string
  /** Seconds the fire takes to cross a row */
  duration?: number
  /** Strength of the fire, 0–2 */
  intensity?: number
  /** Any CSS colour to tint the fire with; defaults to a fire palette */
  color?: string
  /** Seconds the undo stays available; 0 leaves it out */
  undo?: number
  deleteLabel?: string
  emptyText?: string
  disabled?: boolean
}>(), {
  title: 'Files',
  duration: 1.5,
  intensity: 0.7,
  color: undefined,
  undo: 6,
  deleteLabel: 'Burn',
  emptyText: 'Nothing left to burn',
  disabled: false,
})

const items = defineModel<BurnFile[]>({ required: true })

const emit = defineEmits<{
  /** The row has burned and left the list */
  delete: [item: BurnFile]
  restore: [item: BurnFile]
}>()

defineSlots<{
  item?: (props: { item: BurnFile }) => unknown
  empty?: () => unknown
}>()

const root = useTemplateRef<HTMLElement>('root')
const burning = ref(new Set<BurnFile['id']>())
const restored = ref<BurnFile['id']>()
const last = ref<{ item: BurnFile, index: number }>()
const status = ref('')
const left = computed(() => items.value.length - burning.value.size)

let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

function holdUndo() {
  clearTimeout(timer)
}

function expireUndo() {
  clearTimeout(timer)
  if (last.value) timer = setTimeout(() => (last.value = undefined), props.undo * 1000)
}

const binOf = (id?: BurnFile['id']) => root.value?.querySelector<HTMLElement>(`[data-bin="${CSS.escape(String(id))}"]`)

function remove(item: BurnFile, burn: () => void) {
  if (props.disabled || burning.value.has(item.id)) return
  // The row turns inert, so focus moves on to its neighbour first
  const index = items.value.indexOf(item)
  const free = (f: BurnFile) => f !== item && !burning.value.has(f.id)
  const near = items.value.slice(index).find(free) ?? items.value.slice(0, index).findLast(free)
  if (near) binOf(near.id)?.focus({ preventScroll: true })
  else root.value?.focus({ preventScroll: true })
  burning.value.add(item.id)
  burn()
}

function gone(item: BurnFile) {
  const index = items.value.findIndex(f => f.id === item.id)
  burning.value.delete(item.id)
  if (index < 0) return
  items.value = items.value.filter(f => f.id !== item.id)
  status.value = `${item.name} deleted`
  emit('delete', item)
  if (!props.undo) return
  last.value = { item, index }
  expireUndo()
}

function restore() {
  if (!last.value) return
  clearTimeout(timer)
  const { item, index } = last.value
  last.value = undefined
  if (items.value.some(f => f.id === item.id)) return
  restored.value = item.id
  items.value = items.value.toSpliced(index, 0, item)
  status.value = `${item.name} restored`
  emit('restore', item)
}

// Focus was on the undo button, which is gone; the row takes it once it is no longer inert
function back(item: BurnFile) {
  restored.value = undefined
  if (document.activeElement === document.body) binOf(item.id)?.focus({ preventScroll: true })
}
</script>

<template>
  <section ref="root" class="bfl w-full max-w-100 rounded-2xl border border-default outline-none" tabindex="-1" :aria-label="title">
    <div class="flex items-baseline justify-between px-5 pt-4 pb-3">
      <h3 class="text-sm font-semibold text-highlighted">
        {{ title }}
      </h3>
      <span class="text-xs text-muted tabular-nums">{{ left }} {{ left === 1 ? 'file' : 'files' }}</span>
    </div>

    <ul class="px-2">
      <BurnRowA
        v-for="item in items"
        :key="item.id"
        v-slot="{ burn, burning: lit }"
        class="mb-1"
        :duration="duration"
        :intensity="intensity"
        :color="color"
        :restored="restored === item.id"
        @gone="gone(item)"
        @back="back(item)"
      >
        <div class="bfl-row group flex items-center gap-3 p-2.5 pl-3" :class="lit && 'bfl-lit'">
          <div class="min-w-0 flex-1">
            <slot name="item" :item="item">
              <div class="flex items-center gap-3">
                <span class="grid size-10 shrink-0 place-items-center rounded-lg border border-default bg-default text-muted">
                  <UIcon :name="item.icon ?? 'i-lucide-file'" class="size-5" />
                </span>
                <span class="min-w-0">
                  <span class="block truncate text-sm font-medium text-highlighted">{{ item.name }}</span>
                  <span v-if="item.meta" class="block truncate text-xs/5 text-muted">{{ item.meta }}</span>
                </span>
              </div>
            </slot>
          </div>
          <button
            type="button"
            class="bfl-bin relative grid size-9 shrink-0 place-items-center rounded-lg text-dimmed"
            :data-bin="item.id"
            :aria-label="`${deleteLabel} ${item.name}`"
            :disabled="disabled"
            @click="remove(item, burn)"
          >
            <UIcon name="i-lucide-trash-2" class="bfl-trash size-4.5" />
            <UIcon name="i-lucide-flame" class="bfl-flame size-4.5" />
          </button>
        </div>
      </BurnRowA>
    </ul>

    <div v-if="!items.length" class="px-5 py-8 text-center text-sm text-muted">
      <slot name="empty">
        {{ emptyText }}
      </slot>
    </div>

    <div class="mt-1 flex h-12 items-center justify-between gap-3 border-t border-default pr-2.5 pl-5 text-xs text-muted" @pointerenter="holdUndo" @pointerleave="expireUndo" @focusin="holdUndo" @focusout="expireUndo">
      <Transition name="bfl-fade" mode="out-in">
        <div v-if="last" :key="last.item.id" class="flex min-w-0 flex-1 items-center justify-between gap-3">
          <span class="truncate"><span class="font-medium text-highlighted">{{ last.item.name }}</span> went up in smoke</span>
          <UButton label="Undo" icon="i-lucide-undo-2" size="xs" color="neutral" variant="soft" @click="restore" />
        </div>
        <span v-else>{{ items.length ? 'Deleted files can be undone for a moment' : 'All clear' }}</span>
      </Transition>
    </div>
    <p class="sr-only" role="status">
      {{ status }}
    </p>
  </section>
</template>

<style>
.bfl {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.05), 0 12px 32px -16px rgb(0 0 0 / 0.18);
}

.bfl-row {
  transition: background-color 0.15s;
}

.bfl-row:hover,
.bfl-row:has(:focus-visible),
.bfl-lit {
  background: var(--ui-bg-elevated);
}

.bfl-bin {
  transition: color 0.15s, background-color 0.15s;
}

.bfl-bin > * {
  grid-area: 1 / 1;
  transition: opacity 0.15s, scale 0.25s cubic-bezier(0.3, 1.6, 0.5, 1);
}

.bfl-flame {
  opacity: 0;
  scale: 0.5;
}

.bfl-bin:focus-visible {
  outline: 2px solid #f97316;
  outline-offset: -1px;
}

.bfl-bin:hover:not(:disabled),
.bfl-bin:focus-visible,
.bfl-lit .bfl-bin {
  color: #f97316;
  background: rgb(249 115 22 / 0.13);
}

.bfl-bin:hover:not(:disabled) .bfl-flame,
.bfl-bin:focus-visible .bfl-flame,
.bfl-lit .bfl-flame {
  opacity: 1;
  scale: 1;
}

.bfl-bin:hover:not(:disabled) .bfl-trash,
.bfl-bin:focus-visible .bfl-trash,
.bfl-lit .bfl-trash {
  opacity: 0;
  scale: 0.5;
}

.bfl-fade-enter-active,
.bfl-fade-leave-active {
  transition: opacity 0.15s;
}

.bfl-fade-enter-from,
.bfl-fade-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .bfl-bin > *,
  .bfl-fade-enter-active,
  .bfl-fade-leave-active {
    transition: none;
  }
}
</style>
