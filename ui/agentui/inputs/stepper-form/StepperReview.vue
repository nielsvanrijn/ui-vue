<script setup lang="ts">
import type { StepperReviewRow } from './stepper'

defineProps<{
  rows: StepperReviewRow[]
  /** Pass goTo from the step's slot – rows with a step get an Edit link */
  onEdit?: (step: string | number) => void
}>()
</script>

<template>
  <dl class="stp-review m-0 overflow-hidden rounded-lg">
    <div
      v-for="(r, i) in rows"
      :key="i"
      class="stp-review-row grid grid-cols-[96px_1fr_auto] items-start gap-3 py-2.5 pr-2 pl-3"
      :class="i > 0 && 'border-t border-[var(--stp-line)]'"
    >
      <dt class="pt-px text-xs leading-5 text-[var(--stp-dim)]">
        {{ r.label }}
      </dt>
      <dd class="m-0 min-w-0 break-words text-[var(--stp-strong)]">
        {{ r.value }}<span v-if="r.aside" class="text-[var(--stp-dim)]"> · {{ r.aside }}</span>
        <span v-if="r.detail" class="block text-xs leading-4 text-[var(--stp-dim)]">{{ r.detail }}</span>
      </dd>
      <button
        v-if="onEdit && r.step !== undefined"
        type="button"
        class="stp-edit -mt-px -mb-[3px] inline-flex h-6 cursor-pointer items-center rounded-md px-2 text-xs leading-4 font-medium text-[var(--stp-muted)] outline-none pointer-coarse:h-9"
        :aria-label="`Edit ${r.label.toLowerCase()}`"
        @click="onEdit(r.step)"
      >
        Edit
      </button>
      <span v-else />
    </div>
  </dl>
</template>

<style>
.stp-review { box-shadow: var(--stp-sh); }
.stp-edit { transition: background-color 100ms ease, color 100ms ease; }
.stp-edit:hover { background: var(--stp-hover); color: var(--stp-strong); }
.stp-edit:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
@container (max-width: 419px) {
  .stp-review-row { grid-template-columns: 1fr auto; }
  .stp-review-row dt { grid-column: 1 / -1; padding-top: 0; }
}
</style>
