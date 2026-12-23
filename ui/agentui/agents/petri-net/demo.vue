<script setup lang="ts">
import PetriNet from './PetriNet.vue'
import type { PetriPlace, PetriTransition } from './petri'

const places: PetriPlace[] = [
  { id: 'api-todo', label: 'API to build', col: 0, row: 0, tokens: 1 },
  { id: 'ui-todo', label: 'UI to build', col: 0, row: 1, tokens: 1 },
  { id: 'docs-todo', label: 'Docs to write', col: 0, row: 2, tokens: 1 },
  { id: 'api-ready', label: 'API ready', col: 2, row: 0 },
  { id: 'ui-ready', label: 'UI ready', col: 2, row: 1 },
  { id: 'docs-drafted', label: 'Docs drafted', col: 2, row: 2 },
  { id: 'tested', label: 'Tests pass', col: 4, row: 0.5 },
  { id: 'docs-approved', label: 'Docs approved', col: 4, row: 2 },
  { id: 'shipped', label: 'Shipped', col: 6, row: 1.25, kind: 'end' },
]

const transitions: PetriTransition[] = [
  { id: 'api', label: 'Build API', col: 1, row: 0, inputs: ['api-todo'], outputs: ['api-ready'], agent: { id: 'backend', name: 'Backend agent', color: '#13b3a0', mark: [0, 0, 0, 1, 0, 1, 1, 1, 1] } },
  { id: 'ui', label: 'Build UI', col: 1, row: 1, inputs: ['ui-todo'], outputs: ['ui-ready'], agent: { id: 'frontend', name: 'Frontend agent', color: '#ee3e9e', mark: [0, 1, 0, 1, 0, 1, 1, 1, 1] } },
  { id: 'docs', label: 'Write docs', col: 1, row: 2, inputs: ['docs-todo'], outputs: ['docs-drafted'], agent: { id: 'docs', name: 'Docs agent', color: '#a651f0', mark: [1, 1, 1, 0, 0, 0, 1, 1, 1] } },
  // A join – it fires only once both the API and the UI are ready
  { id: 'integrate', label: 'Integrate', col: 3, row: 0.5, inputs: ['api-ready', 'ui-ready'], outputs: ['tested'], agent: { id: 'qa', name: 'QA agent', color: 'rgba(0, 96, 226, 0.78)', mark: [1, 0, 1, 0, 0, 0, 1, 1, 1] } },
  { id: 'review', label: 'Review docs', col: 3, row: 2, inputs: ['docs-drafted'], outputs: ['docs-approved'], agent: { id: 'review', name: 'Review agent', color: '#e8b000', mark: [1, 0, 1, 0, 1, 0, 1, 0, 1] } },
  { id: 'release', label: 'Release', col: 5, row: 1.25, inputs: ['tested', 'docs-approved'], outputs: ['shipped'], agent: { id: 'release', name: 'Release agent', color: '#5fc88a', mark: [1, 1, 1, 1, 0, 1, 0, 0, 0] } },
]
</script>

<template>
  <div class="pnc-stage -m-6 flex min-h-[620px] items-center rounded-lg px-6 py-12 sm:-m-[45px] sm:px-[45px]">
    <PetriNet
      class="mx-auto w-full max-w-[756px]"
      name="Ship v2.4"
      :mark="[0, 0, 0, 1, 1, 1, 1, 0, 1]"
      :places="places"
      :transitions="transitions"
      :run="[['ui', 'docs'], 'api', 'integrate', 'review', 'release']"
    />
  </div>
</template>

<style>
/* The original's stage: Inter on a slightly cooler grey */
.pnc-stage { font-family: Inter, ui-sans-serif, system-ui, sans-serif; background: #fafafa; }
.dark .pnc-stage { background: #1f1f21; }
</style>
