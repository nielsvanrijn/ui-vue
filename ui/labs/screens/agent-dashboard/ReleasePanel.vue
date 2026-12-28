<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import Button from '../../../agentui/buttons/button/Button.vue'
import ActionFx from './ActionFx.vue'
import { RELEASE } from './data'

const props = defineProps<{
  state: 'ready' | 'deploying' | 'live'
  /** Agents on the new release */
  done: number
  total: number
  /** Names of frozen agents, which follow once they are resumed */
  held: string[]
}>()
const emit = defineEmits<{ deploy: [], rollback: [] }>()

const fx = useTemplateRef<InstanceType<typeof ActionFx>>('fx')

const line = computed(() => {
  if (props.state === 'ready') return 'Caps repeated calls at 5. Passed 48 of 48 tests.'
  if (props.state === 'deploying') return `On ${props.done} of ${props.total} agents`
  if (!props.held.length) return `Live on all ${props.total} agents`
  return `Live on ${props.done} of ${props.total}. ${props.held.length === 1 ? props.held[0] : `${props.held.length} frozen agents`} will follow on resume.`
})

defineExpose({
  discharge: () => fx.value?.spark({ preset: 'burst', intensity: 1.5 }),
})
</script>

<template>
  <section class="flex items-center gap-4" aria-labelledby="agd-release">
    <div class="min-w-0 flex-1">
      <h2 id="agd-release" class="m-0 text-[13px]/5 font-medium text-(--as-ink)">
        Release {{ RELEASE }}
      </h2>
      <p class="m-0 text-[12.5px]/[18px] text-pretty text-(--as-text) tabular-nums" role="status">
        {{ line }}
      </p>
    </div>
    <ActionFx ref="fx" class="shrink-0">
      <Button
        :variant="state === 'live' ? 'secondary' : 'primary'"
        size="lg"
        :icon="state === 'live' ? 'i-lucide-undo-2' : 'i-lucide-zap'"
        :loading="state === 'deploying'"
        :appear="false"
        @click="state === 'live' ? emit('rollback') : emit('deploy')"
      >
        {{ state === 'live' ? 'Roll back' : state === 'deploying' ? 'Deploying' : 'Deploy' }}
      </Button>
    </ActionFx>
  </section>
</template>
