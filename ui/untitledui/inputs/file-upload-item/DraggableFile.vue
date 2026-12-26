<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import FileTypeIcon from './FileTypeIcon.vue'

export interface DraggableFileProps {
  name: string
  /** MIME type of the simulated file */
  type: string
  /** In bytes */
  size: number
  variant?: 'default' | 'solid'
}

const props = withDefaults(defineProps<DraggableFileProps>(), { variant: 'default' })
const emit = defineEmits<{ drop: [file: File] }>()

const el = ref<HTMLElement>()
const offset = ref({ x: 0, y: 0 })
const dropped = ref(false)
const dragging = ref(false)
let start = { x: 0, y: 0 }
let over = false

// The drop zone next to it: the nearest [data-dropzone] under the same [data-drag-constraint]
function zone() {
  return el.value?.closest('[data-drag-constraint]')?.querySelector<HTMLElement>('[data-dropzone]') ?? null
}

function setOver(next: boolean) {
  if (next === over) return
  over = next
  zone()?.dispatchEvent(new DragEvent(next ? 'dragover' : 'dragleave', { bubbles: true, cancelable: true }))
}

function onMove(e: PointerEvent) {
  offset.value = { x: e.clientX - start.x, y: e.clientY - start.y }
  const r = zone()?.getBoundingClientRect()
  setOver(!!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
}

function drop() {
  emit('drop', new File([new Uint8Array(props.size)], props.name, { type: props.type }))
  dropped.value = true
}

function onUp() {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  dragging.value = false
  if (over) {
    setOver(false)
    drop()
  }
}

function onDown(e: PointerEvent) {
  if (dropped.value || e.button !== 0) return
  e.preventDefault()
  el.value?.focus()
  dragging.value = true
  start = { x: e.clientX - offset.value.x, y: e.clientY - offset.value.y }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
}

onBeforeUnmount(() => {
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
})
</script>

<template>
  <div
    ref="el"
    tabindex="0"
    role="button"
    :aria-label="`${name}: drag onto the drop zone, or press Enter to add it`"
    class="ufdr group/drag z-10 flex touch-none flex-col items-center gap-1 self-start p-2 outline-hidden select-none"
    :class="dragging ? 'cursor-grabbing' : 'cursor-grab'"
    :style="{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${dropped ? 0 : 1})`, transition: dragging ? 'none' : 'transform 300ms cubic-bezier(0.34, 1.2, 0.64, 1)' }"
    @pointerdown="onDown"
    @keydown.enter.prevent="!dropped && drop()"
  >
    <div class="rounded-md p-1.5 group-focus/drag:bg-elevated group-focus/drag:ring-[0.5px] group-focus/drag:ring-black/5 group-focus/drag:ring-inset">
      <FileTypeIcon :type="type" :name="name" :variant="variant" class="pointer-events-none" />
    </div>
    <p class="line-clamp-2 block max-w-50 rounded text-center text-sm font-medium text-ellipsis text-highlighted">
      <span class="ufdr-name rounded box-decoration-clone px-[3.5px] py-[0.5px]">{{ name }}</span>
    </p>
  </div>
</template>

<style>
.ufdr:focus .ufdr-name { background: var(--ui-color-primary-700); color: #fff; box-shadow: inset 0 0 0 0.5px rgba(0, 0, 0, 0.1); }
</style>
