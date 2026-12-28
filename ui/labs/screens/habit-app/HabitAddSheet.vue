<script setup lang="ts">
import { onMounted, useId, useTemplateRef } from 'vue'
import { SUGGESTIONS } from './data'
import type { HabitDay } from './useHabitDay'

const props = defineProps<{ day: HabitDay }>()
const emit = defineEmits<{ close: [] }>()

const id = useId()
const panel = useTemplateRef<HTMLElement>('panel')
const has = (habit: string) => props.day.habits.some(h => h.id === habit)

function onEscape(e: KeyboardEvent) {
  e.preventDefault()
  emit('close')
}

onMounted(() => panel.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="absolute inset-0 z-30" @keydown.esc="onEscape">
    <div class="hba-dim absolute inset-0" @click="emit('close')" />
    <div ref="panel" role="dialog" aria-modal="true" :aria-labelledby="id" tabindex="-1" class="hba-panel absolute inset-x-3 bottom-3 rounded-[44px] p-5 pb-8 outline-none">
      <h2 :id="id" class="px-1 text-xl/7 font-semibold tracking-tight text-highlighted">
        Add a habit
      </h2>
      <ul class="mt-3">
        <li v-for="s in SUGGESTIONS" :key="s.id" class="hba-item">
          <button type="button" class="hab-focus flex h-15 w-full cursor-pointer items-center gap-3 rounded-xl px-1 text-left" :aria-pressed="has(s.id)" @click="day.toggleSuggestion(s.id)">
            <UIcon :name="s.icon" class="size-5 text-muted" />
            <span class="flex-1 text-[15px]/5 font-medium text-highlighted">{{ s.name }}</span>
            <span class="flex h-8 items-center gap-1 rounded-full px-3 text-[13px] font-medium" :class="has(s.id) ? 'text-muted' : 'bg-elevated text-highlighted'">
              <UIcon v-if="has(s.id)" name="i-lucide-check" class="size-4" />
              {{ has(s.id) ? 'Added' : 'Add' }}
            </span>
          </button>
        </li>
      </ul>
      <button type="button" class="hab-focus hab-press mt-4 h-12 w-full cursor-pointer rounded-full bg-inverted text-[15px] font-medium text-inverted" @click="emit('close')">
        Done
      </button>
    </div>
  </div>
</template>

<style>
.hba-dim {
  background: rgb(0 0 0 / 0.45);
  animation: hba-dim 0.25s;
}

.hba-panel {
  background: var(--hab-card);
  box-shadow: 0 0 0 1px var(--hab-line);
  animation: hba-up 0.42s cubic-bezier(0.2, 0.9, 0.25, 1);
}

.hba-item + .hba-item {
  border-top: 1px solid var(--hab-line);
}

@keyframes hba-dim {
  from { opacity: 0; }
}

@keyframes hba-up {
  from { transform: translateY(110%); }
}

@media (prefers-reduced-motion: reduce) {
  .hba-dim,
  .hba-panel {
    animation: none;
  }
}
</style>
