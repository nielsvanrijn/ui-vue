<script setup lang="ts">
import { computed, ref } from 'vue'
import FormField from './FormField.vue'

const name = ref('Release notes writer')
const model = ref('Claude Sonnet')
const budget = ref('140')
const brief = ref('Summarise merged pull requests for the changelog.')
const budgetError = computed(() => {
  const v = budget.value.trim()
  if (!v) return 'Enter an amount.'
  const n = Number(v)
  if (Number.isNaN(n) || n < 0) return 'Use a number, like 40.'
  return n > 100 ? 'Your plan allows up to $100 per run.' : undefined
})
</script>

<template>
  <div class="grid w-full place-content-center py-1.5" style="grid-template-columns: minmax(0, 360px)">
    <form class="ffd" novalidate @submit.prevent>
      <FormField label="Agent name" required :counter="`${name.length}/40`">
        <input v-model="name" class="ffd__input" maxlength="40">
      </FormField>

      <FormField label="Model" hint="Opus thinks longer and costs more.">
        <select v-model="model" class="ffd__input ffd__select">
          <option>Claude Sonnet</option>
          <option>Claude Opus</option>
          <option>Claude Haiku</option>
        </select>
      </FormField>

      <FormField label="Budget per run" hint="In US dollars – the run stops once it's spent." :error="budgetError">
        <input v-model="budget" class="ffd__input" inputmode="decimal">
      </FormField>

      <FormField label="Brief" optional :counter="`${brief.length}/280`">
        <textarea v-model="brief" class="ffd__input ffd__area" rows="2" maxlength="280" />
      </FormField>
    </form>
  </div>
</template>

<style>
.ffd {
  --ffd-card: #ffffff;
  --ffd-ink: rgba(0, 0, 0, 0.88);
  --ffd-edge: rgba(0, 0, 0, 0.08);
  --ffd-edge-hover: rgba(0, 0, 0, 0.13);
  --ffd-edge-focus: rgba(0, 0, 0, 0.28);
  --ffd-drop: 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --ffd-danger: rgba(240, 68, 56, 0.55);
  --ffd-danger-focus: rgba(229, 72, 77, 0.8);
  --ffd-chevron: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='rgba(0,0,0,0.45)' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m18 9-6 6-6-6'/%3E%3C/svg%3E");

  display: grid;
  gap: 16px;
  min-width: 0;
  margin: 0;
  padding: 20px;
  box-sizing: border-box;
  border-radius: 10px;
  background: var(--ffd-card);
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
}
.dark .ffd {
  --ffd-card: #141416;
  --ffd-input: #1c1c1e;
  --ffd-ink: rgba(255, 255, 255, 0.9);
  --ffd-edge: rgba(255, 255, 255, 0.14);
  --ffd-edge-hover: rgba(255, 255, 255, 0.2);
  --ffd-edge-focus: rgba(255, 255, 255, 0.3);
  --ffd-drop: 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --ffd-danger: rgba(255, 107, 95, 0.5);
  --ffd-danger-focus: rgba(255, 107, 95, 0.7);
  /* Kept dark on purpose: the original shows the same faint chevron in dark mode */
  box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.ffd__input {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  margin: 0;
  padding: 0 10px;
  border: 0;
  border-radius: 7px;
  outline: 0;
  background: var(--ffd-input, var(--ffd-card));
  font: inherit;
  font-size: 13px;
  color: var(--ffd-ink);
  box-shadow: 0 0 0 0.5px var(--ffd-edge), var(--ffd-drop);
  transition: box-shadow 140ms;
}
.ffd__input:hover { box-shadow: 0 0 0 0.5px var(--ffd-edge-hover), var(--ffd-drop); }
.ffd__input:focus { box-shadow: 0 0 0 1px var(--ffd-edge-focus), var(--ffd-drop); }
.ffd__input[aria-invalid="true"] { box-shadow: 0 0 0 1px var(--ffd-danger), var(--ffd-drop); }
.ffd__input[aria-invalid="true"]:focus { box-shadow: 0 0 0 1px var(--ffd-danger-focus), var(--ffd-drop); }
.ffd__area { height: auto; padding: 6px 10px; line-height: 20px; resize: none; }
.ffd__select { appearance: none; padding-right: 30px; background-image: var(--ffd-chevron); background-repeat: no-repeat; background-position: right 10px center; }
.dark .ffd__select option { color: #ededed; background: #1c1c1e; }
@media (pointer: coarse) {
  .ffd__input { height: 40px; font-size: 16px; }
  .ffd__area { height: auto; }
}
</style>
