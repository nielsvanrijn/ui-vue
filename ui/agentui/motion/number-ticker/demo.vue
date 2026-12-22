<script setup lang="ts">
import { ref } from 'vue'
import NumberTicker from './NumberTicker.vue'

const revenue = ref(48240)
const delta = ref(0.124)
const money: Intl.NumberFormatOptions = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }
const percent: Intl.NumberFormatOptions = { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'always' }

const rand = (min: number, max: number) => min + Math.random() * (max - min)
function step(dir: 1 | -1) {
  revenue.value = Math.max(0, revenue.value + dir * Math.round(rand(800, 5600)))
  delta.value = Math.round((delta.value + dir * rand(0.012, 0.03)) * 1000) / 1000
}
</script>

<template>
  <div class="ntkd-card mx-auto w-[300px] max-w-full rounded-2xl border px-5 pt-5 pb-4 text-[13px]/[18.571px]">
    <div class="flex items-baseline justify-between gap-3 leading-[18px]">
      <span class="font-medium">Revenue</span>
      <span class="text-[#8f8f8f]">This month</span>
    </div>
    <div class="mt-2.5 text-[38px]/[38px] font-semibold tracking-[-0.03em]">
      <NumberTicker :value="revenue" :format="money" locale="en-US" />
    </div>
    <div class="mt-3 flex items-center gap-2 text-[12.5px]/[18.571px]">
      <span class="ntkd-delta flex h-[22px] items-center gap-1 rounded-full pr-2 pl-[7px] font-medium" :data-down="delta < 0 || undefined">
        <UIcon :name="delta < 0 ? 'i-lucide-arrow-down' : 'i-lucide-arrow-up'" class="size-2.5" />
        <NumberTicker :value="delta" :format="percent" locale="en-US" :delay="150" :duration="700" />
      </span>
      <span class="text-[#8f8f8f]">vs last month</span>
    </div>
    <div class="ntkd-actions mt-[18px] flex gap-1.5 border-t pt-3.5">
      <button type="button" class="ntkd-btn h-[30px] flex-1 rounded-[9px] px-3 text-[15px]/[15px] font-medium" aria-label="Decrease revenue" @click="step(-1)">
        −
      </button>
      <button type="button" class="ntkd-btn h-[30px] flex-1 rounded-[9px] px-3 text-[15px]/[15px] font-medium" aria-label="Increase revenue" @click="step(1)">
        +
      </button>
    </div>
  </div>
</template>

<style>
.ntkd-card { color: #171717; background: #fff; border-color: #e5e5e5; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }
.dark .ntkd-card { color: #ededed; background: #232326; border-color: rgba(255, 255, 255, 0.08); }
.ntkd-actions { border-color: #f0f0f0; }
.dark .ntkd-actions { border-color: rgba(255, 255, 255, 0.08); }
.ntkd-delta { color: #15803d; background: #e9f9ef; }
.dark .ntkd-delta { color: #4ade80; background: rgba(34, 197, 94, 0.14); }
.ntkd-delta[data-down] { color: #b91c1c; background: #fdecec; }
.dark .ntkd-delta[data-down] { color: #f87171; background: rgba(239, 68, 68, 0.14); }
.ntkd-btn { background: #fff; box-shadow: 0 0 0 1px #e5e5e5; cursor: pointer; }
.dark .ntkd-btn { background: #2c2c30; box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.1); }
</style>
