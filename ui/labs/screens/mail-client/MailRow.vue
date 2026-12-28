<script setup lang="ts">
import { computed } from 'vue'
import { LABELS, initials, type Mail } from './data'

const props = defineProps<{
  mail: Mail
  open?: boolean
  picked?: boolean
  /** Some row is picked, so every row shows its checkbox */
  picking?: boolean
  canArchive?: boolean
  forever?: boolean
}>()

const emit = defineEmits<{
  open: []
  pick: []
  archive: [e: MouseEvent]
  remove: [e: MouseEvent]
}>()

const own = computed(() => props.mail.folder === 'sent' || props.mail.folder === 'drafts')
const name = computed(() => own.value ? `To ${props.mail.to || 'nobody yet'}` : props.mail.from)
const face = computed(() => initials(own.value ? props.mail.to || '?' : props.mail.from))
// Past the greeting
const snippet = computed(() => props.mail.body.slice(props.mail.body.length > 1 ? 1 : 0).join(' '))
const label = computed(() => LABELS.find(l => l.id === props.mail.label))
</script>

<template>
  <div
    :data-row="mail.id"
    class="marram-row group absolute inset-x-2 top-0 h-[82px] rounded-xl"
    :class="{ 'marram-row-open': open, 'marram-row-picked': picked, 'marram-row-picking': picking }"
  >
    <button
      type="button"
      data-open
      class="marram-row-hit absolute inset-0 rounded-xl"
      :aria-current="open || undefined"
      :aria-label="`${mail.unread ? 'Unread. ' : ''}${name}: ${mail.subject}, ${mail.time}`"
      @click="emit('open')"
    />
    <div class="marram-row-face absolute top-3 left-3 size-9 rounded-full text-center text-[13px]/9 font-semibold" :style="{ '--mcr-hue': mail.hue }" aria-hidden="true">
      {{ face }}
    </div>
    <button type="button" role="checkbox" class="marram-row-check absolute top-3 left-3 grid size-9 place-items-center rounded-full" :aria-checked="!!picked" :aria-label="`Select ${mail.subject}`" @click="emit('pick')">
      <span class="grid size-4.5 place-items-center rounded-[5px] border">
        <UIcon v-if="picked" name="i-lucide-check" class="size-3.5" />
      </span>
    </button>

    <div class="pointer-events-none absolute top-3 right-3 left-[60px]">
      <div class="flex h-5 items-center gap-1.5 pr-14">
        <span class="truncate text-[13.5px]/5" :class="mail.unread ? 'font-semibold text-highlighted' : 'font-medium text-default'">{{ name }}</span>
        <span v-if="mail.unread" class="marram-row-dot size-[7px] shrink-0 rounded-full" />
      </div>
      <div class="truncate text-[13px]/5" :class="mail.unread ? 'font-medium text-highlighted' : 'text-toned'">
        {{ mail.subject || 'No subject' }}
      </div>
      <div class="flex h-5 items-center gap-1.5">
        <span v-if="label" class="size-[7px] shrink-0 rounded-[2.5px]" :style="{ background: label.hue }" />
        <span class="min-w-0 truncate text-[12.5px]/5 text-dimmed">{{ snippet }}</span>
        <UIcon v-if="mail.files || mail.posters" name="i-lucide-paperclip" class="ml-auto size-3.5 shrink-0 text-dimmed" />
      </div>
    </div>

    <div class="marram-row-time pointer-events-none absolute top-3 right-3 flex h-5 items-center gap-1">
      <UIcon v-if="mail.starred" name="i-lucide-star" class="marram-star size-3.5" />
      <span class="text-xs/5 text-dimmed tabular-nums">{{ mail.time }}</span>
    </div>
    <div class="marram-row-acts absolute top-1.5 right-1.5 flex">
      <button v-if="canArchive" type="button" class="marram-icon size-7" aria-label="Archive" title="Archive (E)" @click="emit('archive', $event)">
        <UIcon name="i-lucide-archive" class="size-4" />
      </button>
      <button type="button" class="marram-icon marram-hot size-7" :aria-label="forever ? 'Delete forever' : 'Delete'" :title="forever ? 'Delete forever (Del)' : 'Delete (Del)'" @click="emit('remove', $event)">
        <UIcon name="i-lucide-trash-2" class="size-4" />
      </button>
    </div>
  </div>
</template>

<style>
.marram-row {
  background: var(--mc-panel);
  --icon-stroke: 1.75;
}

.marram-row:hover {
  background: var(--mc-hover);
}

.marram-row-open,
.marram-row-open:hover {
  background: var(--mc-open);
}

.marram-row-picked,
.marram-row-picked:hover {
  background: var(--mc-picked);
}

.marram-row-hit:focus-visible,
.marram-row-check:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: -2px;
}

.marram-row-face {
  color: color-mix(in oklab, var(--mcr-hue), #000 32%);
  background: color-mix(in oklab, var(--mcr-hue) 20%, var(--mc-panel));
}

.dark .marram-row-face {
  color: color-mix(in oklab, var(--mcr-hue), #fff 38%);
  background: color-mix(in oklab, var(--mcr-hue) 24%, var(--mc-panel));
}

.marram-row-dot {
  background: var(--mc-accent);
}

.marram-row-check > span {
  color: var(--mc-on-accent);
  border-color: var(--ui-border-accented);
  background: var(--mc-panel);
}

.marram-row-check[aria-checked="true"] > span {
  border-color: var(--mc-accent);
  background: var(--mc-accent);
}

.marram-row-check,
.marram-row-acts {
  opacity: 0;
}

.marram-row-picking .marram-row-check,
.marram-row-check:focus-visible,
.marram-row-acts:focus-within,
.marram-row:has(.marram-row-hit:focus-visible) .marram-row-acts {
  opacity: 1;
}

@media (hover: hover) {
  .marram-row:hover :is(.marram-row-check, .marram-row-acts) {
    opacity: 1;
  }

  .marram-row:hover :is(.marram-row-face, .marram-row-time) {
    opacity: 0;
  }
}

.marram-row-picking .marram-row-face,
.marram-row:has(.marram-row-check:focus-visible) .marram-row-face,
.marram-row:has(.marram-row-hit:focus-visible, .marram-row-acts :focus-visible) .marram-row-time {
  opacity: 0;
}
</style>
