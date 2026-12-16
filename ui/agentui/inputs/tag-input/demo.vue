<script setup lang="ts">
import { ref } from 'vue'
import TagInput from './TagInput.vue'

const people = ref(['maya@acme.com', 'jonas@acme.com'])
const labels = ref(['Onboarding', 'Q4 launch'])

const email = (t: string) => t.trim().toLowerCase()
const isEmail = (t: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) || `“${t}” doesn't look like an email address.`
</script>

<template>
  <div class="py-8">
    <form class="tgd mx-auto flex w-[400px] max-w-full flex-col gap-[18px] rounded-[10px] p-5" @submit.prevent>
      <TagInput
        v-model="people"
        label="Invite people"
        hint="Paste a whole list – commas, spaces or new lines."
        placeholder="name@company.com"
        :normalize="email"
        :validate="isEmail"
        split-on-space
        :max="10"
        avatar
      />
      <TagInput
        v-model="labels"
        label="Labels"
        optional
        hint="Press Enter or a comma after each one."
      />
    </form>
  </div>
</template>

<style>
.tgd { background: #ffffff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.dark .tgd { background: rgb(20, 20, 22); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); }
</style>
