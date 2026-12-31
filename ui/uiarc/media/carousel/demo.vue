<script setup lang="ts">
import Carousel from './Carousel.vue'
import ProductArt from './ProductArt.vue'
import type { Product } from './ProductArt.vue'

const PRODUCTS: { kind: Product, name: string, detail: string, price: string }[] = [
  { kind: 'vase', name: 'Terracotta vase', detail: 'Hand thrown', price: '$1,120' },
  { kind: 'lamp', name: 'Moon table lamp', detail: 'Brass and opal', price: '$580' },
  { kind: 'cushion', name: 'Wool cushion', detail: 'Rust, 60 × 60 cm', price: '$140' },
  { kind: 'bottle', name: 'Amber bottle', detail: 'Blown glass, 1 L', price: '$75' },
  { kind: 'print', name: 'Hills at dawn', detail: 'Oak frame, 50 × 70 cm', price: '$210' },
]
</script>

<template>
  <Carousel label="From the autumn collection" class="mx-auto max-w-163.5" :default-index="1" slide-size="min(74cqw, 256px)" :interval="5000" :slide-label="(i, count) => `${PRODUCTS[i]!.name}, ${i + 1} of ${count}`">
    <article v-for="p in PRODUCTS" :key="p.kind" class="group grid gap-3">
      <div class="relative aspect-square overflow-hidden rounded-[1.25rem] bg-muted after:absolute after:inset-0 after:rounded-[inherit] after:border after:border-default/60">
        <ProductArt :kind="p.kind" :alt="p.name" />
      </div>
      <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-px px-1 tracking-[-0.005em] transition-opacity duration-140 group-in-inert:opacity-0">
        <h4 class="self-center truncate text-[13px]/[1.1] font-medium text-highlighted">
          {{ p.name }}
        </h4>
        <span class="text-[13px]/[1.45] text-highlighted tabular-nums">{{ p.price }}</span>
        <p class="col-span-2 text-xs/[1.45] text-muted">
          {{ p.detail }}
        </p>
      </div>
    </article>
  </Carousel>
</template>
