<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import ApprovalCard, { type ApprovalStatus } from '../../../agentui/agents/approval-card/ApprovalCard.vue'
import ActionFx from './ActionFx.vue'
import type { Approval } from './data'

const props = defineProps<{ approvals: Approval[], nameOf: (id: string) => string }>()
const emit = defineEmits<{ decide: [approval: Approval, approved: boolean] }>()

/** Time the decided card stays, so the sparks and the note can be seen */
const LINGER = 1500

const fx = useTemplateRef<InstanceType<typeof ActionFx>>('fx')
const heading = useTemplateRef<HTMLElement>('heading')
const front = ref<string>()
const settled = ref(false)
const current = computed(() => props.approvals.find(p => p.id === front.value) ?? props.approvals[0])
const rest = computed(() => props.approvals.filter(p => p !== current.value))
const open = computed(() => props.approvals.length - (settled.value ? 1 : 0))

let timer: ReturnType<typeof setTimeout> | undefined
const send = () => new Promise<void>(resolve => setTimeout(resolve, 600))

function settle(status: ApprovalStatus) {
  const p = current.value
  if (!p || status === 'pending') return
  settled.value = true
  const approved = status === 'approved'
  if (approved) {
    void fx.value?.spark({ preset: 'trace', intensity: 1.2 })
    void fx.value?.spark({ preset: 'burst', intensity: 1.2 })
  }
  timer = setTimeout(() => {
    // The card goes, so focus moves to the heading instead of to nowhere
    if (fx.value?.$el.contains(document.activeElement)) heading.value?.focus({ preventScroll: true })
    settled.value = false
    front.value = undefined
    emit('decide', p, approved)
  }, approved ? LINGER : 700)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <section class="grid gap-2.5" aria-labelledby="agd-waiting">
    <h2 id="agd-waiting" ref="heading" tabindex="-1" class="m-0 flex h-5 items-center gap-1.5 text-[13px]/5 font-medium text-(--as-ink) outline-none">
      Waiting for you <span v-if="open" class="font-normal text-(--as-muted) tabular-nums">{{ open }}</span>
    </h2>

    <template v-if="current">
      <ActionFx ref="fx">
        <ApprovalCard
          :key="current.id"
          compact
          :label="nameOf(current.agent)"
          :title="current.title"
          :description="current.description"
          :risk="current.risk"
          :icon="current.icon"
          :details="current.details"
          :allow-always="false"
          :on-approve="send"
          resolved="note"
          approved-note="Approved"
          denied-note="Denied"
          class="rounded-2xl"
          @update:status="settle"
        />
      </ActionFx>
      <button
        v-for="p in rest"
        :key="p.id"
        type="button"
        class="agd-next flex h-10 w-full items-center gap-2.5 rounded-[10px] px-3.5 text-left"
        :disabled="settled"
        @click="front = p.id"
      >
        <UIcon :name="p.icon" class="size-3.5 shrink-0 text-(--as-muted)" />
        <span class="min-w-0 flex-1 truncate text-(--as-ink)">{{ p.title }}</span>
        <span class="shrink-0 text-xs text-(--as-muted)">{{ nameOf(p.agent) }}</span>
      </button>
    </template>
    <p v-else class="m-0 flex items-center gap-2 text-(--as-text)">
      <UIcon name="i-lucide-check" class="size-4 text-(--as-muted)" />
      Nothing. Every agent can carry on.
    </p>
  </section>
</template>

<style>
.agd-next { box-shadow: inset 0 0 0 1px var(--as-line); }
.agd-next:hover:not(:disabled) { background: var(--as-hover); }
</style>
