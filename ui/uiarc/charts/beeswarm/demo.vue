<script setup lang="ts">
import { computed, ref } from 'vue'
import Beeswarm from './Beeswarm.vue'
import DemoSegments from '../DemoSegments.vue'
import type { SwarmItem, SwarmMetric } from './swarm'

const METRICS: SwarmMetric[] = [
  { key: 'sales', label: 'sales', scale: 'log', format: v => `$${Math.round(v).toLocaleString('en-US')}`, formatTick: v => v < 1000 ? `$${v}` : `$${v / 1000}K` },
  { key: 'staff', label: 'Staff', scale: 'log' },
  { key: 'age', label: 'Months' },
]
const SIZES = [
  { key: 'corner', label: 'Corner shop', count: 186, sales: 135, spread: 0.68, staff: 5 },
  { key: 'high', label: 'High street', count: 79, sales: 2050, spread: 0.44, staff: 55 },
  { key: 'flagship', label: 'Flagship', count: 35, sales: 15500, spread: 0.38, staff: 380 },
]
const REGIONS = ['Benelux', 'Scandinavia', 'Iberia']
const FIRST = ['Amber', 'Birch', 'Copper', 'Dune', 'Ember', 'Fern', 'Gravel', 'Harbour', 'Indigo', 'Juniper', 'Kelp', 'Linen', 'Moss', 'North', 'Olive', 'Pebble', 'Quill', 'Rust', 'Slate', 'Timber']
const LAST = ['Bakery', 'Bikes', 'Books', 'Ceramics', 'Coffee', 'Flowers', 'Garden', 'Goods', 'Grocers', 'Lighting', 'Optics', 'Paper', 'Records', 'Tools', 'Toys']

/** The same numbers on every visit */
let seed = 29
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647
const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random())

const shops: SwarmItem[] = SIZES.flatMap(size => Array.from({ length: size.count }, () => {
  const lift = Math.max(-2.3, Math.min(2.3, normal()))
  return {
    category: size.key,
    values: {
      sales: Math.round(size.sales * Math.exp(lift * size.spread)),
      staff: Math.max(1, Math.round(size.staff * Math.exp((lift * 0.7 + normal() * 0.5) * 0.6))),
      age: Math.max(2, Math.min(76, Math.round(14 * Math.exp(normal() * 0.62)))),
    },
    groups: { size: size.label, region: REGIONS[random() < 0.43 ? 0 : random() < 0.6 ? 1 : 2]! },
  }
})).map((shop, i) => ({ ...shop, id: `shop-${i}`, label: `${FIRST[(i * 7) % 20]} ${LAST[Math.floor(i / 20) % 15]}` }))

const metric = ref('sales')
const rows = ref('all')
const by = computed(() => METRICS.find(m => m.key === metric.value)!.label)

const total = (v: number) => v < 1e6 ? `$${Number((v / 1000).toFixed(1))}K` : `$${(v / 1e6).toFixed(2)}M`
const summarize = (items: SwarmItem[], brushed: boolean) =>
  `${items.length} ${brushed ? 'selected' : 'shops'}, ${total(items.reduce((sum, i) => sum + i.values.sales!, 0))} sales`
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4.5 rounded-3xl bg-default tracking-[-0.07px] px-4 py-4.5 ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="text-sm/4 font-medium tracking-[-0.42px] text-highlighted">
        Shops
      </h3>
      <div class="flex flex-wrap gap-2">
        <DemoSegments v-model="metric" label="Metric" :options="[{ value: 'sales', label: 'Sales' }, { value: 'staff', label: 'Staff' }, { value: 'age', label: 'Age' }]" />
        <DemoSegments v-model="rows" label="Rows" :options="[{ value: 'all', label: 'All' }, { value: 'size', label: 'Size' }, { value: 'region', label: 'Region' }]" />
      </div>
    </div>
    <Beeswarm
      :data="shops"
      :metrics="METRICS"
      :metric="metric"
      :categories="SIZES"
      :group-by="rows === 'all' ? null : rows"
      :group-order="{ size: ['Flagship', 'High street', 'Corner shop'], region: REGIONS }"
      :label="`Shops by ${by}`"
      :summarize="summarize"
      :height="260"
    />
  </section>
</template>
