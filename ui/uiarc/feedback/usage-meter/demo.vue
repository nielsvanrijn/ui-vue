<script setup lang="ts">
import { computed, ref } from 'vue'
import DemoSegments from '../../charts/DemoSegments.vue'
import UsageMeter from './UsageMeter.vue'

const START = [
  { id: 'videos', label: 'Videos', value: 4.4 },
  { id: 'designs', label: 'Designs', value: 5.2 },
  { id: 'archives', label: 'Archives', value: 2.9 },
]
/** What each upload adds: first almost full, then over the limit */
const UPLOADS = [['designs', 2.2], ['archives', 1.7], ['videos', 0.8], ['designs', 3.1]] as const
const PLANS = [{ value: '15', label: '15 GB' }, { value: '50', label: '50 GB' }]

const count = ref(0)
const plan = ref('15')
const segments = computed(() => START.map(s => ({
  ...s,
  value: UPLOADS.slice(0, count.value).reduce((sum, [id, by]) => id === s.id ? sum + by : sum, s.value),
})))
function reset() {
  count.value = 0
  plan.value = '15'
}
</script>

<template>
  <section class="mx-auto grid w-full max-w-140 gap-4.5 rounded-3xl border border-default bg-default p-5 max-sm:gap-4 max-sm:p-4">
    <UsageMeter class="max-sm:gap-3" label="Team drive" unit="GB" :limit="Number(plan)" :segments="segments" />
    <div class="flex flex-wrap items-center justify-between gap-3 border-t border-default pt-4.5 max-sm:pt-4">
      <div class="flex gap-2">
        <button type="button" class="arc-um-demo arc-um-add" :disabled="count === UPLOADS.length" @click="count++">
          <UIcon name="i-hugeicons-upload-04" class="size-4" />
          Add files
        </button>
        <button type="button" class="arc-um-demo arc-um-reset" :disabled="!count && plan === '15'" @click="reset">
          <UIcon name="i-hugeicons-rotate-ccw" class="size-4" />
          Reset
        </button>
      </div>
      <DemoSegments v-model="plan" :options="PLANS" label="Plan" />
    </div>
  </section>
</template>

<style>
.arc-um-demo {
  --icon-stroke: 1.6;
  --arc-um-step: black;
  --arc-um-by: 9%;
  display: inline-flex;
  height: 32px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: 13px;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  outline-offset: 2px;
  transition: background-color 0.14s var(--arc-ease-standard), color 0.14s var(--arc-ease-standard), scale 0.24s var(--arc-ease-spring);
}
.dark .arc-um-demo { --arc-um-step: white; --arc-um-by: 8%; }
.arc-um-add { background: var(--arc-accent); color: #fff; }
.arc-um-add:disabled { opacity: 0.52; }
.arc-um-add:enabled:hover { background: color-mix(in oklab, var(--arc-accent) calc(100% - var(--arc-um-by)), var(--arc-um-step)); }
.arc-um-reset { border-color: color-mix(in oklab, var(--ui-border) 60%, var(--ui-bg)); background: var(--ui-bg); color: var(--ui-text-highlighted); }
.arc-um-reset:enabled:hover { background: color-mix(in oklab, var(--ui-bg) calc(100% - var(--arc-um-by) / 2), var(--arc-um-step)); }
.arc-um-reset:disabled { background: color-mix(in oklab, var(--ui-text-highlighted) 3%, var(--ui-bg)); color: var(--ui-text-muted); }
.arc-um-demo:enabled { cursor: pointer; }
.arc-um-demo:disabled { cursor: not-allowed; }
.arc-um-demo:enabled:active { scale: 0.97; }
.arc-um-demo:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent-strong) 72%, transparent); }
</style>
