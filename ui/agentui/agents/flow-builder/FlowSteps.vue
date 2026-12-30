<script setup lang="ts">
import { computed, h, inject } from 'vue'
import FlowMark from './FlowMark.vue'
import { FLOW, formatSeconds, ICONS, KIND_LABEL, STATUS_LABEL, type FlowStatus, type FlowStep } from './flow'

const props = defineProps<{
  steps: FlowStep[]
  /** Path id, null at the top level */
  path?: string | null
  /** Name of the path, for the + labels */
  label?: string
  /** The whole path was skipped */
  skipped?: boolean
  /** Running index for the staggered entrance */
  offset?: number
}>()

const flow = inject(FLOW)!
const pathId = computed(() => props.path ?? null)

function statusOf(s: FlowStep): FlowStatus {
  return flow.status.value[s.id] ?? (props.skipped ? 'skipped' : 'idle')
}

/** The line above step i: running while that step runs, done once it ran */
function flowInto(i: number) {
  const s = props.steps[i]
  if (!s) {
    const last = props.steps.at(-1)
    return props.skipped ? 'skipped' : last && statusOf(last) === 'done' ? 'done' : undefined
  }
  const st = statusOf(s)
  return st === 'idle' ? undefined : st
}

function addLabel(i: number) {
  if (i === 0) return props.label ? `Add a step at the start of ${props.label}` : 'Add a step at the start'
  return `Add a step after ${props.steps[i - 1]!.title}`
}

// Draws the time by itself, so the running clock leaves the steps alone
const StepTime = (p: { id: string }) => {
  const ms = flow.elapsed(p.id)
  return h('span', { class: 'flb-num' }, ms == null ? '–' : formatSeconds(ms))
}
StepTime.props = ['id']

const lastIsBranch = computed(() => !!props.steps.at(-1)?.paths)
const at = (i: number) => (props.offset ?? 0) + i
</script>

<template>
  <div class="flb-list">
    <div v-for="(s, i) in steps" :key="s.id" class="flb-item">
      <div v-if="i > 0 || label" class="flb-link" :data-flow="flowInto(i)" :data-dot="(i > 0 && !steps[i - 1]!.paths) || undefined" :style="{ '--flb-i': at(i) }">
        <i v-if="i > 0 && !steps[i - 1]!.paths" class="flb-dot" />
        <button
          type="button"
          class="flb-plus"
          :aria-label="addLabel(i)"
          aria-haspopup="menu"
          :aria-expanded="flow.menuFor.value === `${pathId}:${i}`"
          @click="flow.openMenu($event.currentTarget as HTMLElement, pathId, i)"
        >
          <UIcon name="i-hugeicons-plus-sign" class="size-3" aria-hidden="true" />
        </button>
      </div>

      <button
        type="button"
        class="flb-step"
        :data-step-id="s.id"
        :data-kind="s.kind"
        :data-status="statusOf(s)"
        :aria-pressed="flow.selected.value === s.id"
        :style="{ '--flb-i': at(i) }"
        @click="flow.toggle(s.id)"
        @keydown="flow.onStepKey($event, s, pathId)"
      >
        <span v-if="statusOf(s) === 'running'" class="flb-glow" aria-hidden="true"><i /><i /><i /></span>
        <span class="flb-top">
          <span class="flb-tile" :data-kind="s.kind">
            <FlowMark v-if="s.kind === 'agent'" :id="s.id" :cells="s.mark" :working="statusOf(s) === 'running'" />
            <UIcon v-else :name="ICONS[s.icon ?? (s.kind === 'branch' ? 'branch' : s.kind === 'wait' ? 'wait' : s.kind === 'trigger' ? 'flash' : 'task')]" mode="svg" class="size-3.5" />
          </span>
          <span class="flb-text">
            <span class="flb-title" :title="s.title">{{ s.title }}</span>
            <span v-if="s.detail" class="flb-detail">{{ s.detail }}</span>
          </span>
          <span :key="statusOf(s)" class="flb-tag" :data-status="statusOf(s)">
            <span v-if="statusOf(s) === 'running'" class="flb-spin" aria-hidden="true" />
            <UIcon v-else-if="statusOf(s) === 'done'" name="i-hugeicons-tick-02" class="size-[11px]" aria-hidden="true" />
            {{ statusOf(s) === 'idle' ? KIND_LABEL[s.kind] : STATUS_LABEL[statusOf(s)] }}
          </span>
        </span>
        <span v-if="s.note" class="flb-act" :title="s.note"><span class="flb-band"><span class="flb-words">{{ s.note }}</span></span></span>
        <span class="flb-meter-row" aria-hidden="true">
          <span class="flb-meter"><i /></span>
          <StepTime :id="s.id" />
        </span>
      </button>

      <div v-if="s.paths" class="flb-fork" :data-flow="statusOf(s) === 'done' ? 'done' : undefined" :style="{ '--flb-i': at(i) + 1 }">
        <i class="flb-dot" />
        <div class="flb-lanes">
          <div
            v-for="(p, k) in s.paths"
            :key="p.id"
            class="flb-lane"
            :data-edge="s.paths.length === 1 ? 'only' : k === 0 ? 'first' : k === s.paths.length - 1 ? 'last' : undefined"
            :data-skipped="(skipped || flow.status.value[p.id] === 'skipped') || undefined"
          >
            <span class="flb-path" :title="p.label">{{ p.label }}</span>
            <FlowSteps
              :steps="p.steps"
              :path="p.id"
              :label="p.label"
              :skipped="skipped || flow.status.value[p.id] === 'skipped'"
              :offset="at(i) + 2"
            />
          </div>
        </div>
      </div>
    </div>

    <div
      v-if="!lastIsBranch"
      class="flb-link flb-link--end"
      :data-flow="flowInto(steps.length)"
      :data-dot="steps.length > 0 || undefined"
      :style="{ '--flb-i': at(steps.length) }"
    >
      <i v-if="steps.length" class="flb-dot" />
      <button
        type="button"
        class="flb-plus"
        :aria-label="steps.length ? addLabel(steps.length) : addLabel(0)"
        aria-haspopup="menu"
        :aria-expanded="flow.menuFor.value === `${pathId}:${steps.length}`"
        @click="flow.openMenu($event.currentTarget as HTMLElement, pathId, steps.length)"
      >
        <UIcon name="i-hugeicons-plus-sign" class="size-3" aria-hidden="true" />
      </button>
    </div>
  </div>
</template>
