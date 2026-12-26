<script lang="ts">
const groups: [RegExp, string][] = [
  [/^(?:jpe?g|png|gif|webp|avif|svg|bmp|tiff?|heic|img|image)$/, '#7f56d9'],
  [/^pdf$/, '#d92d20'],
  [/^(?:mp4|mov|avi|mkv|webm|mpeg|video)$/, '#155eef'],
  [/^(?:mp3|wav|aac|flac|ogg|m4a|audio)$/, '#dd2590'],
  [/^(?:docx?|rtf|txt|md|pages)$/, '#2e90fa'],
  [/^(?:xlsx?|csv|numbers)$/, '#079455'],
  [/^(?:pptx?|key)$/, '#e62e05'],
  [/^(?:zip|rar|7z|tar|gz)$/, '#535862'],
  [/^(?:fig|sketch|psd|ai|xd)$/, '#ee46bc'],
  [/^(?:ts|tsx|js|jsx|vue|html|css|json|py|rb|go|rs|java|php|sh|code)$/, '#444ce7'],
]
const code = /^(?:ts|tsx|js|jsx|vue|html|css|json|py|rb|go|rs|java|php|sh|code)$/

/** File extension from a type such as `pdf` or `image/png`, falling back to the file name */
export function fileExtension(type?: string, name?: string) {
  let ext = (type ?? '').toLowerCase()
  if (ext.includes('/')) {
    const sub = ext.split('/')[1]!.replace(/^x-/, '').replace('+xml', '')
    ext = sub === 'jpeg' ? 'jpg' : sub === 'quicktime' ? 'mov' : sub === 'mpeg' && ext.startsWith('audio') ? 'mp3' : sub
  }
  if ((!ext || ext.length > 4 || ext === 'empty') && name?.includes('.')) ext = name.split('.').pop()!.toLowerCase()
  return ext.length <= 4 && ext !== 'empty' ? ext : ''
}
</script>

<script setup lang="ts">
import { computed } from 'vue'

export interface FileTypeIconProps {
  /** An extension (`pdf`) or MIME type (`image/png`) */
  type?: string
  /** Used for the extension when `type` does not give one */
  name?: string
  /** `default` is an outlined page with a coloured label, `solid` a filled page */
  variant?: 'default' | 'solid'
  /** Lighter label colours in dark mode, as the original's dark file icons */
  themed?: boolean
}

const props = withDefaults(defineProps<FileTypeIconProps>(), { type: undefined, name: undefined, variant: 'default' })

const ext = computed(() => fileExtension(props.type, props.name))
const color = computed(() => groups.find(([re]) => re.test(ext.value))?.[1] ?? '#717680')
const isCode = computed(() => code.test(ext.value))
const label = computed(() => (isCode.value ? '' : ext.value.toUpperCase()))
const badgeW = computed(() => Math.max(18, label.value.length * 7 + 5))
</script>

<template>
  <svg viewBox="0 0 40 40" fill="none" class="ufti size-10 shrink-0" :data-variant="variant" :data-themed="themed || undefined" role="img" :aria-label="ext ? `${ext} file` : 'File'">
    <template v-if="variant === 'solid'">
      <path d="M8 0h16.5L36 11.5V36a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V4a4 4 0 0 1 4-4Z" :fill="color" />
      <path d="M24.5 0 36 11.5h-7.5a4 4 0 0 1-4-4V0Z" fill="#fff" fill-opacity="0.3" />
      <text v-if="label" x="20" y="32" text-anchor="middle" fill="#fff" font-size="8.5" font-weight="700" font-family="inherit">{{ label }}</text>
    </template>
    <template v-else>
      <path class="ufti-page" d="M11 .75h16.25l11 11V36A3.25 3.25 0 0 1 35 39.25H11A3.25 3.25 0 0 1 7.75 36V4A3.25 3.25 0 0 1 11 .75Z" stroke-width="1.5" />
      <path class="ufti-fold" d="M27 .75V8a4 4 0 0 0 4 4h7.25" stroke-width="1.5" />
      <template v-if="label">
        <rect class="ufti-badge" x="1" :width="badgeW" y="18" height="16" rx="2" :style="{ '--ufti-c': color }" />
        <text :x="1 + badgeW / 2" y="29.3" text-anchor="middle" fill="#fff" font-size="9.5" font-weight="700" font-family="inherit">{{ label }}</text>
      </template>
    </template>
    <path v-if="isCode" :d="variant === 'solid' ? 'm16 18-3.5 3.5L16 25m8-7 3.5 3.5L24 25m-2.5-9-3 11' : 'm19 17-3.5 3.5L19 24m8-7 3.5 3.5L27 24m-2.5-9-3 11'" :stroke="variant === 'solid' ? '#fff' : color" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
</template>

<style>
.ufti-page { fill: var(--ui-bg); stroke: var(--ui-border-accented); }
.ufti-fold { stroke: var(--ui-border-accented); }
.ufti-badge { fill: var(--ufti-c); }
.dark .ufti[data-themed] .ufti-badge { fill: color-mix(in oklab, var(--ufti-c) 72%, #fff); }
</style>
