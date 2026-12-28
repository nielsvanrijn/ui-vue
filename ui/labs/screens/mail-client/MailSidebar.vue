<script setup lang="ts">
import { FOLDERS, LABELS, initials, type FolderId, type MailUser, type Place } from './data'

defineProps<{
  user: MailUser
  /** Shown at the folder; unread mail, drafts, and what lies in the trash */
  counts: Partial<Record<FolderId, number>>
}>()
const place = defineModel<Place>({ required: true })
const emit = defineEmits<{ compose: [] }>()
</script>

<template>
  <aside class="marram-side flex w-60 shrink-0 flex-col px-3 pt-4 pb-3">
    <div class="flex h-8 items-center gap-2.5 px-2">
      <svg viewBox="0 0 24 24" class="marram-accent size-6" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true">
        <path d="M2.5 20.5c4-3.2 8-3.6 11.2-2.4 2.8 1 5.3 1 7.8-.6" stroke="#c99a55" />
        <path d="M11 17.4C11 11 9.6 6.6 5.6 3.5M11.2 17.4C11.2 10.500 12.800 5.800 17 2.800M11.6 17.6c.6-4.200 3.200-7.200 8-8.100" />
      </svg>
      <span class="text-[17px]/6 font-semibold tracking-[-0.025em] text-highlighted">Marram</span>
    </div>

    <button type="button" class="marram-side-new mt-5 flex h-9 items-center gap-2 rounded-[10px] px-3 text-[13.5px] font-medium" @click="emit('compose')">
      <UIcon name="i-lucide-pen-line" class="size-4" />
      New message
      <kbd class="ml-auto font-sans text-xs opacity-70">C</kbd>
    </button>

    <nav class="mt-4" aria-label="Folders">
      <ul class="space-y-px">
        <li v-for="f in FOLDERS" :key="f.id">
          <button type="button" class="marram-side-item" :aria-current="place === f.id ? 'page' : undefined" @click="place = f.id">
            <UIcon :name="f.icon" class="size-4.5" />
            {{ f.label }}
            <span v-if="counts[f.id]" class="ml-auto text-xs tabular-nums" :class="f.id === 'inbox' ? 'marram-accent font-semibold' : 'text-dimmed'">{{ counts[f.id] }}</span>
          </button>
        </li>
      </ul>
    </nav>
    <nav class="mt-6" aria-label="Labels">
      <p class="px-2.5 pb-1.5 text-xs text-dimmed">
        Labels
      </p>
      <ul class="space-y-px">
        <li v-for="l in LABELS" :key="l.id">
          <button type="button" class="marram-side-item" :aria-current="place === `label:${l.id}` ? 'page' : undefined" @click="place = `label:${l.id}`">
            <span class="grid size-4.5 place-items-center"><span class="size-2.5 rounded-[3.5px]" :style="{ background: l.hue }" /></span>
            {{ l.label }}
          </button>
        </li>
      </ul>
    </nav>

    <div class="mt-auto flex items-center gap-2.5 px-2">
      <span class="marram-side-me size-8 shrink-0 rounded-full text-center text-xs/8 font-semibold" aria-hidden="true">{{ initials(user.name) }}</span>
      <span class="min-w-0">
        <span class="block truncate text-[13px]/4.5 font-medium text-highlighted">{{ user.name }}</span>
        <span class="block truncate text-xs/4.5 text-muted">{{ user.email }}</span>
      </span>
    </div>
  </aside>
</template>

<style>
.marram-side {
  --icon-stroke: 1.75;
}

.marram-side-new {
  color: var(--mc-on-accent);
  background: var(--mc-accent);
  transition: background-color 0.15s;
}

.marram-side-new:hover {
  background: color-mix(in oklab, var(--mc-accent), var(--ui-text-highlighted) 12%);
}

.marram-side-item {
  display: flex;
  width: 100%;
  height: 34px;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  border-radius: 9px;
  font-size: 13.5px;
  color: var(--ui-text-toned);
}

.marram-side-item:hover {
  background: color-mix(in oklab, var(--ui-text-highlighted) 5%, transparent);
}

.marram-side-item[aria-current] {
  font-weight: 500;
  color: var(--ui-text-highlighted);
  background: color-mix(in oklab, var(--ui-text-highlighted) 8%, transparent);
}

.marram-side-new:focus-visible,
.marram-side-item:focus-visible {
  outline: 2px solid var(--mc-accent);
  outline-offset: 2px;
}

.marram-side-item:focus-visible {
  outline-offset: -2px;
}

.marram-side-me {
  color: #5c3c0c;
  background: #e7c88f;
}
</style>
