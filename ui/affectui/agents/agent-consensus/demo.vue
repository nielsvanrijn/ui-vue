<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentConsensus, { type ConsensusAgent, type ConsensusOption, type ConsensusVote } from './AgentConsensus.vue'

const agents: ConsensusAgent[] = [
  { id: 'architect', name: 'Architect', mark: [1, 0, 1, 1, 0, 1, 1, 1, 1] },
  { id: 'cost', name: 'Cost agent', mark: [1, 0, 1, 1, 1, 1, 0, 0, 0] },
  { id: 'security', name: 'Security agent', mark: [1, 1, 1, 1, 0, 1, 0, 0, 0] },
  { id: 'data', name: 'Data agent', mark: [1, 0, 1, 1, 1, 1, 0, 0, 0] },
  { id: 'ops', name: 'Ops agent', mark: [0, 1, 0, 1, 1, 1, 0, 1, 0] },
]

const options: ConsensusOption[] = [
  { id: 'clickhouse', label: 'ClickHouse', detail: 'column store', icon: 'i-lucide-columns-3' },
  { id: 'postgres', label: 'Postgres + Timescale', detail: 'self-hosted', icon: 'i-lucide-server' },
  { id: 'bigquery', label: 'BigQuery', detail: 'managed', icon: 'i-lucide-cloud' },
]

const REASON = 'keeps customer events inside our own VPC'

// Round 1 splits the board, round 2 swings two agents over; [ms after start, round, agent, option]
const steps: [at: number, round: number, agent: string, option: string][] = [
  [900, 1, 'architect', 'clickhouse'],
  [1800, 1, 'cost', 'postgres'],
  [2700, 1, 'security', 'postgres'],
  [3600, 1, 'data', 'clickhouse'],
  [4500, 1, 'ops', 'bigquery'],
  [6300, 2, 'ops', 'clickhouse'],
  [7200, 2, 'cost', 'clickhouse'],
]
const LOOP = 13500

const round = ref(1)
const votes = ref<ConsensusVote[]>([])
let timers: ReturnType<typeof setTimeout>[] = []

function play() {
  round.value = 1
  votes.value = agents.map(a => ({ agent: a.id, reason: a.id === 'security' ? REASON : undefined }))
  timers = steps.map(([at, r, agent, option]) => setTimeout(() => {
    round.value = r
    votes.value = votes.value.map(v => (v.agent === agent ? { ...v, option } : v))
  }, at))
  timers.push(setTimeout(play, LOOP))
}

onMounted(play)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <div class="mx-auto max-w-[640px]">
    <AgentConsensus
      :agents="agents"
      :options="options"
      :votes="votes"
      :round="round"
      question="Which database for the analytics events?"
    />
  </div>
</template>
