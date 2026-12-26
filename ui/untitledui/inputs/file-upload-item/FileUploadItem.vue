<script lang="ts">
/** 720 KB, 1 MB … rounded down as in the original */
export function readableFileSize(bytes: number) {
  if (bytes === 0) return '0 KB'
  const suffixes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const i = Math.min(suffixes.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${Math.floor(bytes / 1024 ** i)} ${suffixes[i]}`
}
</script>

<script setup lang="ts">
import { computed } from 'vue'
import FileTypeIcon from './FileTypeIcon.vue'

export interface FileUploadItemProps {
  name: string
  /** In bytes */
  size: number
  /** 0–100; 100 is complete */
  progress: number
  failed?: boolean
  /** Extension or MIME type for the file badge */
  type?: string
  /** `bar` shows a progress bar under the text, `fill` tints the item from the left */
  variant?: 'bar' | 'fill'
  /** Defaults to `default` for the bar and `solid` for the fill variant */
  fileIconVariant?: 'default' | 'solid'
}

const props = withDefaults(defineProps<FileUploadItemProps>(), {
  variant: 'bar',
  type: undefined,
  fileIconVariant: undefined,
})
const emit = defineEmits<{ delete: [], retry: [] }>()
defineSlots<{ icon?: () => unknown }>()

const complete = computed(() => props.progress >= 100)
const pct = computed(() => Math.max(0, Math.min(100, props.progress)))
const iconVariant = computed(() => props.fileIconVariant ?? (props.variant === 'fill' ? 'solid' : 'default'))
</script>

<template>
  <li
    class="ufu relative flex gap-3 rounded-xl bg-default p-4"
    :class="variant === 'fill' && 'overflow-hidden'"
    :data-variant="variant"
    :data-failed="failed || undefined"
    :data-complete="complete || undefined"
  >
    <template v-if="variant === 'fill'">
      <div
        class="absolute inset-0 size-full bg-muted transition duration-75 ease-linear"
        :class="complete && 'opacity-0'"
        :style="{ transform: `translateX(-${100 - pct}%)` }"
        role="progressbar"
        :aria-valuenow="pct"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="`Uploading ${name}`"
      />
      <div class="ufu-ring absolute inset-0 size-full rounded-[inherit]" />
    </template>

    <slot name="icon">
      <FileTypeIcon :type="type" :name="name" :variant="iconVariant" themed class="relative" />
    </slot>

    <div class="relative flex min-w-0 flex-1" :class="variant === 'bar' && 'flex-col items-start'">
      <div class="flex min-w-0 flex-1" :class="variant === 'bar' ? 'w-full max-w-full' : 'flex-col items-start'">
        <div class="w-full min-w-0 flex-1">
          <p class="truncate text-sm font-medium text-toned">
            {{ name }}
          </p>

          <div class="mt-0.5 flex items-center gap-2">
            <template v-if="variant === 'fill'">
              <p class="text-sm text-muted">
                {{ failed ? 'Upload failed, please try again' : readableFileSize(size) }}
              </p>
              <template v-if="!failed">
                <span class="ufu-sep" aria-hidden="true" />
                <div class="flex items-center gap-1">
                  <UIcon v-if="complete" name="i-lucide-circle-check" class="ufu-success size-4 [--icon-stroke:2.5]" />
                  <UIcon v-else name="i-lucide-cloud-upload" class="ufu-quaternary size-4 [--icon-stroke:2.5]" />
                  <p class="text-sm text-muted">
                    {{ pct }}%
                  </p>
                </div>
              </template>
            </template>
            <template v-else>
              <p class="truncate text-sm whitespace-nowrap text-muted">
                {{ readableFileSize(size) }}
              </p>
              <span class="ufu-sep" aria-hidden="true" />
              <div class="flex items-center gap-1">
                <template v-if="failed">
                  <UIcon name="i-lucide-circle-x" class="ufu-error size-4" />
                  <p class="ufu-error-text text-sm font-medium">
                    Failed
                  </p>
                </template>
                <template v-else-if="complete">
                  <UIcon name="i-lucide-circle-check" class="ufu-success size-4 [--icon-stroke:2.5]" />
                  <p class="ufu-success-text text-sm font-medium">
                    Complete
                  </p>
                </template>
                <template v-else>
                  <UIcon name="i-lucide-cloud-upload" class="ufu-quaternary size-4 [--icon-stroke:2.5]" />
                  <p class="text-sm font-medium text-dimmed">
                    Uploading...
                  </p>
                </template>
              </div>
            </template>
          </div>
        </div>

        <button v-if="failed && variant === 'fill'" type="button" class="ufu-retry mt-1.5 text-sm font-semibold" @click="emit('retry')">
          <span class="ufu-retry-text">Try again</span>
        </button>

        <UTooltip v-if="variant === 'bar'" text="Delete" :content="{ side: 'top', sideOffset: 4 }">
          <button type="button" aria-label="Delete" class="ufu-delete -mt-2 -mr-2 self-start" @click="emit('delete')">
            <UIcon name="i-lucide-trash-2" class="block size-4" />
          </button>
        </UTooltip>
      </div>

      <div v-if="variant === 'bar' && !failed" class="mt-1 flex w-full items-center gap-3">
        <div
          class="h-2 w-full overflow-hidden rounded-md bg-accented"
          role="progressbar"
          :aria-valuenow="pct"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`Uploading ${name}`"
        >
          <div class="size-full rounded-md bg-primary transition duration-75 ease-linear" :style="{ transform: `translateX(-${100 - pct}%)` }" />
        </div>
        <span class="shrink-0 text-sm font-medium text-toned tabular-nums">{{ pct }}%</span>
      </div>

      <button v-if="failed && variant === 'bar'" type="button" class="ufu-retry mt-1.5 text-sm font-semibold" @click="emit('retry')">
        <span class="ufu-retry-text">Try again</span>
      </button>

      <UTooltip v-if="variant === 'fill'" text="Delete" :content="{ side: 'top', sideOffset: 4 }">
        <button type="button" aria-label="Delete" class="ufu-delete -mt-2 -mr-2 self-start" @click="emit('delete')">
          <UIcon name="i-lucide-trash-2" class="block size-4" />
        </button>
      </UTooltip>
    </div>
  </li>
</template>

<style>
.ufu[data-variant="bar"] { box-shadow: inset 0 0 0 1px var(--ui-border); transition: box-shadow 100ms linear; }
.ufu-ring { box-shadow: inset 0 0 0 1px var(--ui-border); transition: box-shadow 100ms linear; }
.ufu[data-variant="bar"][data-failed],
.ufu[data-failed] .ufu-ring { box-shadow: inset 0 0 0 2px var(--ui-color-error-500); }
.dark .ufu[data-variant="bar"][data-failed],
.dark .ufu[data-failed] .ufu-ring { box-shadow: inset 0 0 0 2px var(--ui-color-error-400); }
.ufu-sep { display: block; width: 1px; height: 12px; border-radius: 9999px; background: var(--ui-border-accented); }

/* Their fg-success-primary, fg-error-primary, fg-quaternary and the matching text colours */
.ufu-success { color: var(--ui-color-success-600); }
.dark .ufu-success { color: var(--ui-color-success-500); }
.ufu-success-text { color: var(--ui-color-success-600); }
.dark .ufu-success-text { color: var(--ui-color-success-400); }
.ufu-error { color: var(--ui-color-error-600); }
.dark .ufu-error { color: var(--ui-color-error-500); }
.ufu-error-text, .ufu-retry { color: var(--ui-color-error-600); }
.dark .ufu-error-text, .dark .ufu-retry { color: var(--ui-color-error-400); }
.ufu-quaternary { color: var(--ui-color-neutral-400); }
.dark .ufu-quaternary { color: var(--ui-color-neutral-600); }

.ufu-retry { display: inline-flex; cursor: pointer; border-radius: 4px; outline-color: var(--ui-color-error-500); transition: color 100ms linear; }
.ufu-retry:hover { color: var(--ui-color-error-700); }
.dark .ufu-retry:hover { color: var(--ui-color-error-300); }
.ufu-retry:focus-visible { outline-style: solid; outline-width: 2px; outline-offset: 2px; }
.ufu-retry-text { text-decoration: underline; text-decoration-color: transparent; text-underline-offset: 2px; }
.ufu-retry:hover .ufu-retry-text { text-decoration-color: currentColor; }

.ufu-delete {
  position: relative;
  display: inline-flex;
  cursor: pointer;
  border-radius: 6px;
  padding: 6px;
  color: var(--ui-color-neutral-400);
  outline-color: var(--ui-color-primary-500);
  transition: background-color 100ms linear, color 100ms linear;
}
.dark .ufu-delete { color: var(--ui-color-neutral-600); }
.ufu-delete:hover { background: var(--ui-bg-muted); color: var(--ui-color-neutral-500); }
.ufu-delete:focus-visible { outline-style: solid; outline-width: 2px; outline-offset: 2px; }
</style>
