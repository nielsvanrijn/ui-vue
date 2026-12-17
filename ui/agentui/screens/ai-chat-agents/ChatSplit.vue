<script setup lang="ts">
import { computed, ref } from 'vue'

// The narrow chat on the left and a work pane on the right. Under 640px of width the two switch at
// the top; with `resizable` the chat's edge drags like the sidebar's.
const props = withDefaults(defineProps<{
  /** Name of the work pane in the switch, e.g. "Agents" */
  label: string
  /** Amber dot on a tab: the pane or the chat has something waiting */
  dot?: 'chat' | 'work'
  resizable?: boolean
  min?: number
  max?: number
}>(), {
  resizable: false,
  min: 300,
  max: 560,
})

defineSlots<{ chat?: () => unknown, work?: () => unknown }>()

const pane = ref<'chat' | 'work'>('chat')
// undefined: the default, 380 (330 on narrow screens)
const width = ref<number>()
const style = computed(() => (width.value ? { '--aqs-chat': `${width.value}px` } : undefined))

function clamp(v: number) {
  return Math.min(props.max, Math.max(props.min, v))
}
function drag(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const chat = el.previousElementSibling as HTMLElement
  const scale = chat.getBoundingClientRect().width / (chat.offsetWidth || 1)
  const x0 = e.clientX
  const w0 = chat.offsetWidth
  const move = (ev: PointerEvent) => (width.value = clamp(w0 + (ev.clientX - x0) / scale))
  const up = () => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
}
function key(e: KeyboardEvent) {
  const chat = (e.currentTarget as HTMLElement).previousElementSibling as HTMLElement
  const now = width.value ?? chat.offsetWidth
  const step = e.shiftKey ? 40 : 10
  const next = e.key === 'ArrowLeft' ? now - step : e.key === 'ArrowRight' ? now + step : e.key === 'Home' ? props.min : e.key === 'End' ? props.max : undefined
  if (next === undefined) return
  e.preventDefault()
  width.value = clamp(next)
}
</script>

<template>
  <div class="aqs @container h-full min-h-0">
    <div class="aqs-grid" :data-pane="pane" :style="style">
      <div class="aqs-switch" role="tablist" aria-label="View">
        <button type="button" role="tab" :aria-selected="pane === 'chat'" @click="pane = 'chat'">
          Chat<i v-if="dot === 'chat'" aria-label="needs you" />
        </button>
        <button type="button" role="tab" :aria-selected="pane === 'work'" @click="pane = 'work'">
          {{ label }}<i v-if="dot === 'work'" aria-label="needs you" />
        </button>
      </div>
      <div class="aqs-chat">
        <slot name="chat" />
      </div>
      <div
        v-if="resizable"
        class="aqs-edge"
        role="separator"
        tabindex="0"
        aria-orientation="vertical"
        aria-label="Resize the chat"
        :aria-valuenow="width ?? 380"
        :aria-valuemin="min"
        :aria-valuemax="max"
        aria-keyshortcuts="ArrowLeft ArrowRight Home End"
        @pointerdown="drag"
        @dblclick="width = undefined"
        @keydown="key"
      />
      <div class="aqs-work">
        <slot name="work" />
      </div>
    </div>
  </div>
</template>

<style>
.aqs-grid {
  --aqs-chat: 380px;
  position: relative;
  display: grid;
  grid-template-columns: var(--aqs-chat) minmax(420px, 1fr);
  grid-template-rows: minmax(0, 1fr);
  height: 100%;
  overflow: hidden;
}
@container (max-width: 1100px) {
  .aqs-grid {
    --aqs-chat: 330px;
  }
}
.aqs-chat {
  grid-column: 1;
  grid-row: 1;
  min-width: 0;
  min-height: 0;
}
.aqs-work {
  grid-column: 2;
  grid-row: 1;
  position: relative;
  min-width: 0;
  min-height: 0;
}
.aqs-edge {
  position: absolute;
  top: 0;
  bottom: 0;
  left: calc(var(--aqs-chat) - 6px);
  z-index: 5;
  width: 12px;
  cursor: col-resize;
}
.aqs-edge::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 5.5px;
  width: 1px;
  background: transparent;
  transition: background-color 150ms;
}
.aqs-edge:hover::after,
.aqs-edge:focus-visible::after {
  background: var(--as-edge-active);
}
.aqs-edge:focus-visible {
  outline: none;
}
.aqs-switch {
  display: none;
}
@container (max-width: 640px) {
  .aqs-grid {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }
  .aqs-switch {
    display: flex;
    gap: 2px;
    margin: 8px 12px 0;
    padding: 2px;
    border-radius: 8px;
    background: var(--as-chip);
  }
  .aqs-switch button {
    position: relative;
    flex: 1;
    height: 28px;
    border-radius: 6px;
    color: var(--as-muted);
    font-size: 13px;
  }
  .aqs-switch button[aria-selected="true"] {
    background: var(--as-card);
    box-shadow: var(--as-shadow-card);
    color: var(--as-ink);
  }
  .aqs-switch i {
    position: absolute;
    top: 7px;
    margin-left: 4px;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #f5a524;
  }
  .aqs-chat,
  .aqs-work {
    grid-column: 1;
    grid-row: 2;
  }
  .aqs-edge {
    display: none;
  }
  .aqs-grid[data-pane="chat"] .aqs-work,
  .aqs-grid[data-pane="work"] .aqs-chat {
    display: none;
  }
}
</style>
