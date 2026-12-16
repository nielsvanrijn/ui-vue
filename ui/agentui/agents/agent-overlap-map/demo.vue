<script setup lang="ts">
import { ref } from 'vue'
import AgentOverlapMap, { type OverlapConflict, type OverlapPerson, type OverlapSide } from './AgentOverlapMap.vue'

const people: OverlapPerson[] = [
  { id: 'lena', name: 'Lena Vogel', note: 'Billing emails' },
  { id: 'priya', name: 'Priya Nair', note: 'Pricing page and plan limits' },
  { id: 'ava', name: 'Ava Chen', note: 'Design tokens' },
  { id: 'elif', name: 'Elif Demir', note: 'Checkout flow' },
  { id: 'sam', name: 'Sam Okoro', note: 'Search and the API client' },
  { id: 'marco', name: 'Marco Rossi', note: 'Plans and entitlements' },
  { id: 'tom', name: 'Tom Becker', note: 'Settings pages' },
  { id: 'noah', name: 'Noah Kim', note: 'Onboarding emails' },
  { id: 'jonas', name: 'Jonas Weber', note: 'Onboarding flow' },
]

// Each agent's mark: colour and squares
const marks: Record<string, Pick<OverlapSide, 'color' | 'pattern'>> = {
  'lena::Codex': { color: 'purple', pattern: '111101111' },
  'priya::Claude Code': { color: 'blue', pattern: '010111101' },
  'ava::Claude Code': { color: 'pink', pattern: '111010111' },
  'elif::Gemini CLI': { color: 'purple', pattern: '101000111' },
  'sam::Claude Code': { color: 'green', pattern: '000111101' },
  'marco::Gemini CLI': { color: 'orange', pattern: '111010010' },
  'sam::Codex': { color: 'cyan', pattern: '000111101' },
  'tom::Claude Code': { color: 'cyan', pattern: '101010101' },
  'noah::Codex': { color: 'blue', pattern: '111000111' },
}
const side = (personId: string, agentName: string, harness: string): OverlapSide => ({ personId, agentName, harness, ...marks[`${personId}::${agentName}`] })
const cc = (personId: string) => side(personId, 'Claude Code', 'claude-code')
const codex = (personId: string) => side(personId, 'Codex', 'codex')
const gemini = (personId: string) => side(personId, 'Gemini CLI', 'gemini')

const conflicts: OverlapConflict[] = [
  { id: 'c1', label: 'Contradicts', severity: 'high', title: 'Priya’s agent raises the Pro limit to 50 seats while Lena’s keeps 25 in the emails', sides: [cc('priya'), codex('lena')] },
  { id: 'c2', label: 'Same files', severity: 'high', title: 'Lena’s, Marco’s and Sam’s agents all rewrite billing/plans.ts', sides: [codex('lena'), gemini('marco'), codex('sam')] },
  { id: 'c3', label: 'Contradicts', severity: 'high', title: 'Elif’s agent removes the yearly toggle that Marco’s agent just made the default', sides: [gemini('elif'), gemini('marco')] },
  { id: 'c4', label: 'Out of sync', severity: 'medium', title: 'Priya’s pricing page uses plan names Marco’s agent renamed an hour ago', sides: [cc('priya'), gemini('marco')] },
  { id: 'c5', label: 'Same work', severity: 'medium', title: 'Priya’s and Sam’s agents both add a seat counter to the header', sides: [cc('priya'), cc('sam')] },
  { id: 'c6', label: 'Same work', severity: 'medium', title: 'Elif’s and Noah’s agents both write the trial-ending email', sides: [gemini('elif'), codex('noah')] },
  { id: 'c7', label: 'Same files', severity: 'low', title: 'Ava’s and Sam’s agents touch tokens/colors.css', sides: [cc('ava'), codex('sam')] },
  { id: 'c8', label: 'Same files', severity: 'low', title: 'Ava’s and Tom’s agents both edit the settings layout', sides: [cc('ava'), cc('tom')] },
]

const harnesses = {
  'claude-code': { name: 'Claude Code', logo: 'i-logos-claude-icon' },
  'codex': { name: 'Codex', logo: 'i-simple-icons-openai' },
  'gemini': { name: 'Gemini CLI', logo: 'i-selfhst-google-gemini' },
}

const selected = ref<string | null>(null)
</script>

<template>
  <div class="mx-auto max-w-[720px]">
    <AgentOverlapMap v-model:selected-conflict-id="selected" :people="people" :conflicts="conflicts" :harnesses="harnesses" />
  </div>
</template>
