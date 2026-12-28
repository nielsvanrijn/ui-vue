<script setup lang="ts">
import { euroSigned, type Entry } from './data'

defineProps<{ entry: Entry }>()
</script>

<template>
  <li class="flex items-center gap-3 px-1 py-2.5">
    <img v-if="entry.person" :src="entry.person.photo" alt="" class="size-11 rounded-full object-cover">
    <span v-else class="grid size-11 shrink-0 place-items-center rounded-full bg-elevated text-toned">
      <UIcon :name="entry.icon ?? 'i-lucide-circle'" class="size-5" />
    </span>
    <div class="min-w-0 flex-1">
      <p class="truncate text-base/5 font-medium text-highlighted">{{ entry.title }}</p>
      <p class="mt-0.5 truncate text-[14px]/5 text-muted">{{ entry.detail }}</p>
    </div>
    <p class="text-base/5 tabular-nums" :class="entry.waiting ? 'text-muted' : entry.amount > 0 ? 'fta-in font-semibold' : 'font-medium text-highlighted'">
      {{ euroSigned(entry.amount) }}
      <span v-if="entry.waiting" class="block text-right text-[13px]/4">Waiting</span>
    </p>
  </li>
</template>
