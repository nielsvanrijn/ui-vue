<script setup lang="ts">
import { ref } from 'vue'
import Switch from './Switch.vue'

const digest = ref(true)
const weekly = ref(false)
const quiet = ref(true)
</script>

<template>
  <div class="swd mx-auto flex w-[400px] max-w-full flex-col gap-4 py-8">
    <div class="swd-card rounded-[10px] px-4 py-1">
      <Switch v-model="digest" class="swd-row" placement="end" label="Daily digest" description="Approvals waiting, runs that finished or failed" />
      <Switch v-model="weekly" class="swd-row" placement="end" label="Weekly usage report" description="Credits spent and the busiest agents, every Monday" />
      <Switch v-model="quiet" class="swd-row" placement="end" label="Hold pushes at night" description="Mobile pushes wait until morning" />
      <Switch class="swd-row" placement="end" label="Sound on new messages" description="Needs the desktop app" disabled />
    </div>
    <Switch class="ps-1" size="sm" label="Compact rows" />
  </div>
</template>

<style>
.swd-card { background: #ffffff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.dark .swd-card { background: rgb(20, 20, 22); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); }
.swd-row { padding: 12px 0; }
.swd-row + .swd-row { box-shadow: inset 0 0.5px 0 rgba(0, 0, 0, 0.06); }
.dark .swd-row + .swd-row { box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.08); }
</style>
