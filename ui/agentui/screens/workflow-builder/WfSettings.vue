<script setup lang="ts">
import { computed, nextTick, onMounted, useTemplateRef } from 'vue'
import WfMenu from './WfMenu.vue'
import { AGENT_TOOLS, FILE_TYPES, KIND_LABEL, SELECT_OPTIONS, outputSchema, portsOf, type WfEdge, type WfNode, type WfPaletteItem, type WfPort } from './workflow'

const props = defineProps<{
  node: WfNode
  item: WfPaletteItem
  nodes: WfNode[]
  edges: WfEdge[]
  icons: Record<string, string>
  /** Move focus into the fields, e.g. when opened with Enter */
  autofocus?: boolean
}>()
const emit = defineEmits<{
  config: [patch: Record<string, unknown>]
  rename: [title: string]
  remove: []
  close: []
  connect: [port: WfPort, to: string]
  disconnect: [edgeId: string]
}>()

const c = computed(() => props.node.config ?? {})
const kindLabel = computed(() => KIND_LABEL[props.item.kind])
const title = (id: string) => props.nodes.find(n => n.id === id)?.title ?? id
const iconOf = (id: string) => props.icons[props.nodes.find(n => n.id === id)?.type ?? ''] ?? 'i-hugeicons-circle'

const ports = computed(() => portsOf(props.node))
const portLabel = (p: WfPort) => (p === 'yes' ? 'Yes' : p === 'no' ? 'No' : '')
const conns = (p: WfPort) => props.edges.filter(e => e.from === props.node.id && e.port === p)
function targets(p: WfPort) {
  const taken = new Set(conns(p).map(e => e.to))
  return props.nodes
    .filter(n => n.id !== props.node.id && !taken.has(n.id) && !(['signup', 'document', 'schedule', 'webhook'].includes(n.type)))
    .map(n => ({ value: n.id, label: n.title, icon: props.icons[n.type] }))
}

const sourceOptions = computed(() => SELECT_OPTIONS[props.node.type === 'document' ? 'documentSource' : props.node.type === 'schedule' ? 'scheduleSource' : 'signupSource'] ?? [])
const opts = (key: string, current?: string) => (SELECT_OPTIONS[key] ?? []).map(v => ({ value: v, label: v, checked: v === current }))
const set = (k: string, v: unknown) => emit('config', { [k]: v })
function toggle(k: string, v: string) {
  const list: string[] = [...(c.value[k] ?? [])]
  const i = list.indexOf(v)
  if (i >= 0) list.splice(i, 1)
  else list.push(v)
  set(k, list)
}
const isTrigger = computed(() => props.item.kind === 'trigger')

const body = useTemplateRef<HTMLElement>('body')
onMounted(() => nextTick(() => {
  if (!props.autofocus) return
  const first = body.value?.querySelector<HTMLElement>('button, input, textarea')
  first?.focus({ preventScroll: true })
}))
</script>

<template>
  <aside class="wfb-panel wfb-set" role="region" :aria-label="`${node.title} settings`" tabindex="-1" @keydown.esc.stop="emit('close')">
    <header class="flex h-[52px] shrink-0 items-center gap-0.5 pr-2 pl-3 shadow-[inset_0_-0.5px_0_var(--as-line)]">
      <span class="wfb-tile mr-2 size-7!" :data-kind="item.kind" aria-hidden="true"><UIcon :name="item.icon" class="size-4" /></span>
      <span class="min-w-0 flex-1">
        <b class="block truncate text-[13px]/5 font-medium text-(--as-strong)" :title="node.title">{{ node.title }}</b>
        <small class="block truncate text-xs/4 text-(--as-muted)">{{ kindLabel }} · {{ item.label }}</small>
      </span>
      <button type="button" class="as-icon-btn" :aria-label="`Remove ${node.title}`" @click="emit('remove')">
        <UIcon name="i-hugeicons-delete-02" class="size-4" />
      </button>
      <button type="button" class="as-icon-btn" aria-label="Close settings" @click="emit('close')">
        <UIcon name="i-hugeicons-cancel-01" class="size-4" />
      </button>
    </header>

    <div ref="body" class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3.5 pt-3.5 pb-4">
      <p v-if="isTrigger && !c.source" class="flex gap-2 rounded-lg bg-(--wfb-warn-soft) px-3 py-2 text-xs/4 text-(--wfb-warn)">
        <UIcon name="i-hugeicons-alert-02" class="size-4 shrink-0" />
        Choose where events come from – until then, runs skip this trigger.
      </p>

      <!-- Triggers -->
      <template v-if="isTrigger">
        <div v-if="node.type !== 'webhook'" class="wfb-field">
          <span class="wfb-label">Trigger source</span>
          <WfMenu role="listbox" label="Trigger source" :width="292" trigger-class="wfb-input wfb-select" :items="sourceOptions.map(v => ({ value: v, label: v, checked: v === c.source }))" @select="set('source', $event)">
            <UIcon v-if="c.source" :name="item.icon" class="size-4 shrink-0 text-(--as-muted)" />
            <span class="min-w-0 flex-1 truncate text-left" :class="!c.source && 'text-(--as-faint)'">{{ c.source || 'Choose…' }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
          </WfMenu>
        </div>
        <label v-else class="wfb-field">
          <span class="wfb-label">URL</span>
          <input class="wfb-input font-mono text-xs!" :value="c.url" readonly aria-label="Webhook URL">
        </label>
        <div v-if="node.type === 'document'" class="wfb-field">
          <span class="wfb-label">File extensions</span>
          <div role="radiogroup" aria-label="File extensions" class="flex flex-col">
            <label v-for="o in [{ v: 'all', l: 'All file types' }, { v: 'specific', l: 'Specific file types' }]" :key="o.v" class="flex h-[30px] cursor-pointer items-center gap-2 text-[13px] text-(--as-ink)">
              <input type="radio" class="wfb-radio" name="wfb-files" :checked="(c.files ?? 'specific') === o.v" @change="set('files', o.v)">
              {{ o.l }}
            </label>
          </div>
          <div v-if="c.files !== 'all'" class="flex flex-wrap gap-1" role="group" aria-label="File types">
            <button v-for="f in FILE_TYPES" :key="f" type="button" class="wfb-pick" :aria-pressed="(c.extensions ?? []).includes(f)" @click="toggle('extensions', f)">
              <svg viewBox="0 0 12 12" class="size-3 shrink-0" aria-hidden="true"><path d="M3.3 1h3.9L10 3.8v6.4c0 .72-.58 1.3-1.3 1.3H3.3c-.72 0-1.3-.58-1.3-1.3V2.3C2 1.58 2.58 1 3.3 1Z" fill="currentColor" opacity="0.45" /></svg>
              {{ f }}
              <UIcon v-if="(c.extensions ?? []).includes(f)" name="i-hugeicons-cancel-01" class="size-3" />
            </button>
          </div>
        </div>
        <div class="wfb-field shadow-[inset_0_0.5px_0_var(--as-line)] pt-4">
          <span class="wfb-group">Options</span>
          <label class="flex h-7 cursor-pointer items-center gap-2.5 text-[13px] text-(--as-ink)">
            <input type="checkbox" role="switch" class="wfb-switch" :checked="c.active !== false" @change="set('active', ($event.target as HTMLInputElement).checked)">
            Trigger active
          </label>
        </div>
      </template>

      <!-- Agent -->
      <template v-else-if="node.type === 'agent'">
        <div class="wfb-field">
          <span class="wfb-label">Model</span>
          <WfMenu role="listbox" label="Model" :width="292" trigger-class="wfb-input wfb-select" :items="opts('model', c.model)" @select="set('model', $event)">
            <UIcon name="i-hugeicons-sparkles" class="size-4 shrink-0 text-(--as-muted)" />
            <span class="min-w-0 flex-1 truncate text-left">{{ c.model }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
          </WfMenu>
        </div>
        <label class="wfb-field">
          <span class="wfb-label">Instructions</span>
          <textarea class="wfb-input wfb-textarea" rows="4" dir="auto" placeholder="What should the agent do with the run's data?" :value="c.instructions" @input="set('instructions', ($event.target as HTMLTextAreaElement).value)" />
        </label>
        <div class="wfb-field">
          <span class="wfb-label">Tools</span>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Tools">
            <button v-for="t in AGENT_TOOLS" :key="t" type="button" class="wfb-pick" :aria-pressed="(c.tools ?? []).includes(t)" @click="toggle('tools', t)">
              {{ t }}<UIcon v-if="(c.tools ?? []).includes(t)" name="i-hugeicons-cancel-01" class="size-3" />
            </button>
          </div>
        </div>
      </template>

      <!-- HTTP -->
      <div v-else-if="node.type === 'http'" class="flex gap-2">
        <div class="wfb-field w-24 shrink-0">
          <span class="wfb-label">Method</span>
          <WfMenu role="listbox" label="Method" :width="120" trigger-class="wfb-input wfb-select w-24" :items="opts('method', c.method)" @select="set('method', $event)">
            <span class="min-w-0 flex-1 truncate text-left">{{ c.method }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
          </WfMenu>
        </div>
        <label class="wfb-field min-w-0 flex-1">
          <span class="wfb-label">URL</span>
          <input class="wfb-input" placeholder="https://…" :value="c.url" @input="set('url', ($event.target as HTMLInputElement).value)">
        </label>
      </div>

      <!-- Branch -->
      <div v-else-if="node.type === 'branch'" class="wfb-field">
        <span class="wfb-label">Go to Yes when</span>
        <div class="flex items-center gap-1">
          <WfMenu role="listbox" label="Field" :width="180" trigger-class="wfb-input wfb-select w-[88px] font-mono text-xs!" :items="opts('field', c.field)" @select="set('field', $event)">
            <span class="min-w-0 flex-1 truncate text-left">{{ c.field }}</span>
          </WfMenu>
          <WfMenu role="listbox" label="Operator" :width="150" trigger-class="wfb-input wfb-select w-[94px]" :items="opts('operator', c.op)" @select="set('op', $event)">
            <UIcon name="i-hugeicons-tick-02" class="size-3.5 shrink-0 text-(--as-muted)" />
            <span class="min-w-0 flex-1 truncate text-left">{{ c.op }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
          </WfMenu>
          <input class="wfb-input w-0 min-w-0 flex-1" aria-label="Value" :value="c.value" @input="set('value', ($event.target as HTMLInputElement).value)">
        </div>
      </div>

      <!-- Notification -->
      <template v-else-if="node.type === 'notify'">
        <label class="wfb-field">
          <span class="wfb-label">Channel</span>
          <input class="wfb-input" placeholder="#channel" :value="c.channel" @input="set('channel', ($event.target as HTMLInputElement).value)">
        </label>
        <label class="wfb-field">
          <span class="wfb-label">Message</span>
          <textarea class="wfb-input wfb-textarea" rows="4" placeholder="Use {{fields}} from the run" :value="c.message" @input="set('message', ($event.target as HTMLTextAreaElement).value)" />
        </label>
      </template>

      <!-- Database -->
      <template v-else-if="node.type === 'database'">
        <div v-for="f in [{ k: 'table', l: 'Table', o: 'table' }, { k: 'op', l: 'Operation', o: 'op' }]" :key="f.k" class="wfb-field">
          <span class="wfb-label">{{ f.l }}</span>
          <WfMenu role="listbox" :label="f.l" :width="292" trigger-class="wfb-input wfb-select" :items="opts(f.o, c[f.k])" @select="set(f.k, $event)">
            <span class="min-w-0 flex-1 truncate text-left">{{ c[f.k] || 'Choose…' }}</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="size-3.5 shrink-0 text-(--as-muted)" />
          </WfMenu>
        </div>
      </template>

      <label class="wfb-field">
        <span class="wfb-label">Display name</span>
        <input class="wfb-input" :placeholder="item.label" :value="node.title" @input="emit('rename', ($event.target as HTMLInputElement).value)">
      </label>

      <div v-if="ports.length" class="wfb-field gap-2! pt-4 shadow-[inset_0_0.5px_0_var(--as-line)]">
        <span class="wfb-group">Connections</span>
        <div v-for="p in ports" :key="p" class="flex flex-col gap-1">
          <span v-if="portLabel(p)" class="wfb-label mb-0.5">{{ portLabel(p) }}</span>
          <span v-for="e in conns(p)" :key="e.id" class="wfb-input flex items-center gap-2 pr-1!">
            <UIcon :name="iconOf(e.to)" class="size-4 shrink-0 text-(--as-muted)" />
            <span class="min-w-0 flex-1 truncate" :title="title(e.to)">{{ title(e.to) }}</span>
            <button type="button" class="as-icon-btn size-6!" :aria-label="`Disconnect ${title(e.to)}`" @click="emit('disconnect', e.id)">
              <UIcon name="i-hugeicons-cancel-01" class="size-3.5" />
            </button>
          </span>
          <WfMenu v-if="targets(p).length" label="Connect to" :width="240" trigger-class="flex h-7 items-center gap-2 rounded-md px-1 text-[13px] text-(--as-muted) hover:text-(--as-ink)" :items="targets(p)" @select="emit('connect', p, $event)">
            <UIcon name="i-hugeicons-link-01" class="size-3.5" />Connect to…
          </WfMenu>
        </div>
      </div>

      <div class="wfb-field">
        <span class="wfb-label">Output schema <small class="ml-1 text-xs font-normal text-(--as-muted)">Example data</small></span>
        <pre class="wfb-code" aria-label="Output schema, example data">{{ outputSchema(node) }}</pre>
      </div>
    </div>
  </aside>
</template>
