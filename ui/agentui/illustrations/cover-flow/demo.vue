<script setup lang="ts">
import CoverFlow, { type CoverFlowItem } from './CoverFlow.vue'

const gradients: [string, string, string][] = [
  ['Stone', '#F4F4F5', '#D4D4D8'],
  ['Mint', '#F0FBF7', '#B6E4D3'],
  ['Sky', '#EFF6FF', '#BCD6FB'],
  ['Sage', '#F0F7F2', '#BFDCC8'],
  ['Blush', '#FDF2F8', '#F5B5D6'],
  ['Sand', '#FDFAF3', '#EAD9B8'],
  ['Lilac', '#F5F3FF', '#CDC3F5'],
  ['Ice', '#F0FAFF', '#B8E0F0'],
  ['Peach', '#FFF7ED', '#F6C9A4'],
  ['Mist', '#F8FAFC', '#CBD5E1'],
]
const items: (CoverFlowItem & { from: string, to: string })[] = gradients.map(([title, from, to]) => ({
  id: title,
  title,
  subtitle: `${from} → ${to}`,
  from,
  to,
}))
</script>

<template>
  <div class="-mx-6 sm:-mx-[45px]">
    <CoverFlow :items="items" :item-width="240" :item-height="320" aria-label="Gradient collection">
      <template #cover="{ item }">
        <div class="size-full" :style="{ background: `linear-gradient(160deg, ${(item as typeof items[number]).from}, ${(item as typeof items[number]).to})` }" />
      </template>
    </CoverFlow>
  </div>
</template>
