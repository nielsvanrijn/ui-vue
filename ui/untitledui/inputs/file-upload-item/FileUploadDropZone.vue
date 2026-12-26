<script lang="ts">
/** Matches `.pdf`, `image/*` and exact MIME types, as an input's `accept` does */
export function isFileAccepted(file: File, accept?: string) {
  if (!accept) return true
  return accept.split(',').map(t => t.trim()).some((t) => {
    if (t.startsWith('.')) return `.${file.name.split('.').pop()?.toLowerCase()}` === t.toLowerCase()
    if (t.endsWith('/*')) return file.type.startsWith(`${t.split('/')[0]}/`)
    return file.type === t
  })
}
</script>

<script setup lang="ts">
import { ref, useId } from 'vue'
import FeaturedIcon from '../../foundations/featured-icon/FeaturedIcon.vue'

export interface FileUploadDropZoneProps {
  /** Shown under the call to action */
  hint?: string
  disabled?: boolean
  /** As the file input's `accept`, e.g. `image/*` or `.pdf,image/*` */
  accept?: string
  multiple?: boolean
  /** In bytes */
  maxSize?: number
}

const props = withDefaults(defineProps<FileUploadDropZoneProps>(), {
  hint: 'SVG, PNG, JPG or GIF (max. 800×400px)',
  accept: undefined,
  maxSize: undefined,
  multiple: true,
})
const emit = defineEmits<{
  /** Accepted files */
  drop: [files: File[]]
  /** Files whose type `accept` rejects */
  dropUnaccepted: [files: File[]]
  /** Files over `maxSize` */
  sizeLimitExceed: [files: File[]]
}>()

const id = useId()
const input = ref<HTMLInputElement>()
const invalid = ref(false)
const dragging = ref(false)

function process(files: File[]) {
  invalid.value = false
  const accepted: File[] = []
  const unaccepted: File[] = []
  const oversized: File[] = []
  for (const file of props.multiple ? files : files.slice(0, 1)) {
    if (props.maxSize && file.size > props.maxSize) oversized.push(file)
    else if (isFileAccepted(file, props.accept)) accepted.push(file)
    else unaccepted.push(file)
  }
  if (oversized.length) {
    invalid.value = true
    emit('sizeLimitExceed', oversized)
  }
  if (accepted.length) emit('drop', accepted)
  if (unaccepted.length) {
    invalid.value = true
    emit('dropUnaccepted', unaccepted)
  }
  // Lets the same file be picked again
  if (input.value) input.value.value = ''
}

function onDrag(e: DragEvent, over: boolean) {
  if (props.disabled) return
  e.preventDefault()
  e.stopPropagation()
  dragging.value = over
}

function onDrop(e: DragEvent) {
  if (props.disabled) return
  onDrag(e, false)
  process([...(e.dataTransfer?.files ?? [])])
}
</script>

<template>
  <div
    data-dropzone
    class="ufd relative flex flex-col items-center gap-3 rounded-xl px-6 py-4 text-muted transition duration-100 ease-linear"
    :class="disabled ? 'cursor-not-allowed bg-muted' : 'bg-default'"
    :data-dragging="dragging || undefined"
    @dragover="onDrag($event, true)"
    @dragenter="onDrag($event, true)"
    @dragleave="onDrag($event, false)"
    @dragend="onDrag($event, false)"
    @drop="onDrop"
  >
    <FeaturedIcon icon="i-lucide-cloud-upload" color="gray" theme="modern" size="md" :class="disabled && 'opacity-50'" />

    <div class="flex flex-col gap-1 text-center">
      <div class="flex justify-center gap-1 text-center">
        <input
          :id="id"
          ref="input"
          type="file"
          class="peer sr-only"
          :disabled="disabled"
          :accept="accept"
          :multiple="multiple"
          @change="process([...(($event.target as HTMLInputElement).files ?? [])])"
        >
        <label :for="id" class="ufd-link flex cursor-pointer rounded text-sm font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2" :aria-disabled="disabled || undefined">
          <span class="ufd-link-text">Click to upload</span><span class="md:hidden">&nbsp;and attach files</span>
        </label>
        <span class="text-sm max-md:hidden">or drag and drop</span>
      </div>
      <p class="ufd-hint text-xs/4.5 transition duration-100 ease-linear" :data-invalid="invalid || undefined">
        {{ hint }}
      </p>
    </div>
  </div>
</template>

<style>
.ufd { box-shadow: inset 0 0 0 1px var(--ui-border); }
.ufd[data-dragging] { box-shadow: inset 0 0 0 2px var(--ui-color-primary-500); }
.dark .ufd[data-dragging] { box-shadow: inset 0 0 0 2px var(--ui-color-primary-400); }
/* Their link-color button: text-brand-secondary, neutral in dark mode */
.ufd-link { color: var(--ui-color-primary-700); outline-color: var(--ui-color-primary-500); transition: color 100ms linear; }
.ufd-link:hover { color: var(--ui-color-primary-800); }
.dark .ufd-link { color: var(--ui-color-neutral-300); }
.dark .ufd-link:hover { color: var(--ui-color-neutral-200); }
.ufd-link[aria-disabled] { cursor: not-allowed; opacity: 0.5; }
.ufd-link-text { text-decoration: underline; text-decoration-color: transparent; text-underline-offset: 4px; }
.ufd-link:not([aria-disabled]):hover .ufd-link-text { text-decoration-color: var(--ui-color-primary-500); }
.ufd-hint[data-invalid] { color: var(--ui-color-error-600); }
.dark .ufd-hint[data-invalid] { color: var(--ui-color-error-400); }
</style>
