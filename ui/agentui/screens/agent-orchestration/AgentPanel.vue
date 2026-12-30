<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import ContextMap from '../../agents/context-map/ContextMap.vue'
import Spinner from '../../feedback/spinner/Spinner.vue'
import AoChip from './AoChip.vue'
import AoMark from './AoMark.vue'
import { MAKER_ICON, contextOf, dur, iconMode, money, tok, type AoAgent, type AoAnswer, type AoFigures, type AoTool } from './orchestration'

const props = defineProps<{
  agent: AoAgent
  agents: AoAgent[]
  figures: Map<string, AoFigures>
  tools: Map<string, AoTool>
}>()
const emit = defineEmits<{ close: [], open: [id: string], resolve: [answer: AoAnswer] }>()

type PTab = 'Overview' | 'Tasks' | 'Context'
const PTABS: PTab[] = ['Overview', 'Tasks', 'Context']
const tab = ref<PTab>('Overview')
const tabEls = ref<HTMLButtonElement[]>([])
const tabsReady = ref(false)
const fill = ref({ x: 0, w: 0 })
function measureFill() {
  const b = tabEls.value[PTABS.indexOf(tab.value)]
  if (b) fill.value = { x: b.offsetLeft, w: b.offsetWidth }
}
onMounted(() => {
  measureFill()
  tabsReady.value = true
})
watch(tab, () => nextTick(measureFill))
function onTabKey(e: KeyboardEvent, i: number) {
  const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: PTABS.length - 1 }[e.key]
  if (to == null) return
  e.preventDefault()
  const j = (to + PTABS.length) % PTABS.length
  tab.value = PTABS[j]!
  nextTick(() => tabEls.value[j]?.focus())
}

const f = computed(() => props.figures.get(props.agent.id))
const children = computed(() => props.agents.filter(a => a.parent === props.agent.id))
const parent = computed(() => props.agents.find(a => a.id === props.agent.parent))
const retryOf = computed(() => props.agents.find(a => a.id === props.agent.retryOf))
const retriedBy = computed(() => props.agents.find(a => a.retryOf === props.agent.id))
const doneKids = computed(() => children.value.filter(a => a.status === 'done').length)
const tasks = computed(() => props.agent.tasks ?? [])
const doneTasks = computed(() => tasks.value.filter(t => (t.status ?? 'done') === 'done').length)
const toolRows = computed(() => (props.agent.tools ?? []).map((id) => {
  const n = tasks.value.filter(t => t.tool === id && t.status !== 'queued').length
  return { id, tool: props.tools.get(id), calls: n }
}).sort((a, b) => b.calls - a.calls))
const tokTitle = computed(() => {
  const n = (v?: number) => (v == null ? '–' : Math.round(v).toLocaleString('en-US'))
  return `${n(f.value?.tokensIn)} in · ${n(f.value?.tokensOut)} out · ${n(f.value?.tokensCached)} cached`
})
const ctx = computed(() => contextOf(props.agent))
const started = computed(() => f.value?.ms != null)

const body = ref<HTMLElement>()
function focusTabs() {
  tabEls.value[PTABS.indexOf(tab.value)]?.focus()
}
function focusClose() {
  closeBtn.value?.focus()
}
const closeBtn = ref<HTMLButtonElement>()
defineExpose({ focusTabs, focusClose, body })
</script>

<template>
  <aside class="ao-panel" role="region" aria-labelledby="ao-panel-title" tabindex="-1" @keydown.esc.stop.prevent="emit('close')">
    <header class="ao-panel__head">
      <AoMark :agent="agent" size="big" />
      <span class="ao-panel__title">
        <b id="ao-panel-title" :title="agent.name" dir="auto">{{ agent.name }}</b>
        <small :title="`${agent.model} · ${agent.role}`">{{ agent.model }} · {{ agent.role }}</small>
      </span>
      <AoChip :status="agent.status" class="ao-chip--panel" />
      <button ref="closeBtn" type="button" class="as-icon-btn" aria-label="Close agent panel" aria-keyshortcuts="Escape" @click="emit('close')">
        <UIcon name="i-hugeicons-cancel-01" class="size-[15px]" />
      </button>
    </header>
    <div class="ao-panel__tabs" role="tablist" :aria-label="`${agent.name} details`" :data-fill="tabsReady || undefined">
      <span v-if="tabsReady" class="ao-tabs__fill" aria-hidden="true" :style="{ transform: `translateX(${fill.x}px)`, width: `${fill.w}px` }" />
      <button
        v-for="(t, i) in PTABS"
        :id="`ao-ptab-${t}`"
        :key="t"
        :ref="el => (tabEls[i] = el as HTMLButtonElement)"
        type="button"
        role="tab"
        :aria-selected="tab === t"
        aria-controls="ao-panel-body"
        :tabindex="tab === t ? 0 : -1"
        @click="tab = t"
        @keydown="onTabKey($event, i)"
      >
        {{ t }}<span v-if="t === 'Tasks' && tasks.length" class="ao-panel__count ao-num">{{ tasks.length }}</span>
      </button>
    </div>

    <div id="ao-panel-body" ref="body" class="ao-panel__body" role="tabpanel" tabindex="0" :aria-labelledby="`ao-ptab-${tab}`" :data-tab="tab">
      <template v-if="tab === 'Overview'">
        <p class="ao-panel__task" dir="auto">{{ agent.task }}</p>

        <div v-if="agent.status === 'waiting' && agent.ask" class="ao-note" role="group" aria-label="Waiting for your answer">
          <span class="ao-note__text"><UIcon name="i-hugeicons-clock-01" class="ao-note__icon" /><span dir="auto">{{ agent.ask }}</span></span>
          <span class="ao-note__actions">
            <button type="button" class="ao-btn ao-btn--raised" @click="emit('resolve', 'reject')">Reject</button>
            <button type="button" class="ao-btn ao-btn--primary" @click="emit('resolve', 'approve')"><UIcon name="i-hugeicons-tick-02" class="ao-btn__icon" />Approve</button>
          </span>
        </div>
        <div v-else-if="agent.error" class="ao-note" data-tone="error" role="group" aria-label="What failed">
          <span class="ao-note__text"><UIcon name="i-hugeicons-alert-02" class="ao-note__icon" /><span dir="auto">{{ agent.error }}</span></span>
          <span v-if="retriedBy" class="ao-note__actions ao-note__actions--start">
            <button type="button" class="ao-link-btn" @click="emit('open', retriedBy.id)">Retried by {{ retriedBy.name }}<UIcon name="i-hugeicons-arrow-right-01" class="size-3.5" /></button>
          </span>
        </div>

        <dl class="ao-stats">
          <div><dt>Time</dt><dd class="ao-num">{{ dur(f?.ms) }}</dd></div>
          <div :title="started ? tokTitle : undefined"><dt>Tokens</dt><dd class="ao-num">{{ started ? tok((f?.tokensIn ?? 0) + (f?.tokensOut ?? 0)) : '–' }}</dd></div>
          <div><dt>Cost</dt><dd class="ao-num">{{ started ? money(f?.cost) : '–' }}</dd></div>
          <div title="The agent and everything it started"><dt>Branch</dt><dd class="ao-num">{{ started ? money(f?.branch) : '–' }}</dd></div>
        </dl>

        <section v-if="toolRows.length" class="ao-section">
          <h3 class="ao-label">Tools</h3>
          <ul class="ao-list">
            <li v-for="r in toolRows" :key="r.id" class="ao-row" data-static>
              <span class="ao-tool ao-tool--row" aria-hidden="true"><UIcon :name="r.tool?.icon ?? 'i-hugeicons-wrench-01'" /></span>
              <span class="ao-row__name">{{ r.tool?.label ?? r.id }}</span>
              <span class="ao-row__meta ao-num">{{ r.calls ? `${r.calls} call${r.calls === 1 ? '' : 's'}` : 'Not used' }}</span>
            </li>
          </ul>
        </section>

        <section v-if="children.length" class="ao-section">
          <h3 class="ao-label">Sub-agents <span class="ao-num ao-label__count">{{ doneKids }} / {{ children.length }}</span></h3>
          <ul class="ao-list">
            <li v-for="c in children" :key="c.id">
              <button type="button" class="ao-row" :aria-label="`${c.name}, ${c.model}, ${c.status === 'waiting' ? 'Needs you' : c.status}`" @click="emit('open', c.id)">
                <AoMark :agent="c" size="row" />
                <span class="ao-row__name" dir="auto" :title="c.name">{{ c.name }}</span>
                <span class="ao-row__meta">{{ c.model }}</span>
                <AoChip :status="c.status" class="ao-chip--panel" />
              </button>
            </li>
          </ul>
        </section>

        <section v-if="retryOf" class="ao-section">
          <h3 class="ao-label">Retry of</h3>
          <ul class="ao-list">
            <li>
              <button type="button" class="ao-row" @click="emit('open', retryOf.id)">
                <AoMark :agent="retryOf" size="row" />
                <span class="ao-row__name" dir="auto">{{ retryOf.name }}</span>
                <span class="ao-row__meta">{{ retryOf.model }}</span>
                <AoChip :status="retryOf.status" class="ao-chip--panel" />
              </button>
            </li>
          </ul>
        </section>

        <section v-if="parent" class="ao-section">
          <h3 class="ao-label">Started by</h3>
          <ul class="ao-list">
            <li>
              <button type="button" class="ao-row" :aria-label="`${parent.name}, ${parent.model}, ${parent.status}`" @click="emit('open', parent.id)">
                <AoMark :agent="parent" size="row" />
                <span class="ao-row__name" dir="auto" :title="parent.name">{{ parent.name }}</span>
                <span class="ao-row__meta">{{ parent.model }}</span>
                <AoChip :status="parent.status" class="ao-chip--panel" />
              </button>
            </li>
          </ul>
        </section>
      </template>

      <template v-else-if="tab === 'Tasks'">
        <section class="ao-section">
          <h3 class="ao-label">Tasks <span class="ao-num ao-label__count">{{ doneTasks }}/{{ tasks.length }}</span></h3>
          <p v-if="!tasks.length" class="ao-panel__none">No tasks yet.</p>
          <ol v-else class="ao-tasks">
            <li v-for="(t, i) in tasks" :key="i" class="ao-task" :data-status="t.status ?? 'done'">
              <span class="ao-task__state" :data-status="t.status ?? 'done'" aria-hidden="true">
                <Spinner v-if="t.status === 'running'" :size="14" />
                <UIcon v-else-if="t.status === 'failed'" name="i-hugeicons-alert-circle" />
                <UIcon v-else-if="t.status === 'queued'" name="i-hugeicons-dashed-line-circle" />
                <UIcon v-else name="i-hugeicons-checkmark-circle-02" />
              </span>
              <span class="ao-task__main">
                <span class="ao-task__title" dir="auto">{{ t.title }}</span>
                <span class="ao-task__meta">
                  <template v-if="t.tool"><UIcon :name="tools.get(t.tool)?.icon ?? 'i-hugeicons-wrench-01'" class="size-3.5" />{{ tools.get(t.tool)?.label ?? t.tool }}</template>
                  <template v-if="t.tool && (t.result || t.status === 'running' || t.status === 'queued')"> · </template>
                  {{ t.status === 'running' ? 'Working on it…' : t.status === 'queued' ? 'Waiting to start' : t.result }}
                </span>
              </span>
              <span class="ao-task__nums ao-num">
                <span>{{ t.tokens != null ? tok(t.tokens) : '–' }}</span>
                <span class="ao-task__ms">{{ t.status === 'running' ? '…' : t.ms != null ? dur(t.ms) : '–' }}</span>
              </span>
            </li>
          </ol>
        </section>
      </template>

      <template v-else>
        <ContextMap :blocks="ctx.blocks" :limit="ctx.limit" :model="agent.model">
          <template #model-icon>
            <UIcon :name="agent.mark ?? MAKER_ICON[agent.maker ?? 'anthropic']" :mode="iconMode(agent.mark ?? MAKER_ICON[agent.maker ?? 'anthropic'])" class="size-3.5" :class="!agent.mark && agent.maker === 'openai' ? 'ao-ink' : ''" />
          </template>
        </ContextMap>
      </template>
    </div>
  </aside>
</template>
