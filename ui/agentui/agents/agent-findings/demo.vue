<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import AgentFindings, { type Finding, type FindingAgent } from './AgentFindings.vue'

const START: FindingAgent[] = [
  { id: 'auditor', name: 'Auditor', model: 'Opus 5.5', avatar: 'i-logos-claude-icon', step: 'Tracing calls in Vault.withdraw', done: 0, total: 24 },
  { id: 'fuzzer', name: 'Fuzzer', model: 'GPT-6', avatar: 'i-simple-icons-openai', step: 'Fuzzing transfer with 10k inputs', done: 0, total: 18 },
  { id: 'prover', name: 'Prover', model: 'Gemini 3.8 Pro', avatar: 'i-simple-icons-googlegemini', step: 'Proving totalSupply invariant', done: 0, total: 12 },
  { id: 'gas', name: 'Gas review', model: 'Sonnet 5.5', avatar: 'i-logos-claude-icon', step: 'Profiling storage reads', done: 0, total: 10 },
]

// Seconds into the loop at which each agent finishes a check
const TICKS: Record<string, number[]> = {
  auditor: [1.32, 2.24, 3.26, 4.29, 5.3, 6.32, 7.54, 8.56, 9.58, 10.49, 11.53, 12.55, 13.77, 14.78, 15.8, 16.82, 17.74, 18.75, 19.97, 20.99, 22.01, 23.02, 24.04, 25.06],
  fuzzer: [1.53, 2.75, 3.98, 5.51, 6.73, 8.05, 9.58, 10.8, 12.03, 13.57, 14.78, 16.01, 17.53, 18.75, 19.97, 21.5, 22.82, 24.04],
  prover: [2.24, 4.49, 6.53, 8.76, 11.01, 13.06, 15.3, 17.53, 19.57, 21.8, 24.04],
  gas: [1.73, 3.57, 5.3, 7.03, 8.56, 10.29, 12.03, 13.77, 15.5, 17.03],
}
const STEPS: Record<string, [number, string][]> = {
  auditor: [[6.32, 'Checking access control on mint'], [12.55, 'Reading upgrade paths'], [18.75, 'Comparing roles with the spec']],
  fuzzer: [[6.02, 'Replaying failed sequences'], [12.03, 'Shrinking a failing case'], [18.04, 'Fuzzing the oracle feed']],
  prover: [[8.76, 'Checking balance conservation'], [17.53, 'Bounding loop iterations']],
  gas: [[5.81, 'Packing struct slots'], [11.53, 'Checking loop costs']],
}
const FOUND: [number, Omit<Finding, 'id' | 'at'>][] = [
  [2.04, { agentId: 'auditor', title: 'Reentrancy in withdraw()', severity: 'critical', location: 'Vault.sol:142' }],
  [4.49, { agentId: 'fuzzer', title: 'Return value of transfer not checked', severity: 'warning', location: 'Token.sol:88' }],
  [7.03, { agentId: 'gas', title: 'Loop reads storage on every pass', severity: 'note', location: 'Pool.sol:61' }],
  [9.58, { agentId: 'auditor', title: 'Owner can mint without a cap', severity: 'warning', location: 'Token.sol:31' }],
  [12.03, { agentId: 'prover', title: 'totalSupply can differ from the sum of balances', severity: 'critical', location: 'Token.sol:204' }],
  [14.99, { agentId: 'fuzzer', title: 'Price used without a staleness check', severity: 'warning', location: 'Oracle.sol:57' }],
  [18.55, { agentId: 'prover', title: 'Loop bound depends on user input', severity: 'note', location: 'Vault.sol:96' }],
]
const LOOP = 26.07

const agents = ref<FindingAgent[]>(START)
const findings = ref<Finding[]>([])

let timer: ReturnType<typeof setInterval> | undefined
let loopStart = 0
let lastT = 0
let run = 0

function reset() {
  run++
  loopStart = performance.now()
  lastT = -1
  agents.value = START.map(a => ({ ...a }))
  findings.value = [{ id: `f0-${run}`, agentId: 'gas', title: 'Constant could be immutable', severity: 'note', location: 'Pool.sol:12', at: Date.now() - 40_000 }]
}

function advance() {
  const t = (performance.now() - loopStart) / 1000
  if (t >= LOOP) return reset()
  const passed = (at: number) => at > lastT && at <= t
  let changed = false
  const next = agents.value.map((a) => {
    const done = a.done + TICKS[a.id]!.filter(passed).length
    const step = STEPS[a.id]!.filter(([at]) => passed(at)).at(-1)?.[1] ?? a.step
    if (done === a.done && step === a.step) return a
    changed = true
    return { ...a, done, step }
  })
  if (changed) agents.value = next
  const found = FOUND.filter(([at]) => passed(at))
  if (found.length) findings.value = [...findings.value, ...found.map(([at, f]) => ({ ...f, id: `${at}-${run}`, at: Date.now() }))]
  lastT = t
}

onMounted(() => {
  reset()
  timer = setInterval(advance, 50)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="mx-auto max-w-[40rem]">
    <AgentFindings :agents="agents" :findings="findings">
      <template #avatar="{ agent }">
        <UIcon
          v-if="agent.id === 'prover'"
          :name="agent.avatar!"
          class="size-3.5"
          style="background: linear-gradient(45deg, #1c7dff, #1c69ff 52%, #b04dff)"
        />
        <UIcon v-else :name="agent.avatar ?? 'i-lucide-bot'" class="afd-strong size-3.5" />
      </template>
    </AgentFindings>
  </div>
</template>
