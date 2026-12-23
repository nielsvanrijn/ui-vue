<script setup lang="ts">
import { computed, ref } from 'vue'
import Checkbox from './Checkbox.vue'

const topics = [
  { id: 'mentions', label: 'Mentions', description: 'Someone mentions you in a chat or a file' },
  { id: 'approvals', label: 'Approvals', description: 'An agent waits for your OK before it acts' },
  { id: 'summary', label: 'Weekly summary' },
]
const picked = ref<string[]>(['mentions'])
const all = computed(() => picked.value.length === topics.length)
const some = computed(() => picked.value.length > 0 && !all.value)

function toggleAll() {
  picked.value = all.value ? [] : topics.map(t => t.id)
}
function toggle(id: string, on: boolean) {
  picked.value = on ? [...picked.value, id] : picked.value.filter(x => x !== id)
}

const keep = ref(true)
const agree = ref(false)
</script>

<template>
  <div class="mx-auto w-full max-w-[360px] py-8">
    <form @submit.prevent class="rounded-[10px] bg-white p-5 text-[13px]/[1.42857] shadow-[0_0_0_0.5px_rgba(0,0,0,0.06),0_1px_1px_-1px_rgba(0,0,0,0.1),0_1px_2px_0_rgba(0,0,0,0.05)] dark:bg-[#141416] dark:shadow-[0_0_0_0.5px_rgba(255,255,255,0.1),0_1px_2px_0_rgba(0,0,0,0.4)]">
      <fieldset class="m-0 grid gap-2.5 border-0 p-0">
        <legend class="mb-2.5 p-0 text-[13px]/[1.42857] font-medium text-black/88 dark:text-white/92">
          Email me about
        </legend>
        <Checkbox label="Everything" :model-value="all" :indeterminate="some" @update:model-value="toggleAll" />
        <div class="grid gap-2.5 ps-6.5">
          <Checkbox
            v-for="t in topics"
            :key="t.id"
            :label="t.label"
            :description="t.description"
            :model-value="picked.includes(t.id)"
            @update:model-value="toggle(t.id, $event)"
          />
        </div>
      </fieldset>

      <Checkbox
        v-model="keep"
        class="mt-[18px]"
        variant="card"
        label="Keep a copy of every run"
        description="Inputs and outputs stay for 30 days, so you can replay a run."
      />

      <Checkbox
        v-model="agree"
        class="mt-[18px]"
        name="terms"
        required
        label="I agree to the terms of service"
        :error="agree ? undefined : 'Agree to the terms to continue.'"
      />
    </form>
  </div>
</template>
