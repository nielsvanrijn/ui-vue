<script setup lang="ts">
import { ref } from 'vue'
import TimePicker from './TimePicker.vue'

const runAt = ref<string | null>('09:30')
const until = ref<string | null>(null)
</script>

<template>
  <div class="grid w-full place-content-center px-6 py-16" style="grid-template-columns: minmax(0, 300px)">
    <form class="tpkd" novalidate @submit.prevent>
      <TimePicker
        v-model="runAt"
        label="Run at"
        locale="en-US"
        hint="Every weekday, in your time zone (Europe/Vienna)."
      />
      <TimePicker
        v-model="until"
        label="Don't start after"
        locale="en-US"
        :min="runAt ?? undefined"
        optional
        :step="30"
        placeholder="Any time"
        hint="A run that would start later waits for the next day."
      />
    </form>
  </div>
</template>

<style>
.tpkd {
  display: grid;
  gap: 18px;
  min-width: 0;
  margin: 0;
  padding: 20px;
  box-sizing: border-box;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .tpkd {
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
</style>
