<script lang="ts">
import type { SelectOption } from '../../inputs/select/Select.vue'
import type { ModelKind } from './models'

type Filter = 'all' | 'chat' | 'image' | 'custom'

const FILTERS = [
  { value: 'all' as const, label: 'All' },
  { value: 'chat' as const, label: 'Chat' },
  { value: 'image' as const, label: 'Image' },
  { value: 'custom' as const, label: 'Custom' },
]

const KINDS: SelectOption[] = [
  { value: 'chat', label: 'Chat', icon: 'i-hugeicons-message-01' },
  { value: 'image', label: 'Image', icon: 'i-hugeicons-image-02' },
]

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '')
const kindOf = (k: string): ModelKind => (k === 'image' ? 'image' : 'chat')
</script>

<script setup lang="ts">
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import Button from '../../buttons/button/Button.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import Select from '../../inputs/select/Select.vue'
import Switch from '../../inputs/switch/Switch.vue'
import TextField from '../../inputs/text-field/TextField.vue'
import SegmentedControl from '../../navigation/segmented-control/SegmentedControl.vue'
import SettingsHeading from '../settings-profile/SettingsHeading.vue'
import SettingsLayout from '../settings-profile/SettingsLayout.vue'
import SettingsRow from '../settings-profile/SettingsRow.vue'
import { announce, type SettingsUser } from '../settings-profile/settings'
import AutoExplainer from './AutoExplainer.vue'
import ModelSelect from './ModelSelect.vue'
import {
  ACCESS_OPTIONS, AUTO, REGIONS, SAMPLE_PROVIDERS, cloneProviders, modelNote, modelOptions,
  type ApiKey, type ModelSettings, type Provider, type ProviderModel,
} from './models'

const props = withDefaults(defineProps<{
  /** Providers with their models; the sample list when left out */
  providers?: Provider[]
  /** Model id of the default chat model, or "auto" */
  defaultChat?: string
  /** Model id of the default image model */
  defaultImage?: string
  /** The workspace's own API keys, already masked */
  keys?: ApiKey[]
  user?: SettingsUser
  /** While the models load: defaults, providers and keys as gray shapes */
  loading?: boolean
  /** No models yet: defaults on Auto, "No models yet" and "No API keys" */
  empty?: boolean
}>(), {
  defaultChat: AUTO,
  defaultImage: 'gpt-image',
  keys: () => [],
})

const emit = defineEmits<{
  /** Providers, defaults and keys, whenever something changes */
  save: [state: ModelSettings]
  /** A settings page, or "Back to app" */
  navigate: [label: string]
}>()

const v = reactive<ModelSettings>({ providers: [], defaultChat: AUTO, defaultImage: '', keys: [] })
const open = ref(new Set<string>())
watch(() => [props.providers, props.defaultChat, props.defaultImage, props.keys, props.empty] as const, () => {
  v.providers = props.empty ? [] : cloneProviders(props.providers ?? SAMPLE_PROVIDERS)
  v.defaultChat = props.empty ? AUTO : props.defaultChat
  v.defaultImage = props.empty ? '' : props.defaultImage
  v.keys = props.empty ? [] : props.keys.map(k => ({ ...k }))
  open.value = new Set(v.providers.slice(0, 1).map(p => p.id))
}, { immediate: true })

function save(message?: string, type?: 'success' | 'default' | 'error') {
  emit('save', { providers: cloneProviders(v.providers), defaultChat: v.defaultChat, defaultImage: v.defaultImage, keys: v.keys.map(k => ({ ...k })) })
  if (message) announce(message, type)
}

// Defaults
const chatOptions = computed(() => modelOptions(v.providers, 'chat'))
const imageOptions = computed(() => modelOptions(v.providers, 'image'))
function setDefault(kind: ModelKind, id: string) {
  const label = (kind === 'chat' ? chatOptions : imageOptions).value.find(o => o.value === id)?.label
  if (kind === 'chat') v.defaultChat = id
  else v.defaultImage = id
  save(kind === 'chat' ? `New chats use ${label}` : `Pictures use ${label}`)
}

// Models
function setOn(m: ProviderModel, on: boolean) {
  m.on = on
  let fell = ''
  if (!on && m.kind === 'chat' && v.defaultChat === m.id) {
    v.defaultChat = AUTO
    fell = ' – new chats use Auto'
  }
  if (!on && m.kind === 'image' && v.defaultImage === m.id) {
    v.defaultImage = imageOptions.value[0]?.value ?? ''
    fell = imageOptions.value[0] ? ` – pictures use ${imageOptions.value[0].label}` : ''
  }
  // Nothing picked yet and an image model comes on: it becomes the default
  if (on && m.kind === 'image' && !v.defaultImage) v.defaultImage = m.id
  save(`${m.name} ${on ? 'on' : 'off'}${fell}`)
}
function setAccess(m: ProviderModel, access: string) {
  m.access = access
  save(`${m.name}: ${ACCESS_OPTIONS.find(o => o.value === access)?.label}`)
}
const onCount = (p: Provider) => p.models.filter(m => m.on).length

// Filter and search
const filter = ref<Filter>('all')
const query = ref('')
const q = computed(() => query.value.trim().toLowerCase())
function shown(p: Provider) {
  if (filter.value === 'custom' && p.region !== 'custom') return []
  const byKind = p.models.filter(m => filter.value === 'chat' ? m.kind === 'chat' : filter.value === 'image' ? m.kind === 'image' : true)
  if (!q.value || p.name.toLowerCase().includes(q.value)) return byKind
  return byKind.filter(m => m.name.toLowerCase().includes(q.value))
}
const regions = computed(() => REGIONS
  .map(r => ({ ...r, providers: v.providers.filter(p => p.region === r.id).map(p => ({ provider: p, models: shown(p) })).filter(x => x.models.length) }))
  .filter(r => r.providers.length))
const isOpen = (p: Provider) => !!q.value || open.value.has(p.id)
function toggle(p: Provider) {
  const next = new Set(open.value)
  if (next.has(p.id)) next.delete(p.id)
  else next.add(p.id)
  open.value = next
}

// Custom model: a small inline form
const adding = ref<'model' | 'key' | null>(null)
const draft = reactive({ name: '', endpoint: '', kind: 'chat', provider: '', key: '' })
const modelForm = useTemplateRef<HTMLElement>('modelForm')
const keyForm = useTemplateRef<HTMLElement>('keyForm')
async function startAdd(kind: 'model' | 'key') {
  adding.value = adding.value === kind ? null : kind
  if (!adding.value) return
  Object.assign(draft, { name: '', endpoint: '', kind: 'chat', key: '', provider: keyProviders.value[0]?.value ?? '' })
  await nextTick()
  ;(kind === 'model' ? modelForm : keyForm).value?.querySelector('input')?.focus()
}
function addModel() {
  const name = draft.name.trim()
  const endpoint = draft.endpoint.trim()
  if (!name) return
  if (endpoint && !/^https?:\/\/\S+$/.test(endpoint)) return announce('The endpoint starts with https://', 'error')
  let custom = v.providers.find(p => p.region === 'custom')
  if (!custom) {
    custom = { id: 'custom', name: 'Custom endpoints', region: 'custom', logo: 'i-hugeicons-server-stack-01', models: [] }
    v.providers.push(custom)
    custom = v.providers[v.providers.length - 1]!
  }
  const id = `custom-${slug(name)}`
  if (v.providers.some(p => p.models.some(m => m.id === id))) return announce(`${name} is already on the list`, 'error')
  custom.models.push({ id, name, kind: kindOf(draft.kind), on: true, access: 'everyone', note: endpoint ? endpoint.replace(/^https?:\/\//, '') : undefined })
  open.value = new Set(open.value).add(custom.id)
  adding.value = null
  if (filter.value !== 'all' && filter.value !== 'custom') filter.value = 'all'
  query.value = ''
  save(`${name} added`)
}

// API keys
const keyProviders = computed(() => v.providers.filter(p => p.region !== 'custom').map(p => ({ value: p.name, label: p.name, icon: p.logo })))
const KEY_PROVIDERS_FALLBACK: SelectOption[] = ['Anthropic', 'OpenAI', 'Mistral', 'Google'].map(n => ({ value: n, label: n }))
const keyOptions = computed(() => (keyProviders.value.length ? keyProviders.value : KEY_PROVIDERS_FALLBACK))
function addKey() {
  const key = draft.key.trim()
  const provider = draft.provider || keyOptions.value[0]?.value
  if (!key || !provider) return
  if (key.length < 12) return announce('That key looks too short', 'error')
  const masked = `${key.slice(0, key.indexOf('-') > 0 && key.indexOf('-') < 8 ? key.indexOf('-') + 1 : 3)}…${key.slice(-4)}`
  v.keys = [...v.keys.filter(k => k.provider !== provider), { provider, masked, added: 'Added just now' }]
  adding.value = null
  save(`${provider} key added`)
}
function removeKey(k: ApiKey) {
  v.keys = v.keys.filter(x => x !== k)
  save(`${k.provider} key removed`, 'default')
}
const logoOf = (name: string) => v.providers.find(p => p.name === name)
</script>

<template>
  <SettingsLayout active="Models" title="Models" description="Choose the models people in your workspace can use." :user="user" @navigate="emit('navigate', $event)">
    <SettingsHeading title="Defaults" />
    <section class="sl-card" aria-label="Defaults">
      <SettingsRow title="Chat model" description="Every new chat starts with it. People can pick their own in their preferences.">
        <Skeleton v-if="loading" :width="200" :height="32" :radius="7" />
        <ModelSelect v-else :model-value="v.defaultChat" :options="chatOptions" label="Default chat model" @update:model-value="setDefault('chat', $event)" />
      </SettingsRow>
      <AutoExplainer v-if="v.defaultChat === AUTO || loading" :providers="v.providers" :loading="loading" />
      <SettingsRow title="Image model" description="Used when someone asks for a picture">
        <Skeleton v-if="loading" :width="200" :height="32" :radius="7" />
        <ModelSelect v-else :model-value="v.defaultImage || null" :options="imageOptions" placeholder="No image model on" :disabled="!imageOptions.length" label="Default image model" @update:model-value="setDefault('image', $event)" />
      </SettingsRow>
    </section>

    <div class="sm-tools">
      <SegmentedControl v-model="filter" :options="FILTERS" size="sm" variant="tray" aria-label="Filter models" :disabled="loading" class="sm-filter" />
      <TextField v-model="query" type="search" class="sm-search" placeholder="Search models…" aria-label="Search models" :disabled="loading" @keydown.esc="query = ''">
        <template #prefix>
          <UIcon name="i-hugeicons-search-01" />
        </template>
      </TextField>
      <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" :aria-expanded="adding === 'model'" :disabled="loading" @click="startAdd('model')">
        Custom model
      </Button>
    </div>

    <form v-if="adding === 'model'" ref="modelForm" class="sl-card sm-form sl-rise" aria-label="Custom model" @submit.prevent="addModel" @keydown.esc.stop="adding = null">
      <TextField v-model="draft.name" class="sm-form-name" placeholder="Model name" aria-label="Model name" autocomplete="off" />
      <TextField v-model="draft.endpoint" class="sm-form-grow" placeholder="https://llm.acme.com/v1" aria-label="Endpoint URL" spellcheck="false" autocomplete="off" />
      <Select v-model="draft.kind" :options="KINDS" aria-label="Kind" class="w-28" />
      <span class="flex items-center gap-2">
        <Button variant="secondary" size="sm" @click="adding = null">
          Cancel
        </Button>
        <Button variant="primary" size="sm" type="submit" :disabled="!draft.name.trim()">
          Add
        </Button>
      </span>
    </form>

    <!-- Loading: one region with an open provider -->
    <section v-if="loading" class="sm-region" aria-label="Hosted in the EU" aria-busy="true">
      <h3><span class="sm-flag" aria-hidden="true">🇪🇺</span>Hosted in the EU<small>Zero data retention, data stays in Frankfurt</small></h3>
      <div class="sl-card sm-provider" aria-hidden="true">
        <div class="sm-provider-head">
          <Skeleton :width="28" :height="28" :radius="8" />
          <Skeleton :width="72" :height="8" line class="flex-1" />
          <Skeleton :width="50" :height="20" radius="999px" />
          <UIcon name="i-hugeicons-arrow-up-01" class="sm-chevron" />
        </div>
        <SettingsRow v-for="i in 3" :key="i" size="md" inline>
          <template #title>
            <Skeleton :width="[104, 120, 96][i - 1]" :height="8" line />
          </template>
          <template #description>
            <Skeleton :width="[160, 150, 170][i - 1]" :height="6" line="16px" />
          </template>
          <Skeleton :width="150" :height="32" :radius="7" />
          <Skeleton :width="32" :height="20" radius="999px" />
        </SettingsRow>
      </div>
    </section>
    <template v-else-if="regions.length">
      <section v-for="r in regions" :key="r.id" class="sm-region" :aria-label="r.title">
        <h3>
          <span v-if="r.id === 'eu'" class="sm-flag" aria-hidden="true">🇪🇺</span>
          <UIcon v-else :name="r.id === 'global' ? 'i-hugeicons-globe-02' : 'i-hugeicons-server-stack-01'" class="size-4 text-(--as-muted)" />
          {{ r.title }}<small>{{ r.note }}</small>
        </h3>
        <div v-for="{ provider: p, models } in r.providers" :key="p.id" class="sl-card sm-provider" :data-open="isOpen(p) || undefined">
          <button type="button" class="sm-provider-head" :aria-expanded="isOpen(p)" :aria-controls="`sm-${p.id}`" @click="toggle(p)">
            <span class="sl-tile" data-size="sm" aria-hidden="true">
              <UIcon :name="p.logo ?? 'i-hugeicons-server-stack-01'" :style="p.color ? { color: p.color } : { color: 'var(--as-ink)' }" />
            </span>
            <b :title="p.name">{{ p.name }}</b>
            <span class="sl-pill">{{ onCount(p) }}/{{ p.models.length }} on</span>
            <UIcon name="i-hugeicons-arrow-down-01" class="sm-chevron" />
          </button>
          <div :id="`sm-${p.id}`" class="sm-provider-body" :inert="!isOpen(p) || undefined">
            <div>
              <SettingsRow v-for="m in models" :key="m.id" size="md" :description="modelNote(p, m)">
                <template #title>
                  <span class="flex min-w-0 items-center gap-1.5">
                    <span class="truncate">{{ m.name }}</span>
                    <span v-if="m.kind === 'image'" class="sl-pill" data-size="sm">Image</span>
                  </span>
                </template>
                <Select :model-value="m.access" :options="ACCESS_OPTIONS" :aria-label="`Who can use ${m.name}`" class="w-[150px]" :disabled="!m.on" @update:model-value="setAccess(m, $event)" />
                <Switch :model-value="m.on" :aria-label="m.name" @update:model-value="setOn(m, $event)" />
              </SettingsRow>
            </div>
          </div>
        </div>
      </section>
    </template>
    <EmptyState v-else-if="v.providers.length" class="sm-empty" icon="i-hugeicons-search-01" title="No models match" :text="q ? `Nothing for “${query.trim()}” here.` : 'No models of this kind yet.'">
      <template #action>
        <Button variant="secondary" size="sm" @click="query = ''; filter = 'all'">
          Show all
        </Button>
      </template>
    </EmptyState>
    <EmptyState v-else class="sm-empty" icon="i-hugeicons-ai-brain-01" title="No models yet" text="Models from your providers show up here, each with who may use it.">
      <template #action>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" @click="startAdd('model')">
          Custom model
        </Button>
      </template>
    </EmptyState>

    <SettingsHeading title="API keys" description="Bring your own key and that provider bills you directly – its usage no longer counts toward your plan.">
      <template #actions>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" :aria-expanded="adding === 'key'" :disabled="loading" @click="startAdd('key')">
          Add key
        </Button>
      </template>
    </SettingsHeading>
    <section v-if="loading" class="sl-card" aria-label="API keys" aria-busy="true">
      <SettingsRow size="sm" inline aria-hidden="true">
        <template #lead>
          <Skeleton :width="28" :height="28" :radius="8" />
        </template>
        <template #title>
          <Skeleton :width="120" :height="8" line />
        </template>
      </SettingsRow>
    </section>
    <section v-else-if="v.keys.length || adding === 'key'" class="sl-card" aria-label="API keys">
      <SettingsRow v-for="k in v.keys" :key="k.provider" size="sm" class="sm-removable" inline>
        <template #lead>
          <span class="sl-tile" data-size="sm" aria-hidden="true">
            <UIcon :name="logoOf(k.provider)?.logo ?? 'i-hugeicons-key-01'" :style="{ color: logoOf(k.provider)?.color ?? 'var(--as-ink)' }" />
          </span>
        </template>
        <template #title>
          <span class="flex min-w-0 items-center gap-2.5">
            {{ k.provider }}<code class="sl-code">{{ k.masked }}</code>
          </span>
        </template>
        <template #description>
          {{ k.added }}
        </template>
        <button type="button" class="sl-icon-btn sm-remove" :aria-label="`Remove ${k.provider} key`" title="Remove" @click="removeKey(k)">
          <UIcon name="i-hugeicons-delete-02" />
        </button>
      </SettingsRow>
      <form v-if="adding === 'key'" ref="keyForm" class="sm-form sl-rise" aria-label="Add key" @submit.prevent="addKey" @keydown.esc.stop="adding = null">
        <Select v-model="draft.provider" :options="keyOptions" aria-label="Provider" class="w-40" />
        <TextField v-model="draft.key" type="password" class="sm-form-grow" placeholder="Paste the key" aria-label="API key" spellcheck="false" autocomplete="off" />
        <span class="flex items-center gap-2">
          <Button variant="secondary" size="sm" @click="adding = null">
            Cancel
          </Button>
          <Button variant="primary" size="sm" type="submit" :disabled="!draft.key.trim()">
            Add
          </Button>
        </span>
      </form>
    </section>
    <EmptyState v-else class="sm-empty" icon="i-hugeicons-key-01" title="No API keys" text="Usage runs on your plan until you add a provider's key.">
      <template #action>
        <Button variant="secondary" size="sm" icon="i-hugeicons-plus-sign" @click="startAdd('key')">
          Add key
        </Button>
      </template>
    </EmptyState>
  </SettingsLayout>
</template>

<style>
.sl-card > .sm-auto {
  box-shadow: none;
}
.sm-tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 36px;
}
.sm-filter {
  margin-right: auto;
}
.sm-search {
  width: 220px;
}
.sm-tools + .sl-card,
.sm-tools + .est.sm-empty {
  margin-top: 12px;
}
.sm-form {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 10px 16px;
}
.sm-form-name {
  width: 180px;
}
.sm-form-grow {
  flex: 1;
  min-width: 0;
}

.sm-region {
  margin-top: 28px;
}
.sm-tools + .sm-form + .sm-region {
  margin-top: 20px;
}
.sm-region > h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  color: var(--as-strong);
  font-weight: 500;
  line-height: 20px;
}
.sm-region > h3 small {
  margin-left: 2px;
  color: var(--as-faint);
  font-size: 12px;
}
.sm-flag {
  font-size: 14px;
  line-height: 1;
}
.sm-region > .sl-card {
  margin-top: 0;
}
.sm-region > .sl-card + .sl-card {
  margin-top: 8px;
}

.sm-provider-head {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 56px;
  padding: 0 14px;
  border-radius: 12px;
  text-align: left;
}
.sm-provider-head > b {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--as-strong);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sm-provider-head .sl-tile > .iconify {
  width: 15px;
  height: 15px;
}
.sm-chevron {
  flex: none;
  width: 16px;
  height: 16px;
  color: var(--as-muted);
  transition: rotate 260ms var(--as-ease);
}
.sm-provider[data-open] .sm-chevron {
  rotate: 180deg;
}
.sm-provider-body {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 320ms var(--as-ease);
}
.sm-provider[data-open] > .sm-provider-body {
  grid-template-rows: 1fr;
}
.sm-provider-body > div {
  min-height: 0;
  overflow: hidden;
}
/* The card's own hairlines: under the head and between rows */
.sl-card.sm-provider > .sm-provider-body {
  box-shadow: none;
}
.sm-provider-body .sl-row {
  box-shadow: inset 0 0.5px 0 0 var(--as-line);
}
@media (prefers-reduced-motion: reduce) {
  .sm-provider-body,
  .sm-chevron {
    transition: none;
  }
}

.est.sm-empty {
  margin-top: 12px;
}
.sm-remove {
  opacity: 0;
  transition: opacity 140ms;
}
.sm-removable:hover .sm-remove,
.sm-remove:focus-visible {
  opacity: 1;
}
@media (pointer: coarse) {
  .sm-remove {
    opacity: 1;
  }
}

@container (max-width: 600px) {
  .sm-tools {
    flex-wrap: wrap;
  }
  .sm-filter {
    flex-basis: 100%;
  }
  .sm-search {
    flex: 1;
    width: auto;
  }
  .sm-form {
    flex-wrap: wrap;
  }
  .sm-form > * {
    flex: 1 1 100%;
  }
}
</style>
