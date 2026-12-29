<script setup lang="ts">
const FACTS = [
  { label: 'Cost per studio', value: '€18.40', sub: 'Limit €25' },
  { label: 'Spent', value: '€2,870', sub: 'of €3,000' },
  { label: 'New budget', value: '€4,500', sub: 'until Jan 31' },
]
const DAYS = [
  { day: 'Mon', n: 14 }, { day: 'Tue', n: 17 }, { day: 'Wed', n: 15 }, { day: 'Thu', n: 21 }, { day: 'Fri', n: 24 },
  { day: 'Sat', n: 19 }, { day: 'Sun', n: 27 },
  { day: 'Mon', n: 33, plan: true }, { day: 'Tue', n: 36, plan: true }, { day: 'Wed', n: 38, plan: true }, { day: 'Thu', n: 41, plan: true },
]
const TOP = 41
</script>

<!-- The sample's own content: figures and a small bar chart -->
<template>
  <div class="dcs-card @container rounded-[10px] px-6 pt-5 pb-5">
    <dl class="m-0 flex flex-wrap gap-x-12 gap-y-4">
      <div v-for="f in FACTS" :key="f.label">
        <dt class="text-[13px]/5 text-(--as-muted)">
          {{ f.label }}
        </dt>
        <dd class="m-0 mt-0.5 text-xl/7 font-medium text-(--as-ink) tabular-nums">
          {{ f.value }} <span class="text-[13px] font-normal text-(--as-muted)">{{ f.sub }}</span>
        </dd>
      </div>
    </dl>
    <div class="mt-9 grid grid-cols-11 gap-1 text-center text-[11px]/4 @min-[440px]:gap-2 @min-[440px]:text-xs/4" role="img" aria-label="New studios per day: 14 to 27 last week, 33 to 41 expected with the new budget">
      <div v-for="(d, i) in DAYS" :key="i" class="flex h-[236px] min-w-0 flex-col justify-end">
        <span class="mb-1.5 text-(--as-ink) tabular-nums">{{ d.n }}</span>
        <i class="dcs-bar block rounded-md" :data-plan="d.plan || undefined" :style="{ height: `${(d.n / TOP) * 190}px` }" />
        <span class="mt-1.5 text-(--as-muted)">{{ d.day }}</span>
      </div>
    </div>
    <p class="m-0 mt-4 flex flex-wrap gap-x-4 text-xs/5 text-(--as-muted)">
      <span class="flex items-center gap-2"><i class="dcs-bar size-2 rounded-[2.5px]" />New studios per day</span>
      <span class="flex items-center gap-2"><i class="dcs-bar size-2 rounded-[2.5px]" data-plan />Expected with €4,500</span>
    </p>
  </div>
</template>

<style>
.dcs-bar { background: #0190fe; }
.dark .dcs-bar { background: #4fb0fe; }
.dcs-bar[data-plan] { background: color-mix(in srgb, #0190fe 28%, var(--as-card)); }
.dark .dcs-bar[data-plan] { background: color-mix(in srgb, #4fb0fe 33%, var(--as-card)); }
</style>
