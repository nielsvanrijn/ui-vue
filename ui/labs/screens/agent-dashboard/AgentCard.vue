<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import AgentMark from '../../../agentui/agents/agent-board/AgentMark.vue'
import Button from '../../../agentui/buttons/button/Button.vue'
import ActionFx from './ActionFx.vue'
import CallTrace from './CallTrace.vue'
import { LOOP_TOOL, money, type FleetAgent } from './data'

const props = defineProps<{
  agent: FleetAgent
  /** Room for a label on the button; without it the icon stands alone */
  wide?: boolean
}>()
const emit = defineEmits<{ freeze: [], resume: [] }>()

const fx = useTemplateRef<InstanceType<typeof ActionFx>>('fx')

const frozen = computed(() => props.agent.phase === 'frozen')
const alarm = computed(() => props.agent.loop && !frozen.value)
const status = computed(() => {
  const a = props.agent
  if (frozen.value) return `Frozen at step ${a.step.toLocaleString('en-US')}`
  if (a.phase === 'waiting') return 'Waiting for your approval'
  return a.loop ? `Stuck on “${a.tools[LOOP_TOOL]}”` : a.task
})

/** The new release arriving */
function charge() {
  void fx.value?.spark({ preset: 'trace', intensity: 0.7 })
}
defineExpose({ charge })
</script>

<template>
  <ActionFx
    ref="fx"
    class="agd-agent"
    :frozen="frozen"
    :ice="0.75"
    role="group"
    :aria-label="agent.name"
    :data-frozen="frozen || undefined"
    :data-alarm="alarm || undefined"
  >
    <div class="agd-card as-card h-48 rounded-xl px-4 pt-[70px] pb-12">
      <CallTrace :agent="agent" class="h-full" />
    </div>

    <!-- Text and button stay on top of the ice, so both stay readable; the trace is what freezes in -->
    <template #above>
      <div class="pointer-events-none! absolute inset-0 flex flex-col justify-between px-4 py-3.5">
        <div>
          <div class="flex h-6 min-w-0 items-center gap-2" :class="wide && (agent.loop || frozen) ? 'pr-24' : 'pr-9'">
            <AgentMark :id="agent.id" :size="14" color="var(--as-strong)" :working="agent.phase === 'running'" />
            <h3 class="m-0 truncate text-[13px]/5 font-medium text-(--as-ink)">
              {{ agent.name }}
            </h3>
            <span class="agd-quiet shrink-0 text-xs text-(--as-muted) tabular-nums" :title="`Release ${agent.release}`">r{{ agent.release }}</span>
          </div>
          <p class="agd-status m-0 mt-0.5 truncate text-[13px]/5">
            {{ status }}<span v-if="alarm" class="tabular-nums">, {{ agent.repeats }} times in a row</span>
          </p>
        </div>
        <p class="m-0 flex items-baseline justify-between gap-3">
          <span class="text-[15px]/5 font-medium text-(--as-strong) tabular-nums">{{ money(agent.rate) }}<span class="agd-quiet text-xs font-normal text-(--as-muted)"> / hour</span></span>
          <span v-if="alarm" class="truncate text-xs text-(--as-text)">{{ Math.round(agent.rate / agent.usual) }}× its usual {{ money(agent.usual) }}</span>
          <span v-else class="agd-quiet text-xs text-(--as-muted) tabular-nums">usually {{ money(agent.usual) }}</span>
        </p>
      </div>
      <!-- One button for both ways, so focus stays put -->
      <Button
        class="absolute! top-3 right-3"
        :variant="agent.loop || frozen ? 'primary' : 'ghost'"
        :icon="frozen ? 'i-lucide-play' : 'i-lucide-snowflake'"
        :aria-label="`${frozen ? 'Resume' : 'Freeze'} ${agent.name}`"
        :title="frozen ? 'Resume' : 'Freeze'"
        :appear="false"
        @click="frozen ? emit('resume') : emit('freeze')"
      >
        {{ !wide ? '' : frozen ? 'Resume' : agent.loop ? 'Freeze' : '' }}
      </Button>
    </template>
  </ActionFx>
</template>

<style>
.agd-card { transition: background-color 0.9s, box-shadow 0.3s; }
.agd-status { color: var(--as-text); }
.agd-agent[data-alarm] .agd-card {
  background: color-mix(in oklab, var(--ui-error) 5%, var(--as-card));
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--ui-error) 42%, transparent);
}
.agd-agent[data-alarm] .agd-status { color: var(--ui-error); }
.agd-agent[data-frozen] .agd-card { background: color-mix(in oklab, #7dd3fc 16%, var(--as-card)); }
.agd-agent[data-frozen] .agd-status,
.agd-agent[data-frozen] .agd-quiet { color: var(--as-ink); }
.agd-agent[data-frozen] .agd-bar { background: color-mix(in srgb, var(--as-strong) 40%, transparent); }
@media (prefers-reduced-motion: reduce) {
  .agd-card { transition: none; }
}
</style>
