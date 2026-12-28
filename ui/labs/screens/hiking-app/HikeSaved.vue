<script setup lang="ts">
import { computed } from 'vue'
import HikeProfile from './HikeProfile.vue'
import { duration, kilometres, trails } from './hikeData'

const props = defineProps<{ saved: string[] }>()
const emit = defineEmits<{ open: [id: string], remove: [id: string] }>()
const list = computed(() => trails.filter(t => props.saved.includes(t.id)))
</script>

<template>
  <div class="absolute inset-0 overflow-y-auto bg-default px-5 pt-[58px] pb-24">
    <h1 class="text-[28px]/9 font-semibold tracking-tight text-highlighted">Saved</h1>
    <ul v-if="list.length" class="mt-4 grid gap-3">
      <li v-for="t in list" :key="t.id" class="relative">
        <button type="button" class="hks-row block w-full rounded-[22px] p-4 text-left" @click="emit('open', t.id)">
          <span class="block pr-10 text-[17px]/6 font-semibold text-highlighted">{{ t.name }}</span>
          <span class="block text-sm/5 text-muted tabular-nums">{{ kilometres(t.km) }} km, {{ duration(t.minutes) }} to the top</span>
          <HikeProfile :trail="t" class="mt-3 h-14" />
        </button>
        <button type="button" class="hks-round absolute top-2 right-2 size-11" :aria-label="`Remove ${t.name}`" @click="emit('remove', t.id)">
          <UIcon name="i-lucide-bookmark" class="hke-kept size-5" />
        </button>
      </li>
    </ul>
    <p v-else class="mt-2 text-[15px]/5.5 text-muted">Tap the bookmark on a trail to keep it here.</p>
  </div>
</template>
