<script setup lang="ts">
import { ref } from 'vue'
import TextArea from './TextArea.vue'

const context = ref(`We're Acme, a 40-person B2B company selling scheduling software to clinics in Germany and Austria.
Common terms: MRR, churn, onboarding call, practice (= customer).
Answer in English unless someone writes in German.`)
const note = ref('')
const sent = ref(false)

function send(value: string) {
  if (!value.trim()) return
  note.value = ''
  sent.value = true
}
</script>

<template>
  <div class="py-8">
    <form class="tad mx-auto flex w-[400px] max-w-full flex-col gap-[18px] rounded-[10px] p-5" @submit.prevent>
      <TextArea
        v-model="context"
        label="Company context"
        hint="Added to every chat in this workspace."
        counter
        :maxlength="2000"
        expandable
        :expanded-rows="12"
      />
      <TextArea
        v-model="note"
        label="Note for the reviewer"
        optional
        placeholder="What should they look at first?"
        :min-rows="2"
        :hint="sent ? 'Sent – thanks!' : '⌘ Enter to send'"
        :on-submit-shortcut="send"
      />
    </form>
  </div>
</template>

<style>
.tad { background: #ffffff; box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05); }
.dark .tad { background: rgb(20, 20, 22); box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4); }
</style>
