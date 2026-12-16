<script setup lang="ts">
import { onMounted, ref } from 'vue'
import ToolCallCard from './ToolCallCard.vue'
import ToolCallGroup from './ToolCallGroup.vue'
import type { ToolCallStatus } from './tool-call'

const fetchStatus = ref<ToolCallStatus>('running')
const fetchStarted = ref(Date.now())
const crmStatus = ref<ToolCallStatus>('error')

function rerun() {
  fetchStatus.value = 'running'
  fetchStarted.value = Date.now()
  setTimeout(() => (fetchStatus.value = 'success'), 2400)
}
onMounted(rerun)

function retryCrm() {
  crmStatus.value = 'running'
  setTimeout(() => (crmStatus.value = 'success'), 1600)
}
</script>

<template>
  <div class="mx-auto grid max-w-xl gap-8">
    <ToolCallCard
      name="search_web"
      summary="Searched the web for 'CRM pricing 2026'"
      icon="i-lucide-globe"
      status="success"
      :duration="1240"
      :args="{ query: 'CRM pricing 2026', max_results: 5, safe_search: true }"
      :result="[
        { title: 'HubSpot pricing', url: 'https://hubspot.com/pricing', score: 0.92 },
        { title: 'Pipedrive plans', url: 'https://pipedrive.com/pricing', score: 0.87 },
        { title: 'Attio pricing', url: 'https://attio.com/pricing', score: 0.81 },
      ]"
      default-open
    />

    <ToolCallGroup default-open>
      <ToolCallCard
        name="fetch_page"
        :summary="fetchStatus === 'running' ? 'Reading hubspot.com/pricing…' : 'Read hubspot.com/pricing'"
        icon="i-lucide-file-text"
        :status="fetchStatus"
        :started-at="fetchStarted"
        :args="{ url: 'https://hubspot.com/pricing' }"
        :result="fetchStatus === 'success' ? { status: 200, words: 1832 } : undefined"
      />
      <ToolCallCard
        name="crm_lookup"
        :summary="crmStatus === 'success' ? 'Found 3 open deals' : 'Looking up open deals'"
        icon="i-lucide-database"
        :status="crmStatus"
        :duration="crmStatus === 'error' ? 830 : undefined"
        error="Rate limit exceeded – try again in 30 seconds."
        :args="{ owner: 'niels', stage: 'open' }"
        :result="crmStatus === 'success' ? { deals: 3 } : undefined"
        @retry="retryCrm"
      />
    </ToolCallGroup>

    <div>
      <UButton label="Run fetch_page again" icon="i-lucide-play" color="neutral" variant="outline" size="sm" @click="rerun" />
    </div>
  </div>
</template>
