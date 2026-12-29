<script setup lang="ts">
import { ref } from 'vue'
import MoltenMetalFinishB, { type DrawerPaint, type HandleFinish, type HandleSize } from './MoltenMetalFinishB.vue'

const finish = ref('brass')
const size = ref('160')
const paint = ref('sage')
const finishes: HandleFinish[] = [
  { value: 'brass', label: 'Polished brass', liquid: 'gold' },
  { value: 'nickel', label: 'Polished nickel', liquid: 'mercury' },
  { value: 'copper', label: 'Raw copper', liquid: 'copper' },
  { value: 'black', label: 'Black nickel', liquid: 'ink', extra: 6 },
]
const sizes: HandleSize[] = [
  { value: 'knob', label: 'Knob', width: 48, height: 48, price: 18 },
  { value: '160', label: '160 mm', width: 160, height: 32, price: 34 },
  { value: '320', label: '320 mm', width: 320, height: 32, price: 52 },
]
const paints: DrawerPaint[] = [
  { value: 'sage', label: 'Sage', color: '#5d6d63' },
  { value: 'chalk', label: 'Chalk', color: '#ddd8cd' },
  { value: 'clay', label: 'Clay', color: '#a4604a' },
  { value: 'harbour', label: 'Harbour blue', color: '#33495f' },
  { value: 'soot', label: 'Soot', color: '#2b2c2e' },
]

const add = () => new Promise<void>((resolve, reject) => {
  setTimeout(() => navigator.onLine ? resolve() : reject(new Error('Offline')), 700)
})
</script>

<template>
  <div class="mx-auto w-full max-w-210">
    <MoltenMetalFinishB
      v-model:finish="finish"
      v-model:size="size"
      v-model:paint="paint"
      title="Cabinet pull"
      description="Cast in one piece and polished by hand. Screws for fronts up to 25 mm are in the box."
      :finishes="finishes"
      :sizes="sizes"
      :paints="paints"
      own-paint
      :add="add"
    />
  </div>
</template>
