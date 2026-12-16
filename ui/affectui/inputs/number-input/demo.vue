<script setup lang="ts">
import { ref } from 'vue'
import NumberInput from './NumberInput.vue'

const tokens = ref<number | null>(32000)
const budget = ref<number | null>(25)
const agents = ref<number | null>(3)
const temperature = ref<number | null>(0.7)
</script>

<template>
  <div class="grid w-full place-content-center px-6 py-10" style="grid-template-columns: minmax(0, 360px)">
    <form class="nmid" novalidate @submit.prevent>
      <NumberInput
        v-model="tokens"
        label="Max tokens per run"
        unit="tokens"
        locale="en-US"
        :min="1000"
        :max="200000"
        :step="1000"
        hint="The answer stops here – Page Up adds 10,000."
      />
      <NumberInput
        v-model="budget"
        label="Budget per run"
        prefix="$"
        locale="en-US"
        :min="0"
        :max="100"
        :step="5"
        :format-options="{ minimumFractionDigits: 2, maximumFractionDigits: 2 }"
        hint="Your plan allows up to $100."
      />
      <div class="nmid__row">
        <NumberInput v-model="agents" label="Parallel agents" locale="en-US" :min="1" :max="8" hint="Up to 8" />
        <NumberInput v-model="temperature" label="Temperature" locale="en-US" :min="0" :max="2" :step="0.1" hint="0 to 2" />
      </div>
    </form>
  </div>
</template>

<style>
.nmid {
  display: grid;
  gap: 16px;
  min-width: 0;
  margin: 0;
  padding: 20px;
  box-sizing: border-box;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .nmid {
  background: #141416;
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.nmid__row { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
</style>
