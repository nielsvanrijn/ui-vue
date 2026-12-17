<script setup lang="ts">
import type { InboxWireframe } from './inbox'

defineProps<{
  kind: InboxWireframe
}>()
</script>

<!-- A variant's sketch: grey shapes standing in for the real layout -->
<template>
  <span class="ibw grid h-full w-full place-items-center" aria-hidden="true">
    <span v-if="kind === 'illustration'" class="flex flex-col items-center">
      <i class="ibw-s size-[22px] rounded-[5px]" />
      <i class="ibw-l mt-2.5 h-[3px] w-[50px] rounded-full" />
      <i class="ibw-f mt-[5px] h-[3px] w-9 rounded-full" />
      <i class="ibw-s mt-[7px] h-[7px] w-5 rounded-full" />
    </span>
    <span v-else-if="kind === 'checklist'" class="flex w-[84px] flex-col gap-[7px]">
      <i class="ibw-s h-[3px] w-9 rounded-full" />
      <span class="flex gap-1"><i class="ibw-s h-[3px] w-[22px] rounded-full" /><i class="ibw-f h-[3px] w-[40px] rounded-full" /></span>
      <span v-for="w in [44, 40, 36]" :key="w" class="flex items-center gap-2">
        <i class="ibw-s size-[5px] rounded-full" /><i class="ibw-l h-[3px] rounded-full" :style="{ width: `${w}px` }" />
      </span>
    </span>
    <span v-else-if="kind === 'chart'" class="flex w-[88px] flex-col items-center gap-1.5">
      <i class="ibw-s h-[9px] w-[52px] rounded-full" />
      <span class="flex h-9 w-full items-end justify-between">
        <i v-for="(h, i) in [14, 24, 18, 32, 22, 36]" :key="i" class="ibw-l w-[9px] rounded-[2px]" :style="{ height: `${h}px` }" />
      </span>
    </span>
    <span v-else-if="kind === 'list'" class="flex w-[84px] flex-col gap-2">
      <span v-for="w in [60, 48, 36, 24]" :key="w" class="flex items-center gap-2">
        <i class="ibw-f h-[3px] w-2 rounded-full" /><i class="ibw-l h-1 rounded-full" :style="{ width: `${w}px` }" />
      </span>
    </span>
    <span v-else class="grid w-[84px] grid-cols-3 gap-x-1.5 gap-y-[7px]">
      <i v-for="i in 12" :key="i" class="h-[3px] rounded-full" :class="i <= 3 ? 'ibw-s' : 'ibw-l'" />
    </span>
  </span>
</template>

<style>
.ibw i { display: block; }
.ibw-s { background: var(--as-faint); }
.ibw-l { background: color-mix(in srgb, var(--as-faint) 70%, transparent); }
.ibw-f { background: color-mix(in srgb, var(--as-faint) 45%, transparent); }
</style>
