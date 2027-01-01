<script setup lang="ts">
import { computed, ref } from 'vue'
import Treemap from './Treemap.vue'
import DemoSegments from '../DemoSegments.vue'
import type { TreemapNode } from './treemap'

/** Sales in thousands, orders, growth and margin in percent */
type Row = [label: string, sales: number, orders: number, growth: number, margin: number]
const DEPARTMENTS: { label: string, rows: Row[] }[] = [
  { label: 'Living room', rows: [['Sofas', 15200, 3100, 22, 38], ['Armchairs', 2900, 940, 17, 41], ['Rugs', 740, 690, 35, 52]] },
  { label: 'Outdoor', rows: [['Bikes', 4700, 1050, 31, 24], ['Tents', 3300, 1280, 18, 33], ['Grills', 2600, 610, 12, 29], ['Loungers', 1500, 520, 20, 36], ['Camping', 1200, 890, 34, 42], ['Planters', 820, 760, 27, 55]] },
  { label: 'Kitchen', rows: [['Cookware', 2500, 720, 24, 37], ['Coffee', 1900, 830, 41, 31], ['Knives', 890, 340, 52, 46], ['Glasses', 780, 610, 29, 51], ['Linen', 640, 480, 44, 58]] },
  { label: 'Kids', rows: [['Toys', 1100, 540, 33, 40], ['Books', 360, 410, 15, 34], ['Prams', 310, 90, 47, 27], ['Lamps', 240, 150, 9, 49]] },
]
/** Part of the sales, and how growth and margin differ there */
const CHANNELS: [label: string, part: number, growth: number, margin: number][] = [['Web', 0.41, 5, 3], ['Stores', 0.36, -2, 1], ['Trade', 0.23, -6, -6]]

const SIZES = [{ value: 'sales', label: 'Sales' }, { value: 'orders', label: 'Orders' }]
const SHADES = [{ value: 'growth', label: 'Growth' }, { value: 'margin', label: 'Margin' }]
const size = ref('sales')
const shade = ref('growth')

const data = computed<TreemapNode>(() => ({
  id: 'all',
  label: 'All departments',
  children: DEPARTMENTS.map(d => ({
    id: d.label,
    label: d.label,
    children: d.rows.map(([label, sales, orders, growth, margin]) => ({
      id: `${d.label}/${label}`,
      label,
      children: CHANNELS.map(([channel, part, faster, richer]) => ({
        id: `${d.label}/${label}/${channel}`,
        label: channel,
        value: Math.round((size.value === 'sales' ? sales * 1000 : orders) * part),
        color: shade.value === 'growth' ? growth + faster : margin + richer,
      })),
    })),
  })),
}))

const money = (v: number) => v < 999_500 ? `$${Math.round(v / 1000)}K` : `$${(v / 1e6).toFixed(1)}M`
const count = (v: number) => v < 1000 ? String(v) : `${(v / 1000).toFixed(1)}K`
const growth = (v: number) => `${v < 0 ? '-' : '+'}${Math.abs(Math.round(v))}%`
const margin = (v: number) => `${Math.round(v)}%`
</script>

<template>
  <section class="mx-auto grid w-full max-w-163.5 gap-4.5 rounded-3xl bg-default px-4 py-4.5 tracking-[-0.07px] ring ring-default ring-inset sm:p-5.25">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h3 class="text-sm/[15.4px] font-medium tracking-[-0.42px] text-highlighted">
        {{ size === 'sales' ? 'Sales' : 'Orders' }} by department
      </h3>
      <div class="flex flex-wrap gap-2">
        <DemoSegments v-model="size" label="Size by" :options="SIZES" />
        <DemoSegments v-model="shade" label="Shade by" :options="SHADES" />
      </div>
    </div>
    <Treemap
      :data="data"
      :label="size === 'sales' ? 'Annual sales' : 'Annual orders'"
      :format-value="size === 'sales' ? money : count"
      :color-label="shade === 'growth' ? 'Growth' : 'Margin'"
      :format-color="shade === 'growth' ? growth : margin"
    />
  </section>
</template>
