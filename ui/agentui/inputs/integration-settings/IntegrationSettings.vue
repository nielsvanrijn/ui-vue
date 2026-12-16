<script lang="ts">
export interface IntegrationValues {
  enabled: boolean
  /** Without the protocol, e.g. "lumen-studio.com" */
  siteUrl: string
  timeZone: string
  apiKey: string
}

export const defaultTimeZones = [
  '(GMT −08:00) Los Angeles',
  '(GMT −05:00) New York',
  '(GMT −03:00) São Paulo',
  '(GMT +00:00) London',
  '(GMT +01:00) Berlin',
  '(GMT +01:00) Amsterdam',
  '(GMT +01:00) Warsaw',
  '(GMT +02:00) Athens',
  '(GMT +04:00) Dubai',
  '(GMT +05:30) Mumbai',
  '(GMT +08:00) Singapore',
  '(GMT +09:00) Tokyo',
  '(GMT +10:00) Sydney',
]

const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i

export function isDomain(v: string) {
  return DOMAIN.test(v.trim())
}

function demoKey() {
  const hex = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
  return `sk_live_${hex}`
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

export interface IntegrationSettingsProps {
  name: string
  /** Small number next to the name */
  count?: number
  /** Line under the name; switching off shows a paused note instead */
  meta?: string
  defaultValues?: Partial<IntegrationValues>
  /** Helper text under the address field */
  siteHint?: string
  timeZones?: string[]
  /** Creates a key – a random demo key without it */
  onGenerateKey?: () => string | Promise<string>
  /** Called with all values from the save row */
  onSave?: (values: IntegrationValues) => void | Promise<void>
}

const props = withDefaults(defineProps<IntegrationSettingsProps>(), {
  timeZones: () => defaultTimeZones,
})
const emit = defineEmits<{ toggle: [enabled: boolean] }>()
defineSlots<{
  /** Logo in the small white tile of the header */
  logo?: () => unknown
}>()

const uid = useId()

function initial(): IntegrationValues {
  return {
    enabled: props.defaultValues?.enabled ?? true,
    siteUrl: props.defaultValues?.siteUrl ?? '',
    timeZone: props.defaultValues?.timeZone ?? props.timeZones[0] ?? '',
    apiKey: props.defaultValues?.apiKey ?? '',
  }
}
const saved = ref(initial())
const values = ref(initial())

const enabled = ref(saved.value.enabled)
const settled = ref(true)
let foldTimer: ReturnType<typeof setTimeout> | undefined
function setEnabled(v: boolean) {
  enabled.value = v
  settled.value = false
  closeTz(false)
  clearTimeout(foldTimer)
  // Matches the fold transition; also right when reduced motion skips it
  foldTimer = setTimeout(() => (settled.value = enabled.value), 440)
  values.value.enabled = v
  saved.value.enabled = v
  emit('toggle', v)
}

const dirty = computed(() => (['siteUrl', 'timeZone', 'apiKey'] as const).some(k => values.value[k] !== saved.value[k]))
const siteValid = computed(() => !values.value.siteUrl || isDomain(values.value.siteUrl))
const siteOk = computed(() => !!values.value.siteUrl && siteValid.value)

// API key
const generating = ref(false)
const freshKey = ref(false)
const showKey = ref(true)
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function generate() {
  if (generating.value) return
  generating.value = true
  try {
    const key = props.onGenerateKey ? await props.onGenerateKey() : demoKey()
    values.value.apiKey = key
    freshKey.value = true
    showKey.value = true
  }
  finally {
    generating.value = false
  }
}
const maskedKey = computed(() => {
  const k = values.value.apiKey
  return showKey.value ? k : `${k.slice(0, 8)}${'•'.repeat(Math.max(0, Math.min(24, k.length - 12)))}${k.slice(-4)}`
})
async function copy() {
  try {
    await navigator.clipboard.writeText(values.value.apiKey)
  }
  catch {}
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 1400)
}

// Site address: a pasted URL keeps only its host
function onSiteInput(e: Event) {
  const el = e.target as HTMLInputElement
  const v = el.value.replace(/^\s*https?:\/\//i, '')
  if (v !== el.value) el.value = v
  values.value.siteUrl = v
}

// Time zone picker
const tzOpen = ref(false)
const tzQuery = ref('')
const tzActive = ref(0)
// Highlight the active option only once the pointer or arrow keys have moved it
const tzMoved = ref(false)
const tzButton = ref<HTMLButtonElement>()
const tzSearch = ref<HTMLInputElement>()
const tzRoot = ref<HTMLElement>()
const tzList = ref<HTMLElement>()
const tzMatches = computed(() => {
  const q = tzQuery.value.trim().toLowerCase().replace('-', '−')
  return q ? props.timeZones.filter(z => z.toLowerCase().includes(q)) : props.timeZones
})
watch(tzMatches, () => (tzActive.value = 0))
function openTz() {
  tzOpen.value = true
  tzQuery.value = ''
  tzMoved.value = false
  tzActive.value = Math.max(0, props.timeZones.indexOf(values.value.timeZone))
  nextTick(() => {
    tzSearch.value?.focus()
    scrollTz()
  })
}
function closeTz(refocus = true) {
  tzOpen.value = false
  if (refocus) tzButton.value?.focus()
}
function pickTz(z: string) {
  values.value.timeZone = z
  closeTz()
}
function scrollTz() {
  nextTick(() => tzList.value?.querySelector<HTMLElement>(`[data-i="${tzActive.value}"]`)?.scrollIntoView({ block: 'nearest' }))
}
function onTzKey(e: KeyboardEvent) {
  const n = tzMatches.value.length
  if (e.key === 'ArrowDown' && n) tzActive.value = (tzActive.value + 1) % n
  else if (e.key === 'ArrowUp' && n) tzActive.value = (tzActive.value - 1 + n) % n
  else if (e.key === 'Enter') {
    const z = tzMatches.value[tzActive.value]
    if (z) pickTz(z)
  }
  else if (e.key === 'Escape') closeTz()
  else if (e.key === 'Tab') return closeTz(false)
  else return
  tzMoved.value = true
  e.preventDefault()
  e.stopPropagation()
  scrollTz()
}
function onDocDown(e: PointerEvent) {
  if (!tzRoot.value?.contains(e.target as Node)) closeTz(false)
}
watch(tzOpen, (o) => {
  if (typeof document === 'undefined') return
  if (o) document.addEventListener('pointerdown', onDocDown)
  else document.removeEventListener('pointerdown', onDocDown)
})
onBeforeUnmount(() => {
  clearTimeout(copyTimer)
  clearTimeout(foldTimer)
  if (typeof document !== 'undefined') document.removeEventListener('pointerdown', onDocDown)
})

// Save row
const saving = ref(false)
async function save() {
  if (!siteValid.value || saving.value) return
  saving.value = true
  try {
    const snapshot = { ...values.value, enabled: enabled.value }
    await props.onSave?.(snapshot)
    saved.value = { ...snapshot }
    freshKey.value = false
  }
  finally {
    saving.value = false
  }
}
function discard() {
  values.value = { ...saved.value, enabled: enabled.value }
  freshKey.value = false
}

const announce = computed(() => (freshKey.value ? 'New API key created. Copy it now – it is shown in full only once.' : ''))
</script>

<template>
  <section class="ins" :aria-labelledby="`${uid}-name`">
    <header class="ins-head">
      <span class="ins-tile" aria-hidden="true"><slot name="logo" /></span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h3 :id="`${uid}-name`" class="ins-name">
            {{ name }}
          </h3>
          <span v-if="count !== undefined" class="ins-count">{{ count }}</span>
        </div>
        <p class="ins-meta">
          {{ enabled ? meta : 'Paused – no data is synced' }}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        class="ins-switch"
        :aria-checked="enabled"
        :aria-label="`Sync with ${name}`"
        @click="setEnabled(!enabled)"
      >
        <span class="ins-thumb" />
      </button>
    </header>

    <div class="ins-fold ins-fold--body" :data-open="enabled || undefined" :data-settled="settled || undefined" :inert="!enabled || undefined">
      <div class="min-h-0 overflow-hidden">
        <!-- API key -->
        <div class="ins-section">
          <div :id="`${uid}-key`" class="ins-label">
            API key
          </div>
          <div v-if="values.apiKey" class="ins-key" :data-fresh="freshKey || undefined">
            <code class="ins-code" :aria-labelledby="`${uid}-key`">{{ maskedKey }}</code>
            <button type="button" class="ins-icon" :aria-label="showKey ? 'Hide key' : 'Show key'" @click="showKey = !showKey">
              <UIcon :name="showKey ? 'i-lucide-eye-off' : 'i-lucide-eye'" mode="svg" class="ins-glyph" />
            </button>
            <button type="button" class="ins-icon" :aria-label="copied ? 'Copied' : 'Copy key'" @click="copy">
              <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" mode="svg" class="ins-glyph" :class="!copied && 'ins-glyph--copy'" />
            </button>
            <button type="button" class="ins-btn ms-0.5" :disabled="generating" @click="generate">
              {{ generating ? 'Generating…' : 'Regenerate' }}
            </button>
          </div>
          <button v-else type="button" class="ins-generate" :disabled="generating" :aria-describedby="`${uid}-key`" @click="generate">
            <span class="flex-1 truncate">{{ generating ? 'Generating…' : 'Generate a new API key' }}</span>
            <UIcon name="i-lucide-key-round" mode="svg" class="ins-glyph ins-glyph--key" />
          </button>
          <p v-if="freshKey" class="ins-hint ins-hint--ok">
            Copy it now – it is shown in full only once.
          </p>
          <p class="sr-only" aria-live="polite">
            {{ announce }}
          </p>
        </div>

        <!-- Site address -->
        <div class="ins-section">
          <label :for="`${uid}-site`" class="ins-label">Site address</label>
          <div class="ins-field gap-0.5" :data-invalid="!siteValid || undefined">
            <span class="ins-dim" aria-hidden="true">https://</span>
            <input
              :id="`${uid}-site`"
              :value="values.siteUrl"
              type="text"
              inputmode="url"
              autocomplete="url"
              spellcheck="false"
              class="ins-input"
              :aria-invalid="!siteValid"
              :aria-describedby="`${uid}-site-hint`"
              @input="onSiteInput"
            >
            <UIcon v-if="siteOk" name="i-lucide-check" mode="svg" class="ins-glyph ins-valid" aria-hidden="true" />
          </div>
          <p v-if="!siteValid" :id="`${uid}-site-hint`" class="ins-hint ins-hint--error">
            That doesn't look like a domain – try something like yourstore.com
          </p>
          <p v-else-if="siteHint" :id="`${uid}-site-hint`" class="ins-hint">
            {{ siteHint }}
          </p>
        </div>

        <!-- Time zone -->
        <div class="ins-section">
          <div :id="`${uid}-tz`" class="ins-label">
            Time zone
          </div>
          <div ref="tzRoot" class="relative">
            <button
              ref="tzButton"
              type="button"
              class="ins-field ins-field--button gap-2"
              aria-haspopup="listbox"
              :aria-expanded="tzOpen"
              :aria-labelledby="`${uid}-tz ${uid}-tz-v`"
              @click="tzOpen ? closeTz() : openTz()"
            >
              <span :id="`${uid}-tz-v`" class="min-w-0 flex-1 truncate">{{ values.timeZone }}</span>
              <UIcon name="i-lucide-clock" mode="svg" class="ins-glyph ins-icon-dim" />
            </button>
            <div v-if="tzOpen" class="ins-pop">
              <div class="ins-pop-search">
                <UIcon name="i-lucide-search" mode="svg" class="ins-glyph ins-icon-dim" />
                <input
                  ref="tzSearch"
                  v-model="tzQuery"
                  type="text"
                  role="combobox"
                  aria-expanded="true"
                  aria-autocomplete="list"
                  :aria-controls="`${uid}-tz-list`"
                  :aria-activedescendant="tzMatches.length ? `${uid}-tz-${tzActive}` : undefined"
                  aria-label="Search city or offset"
                  placeholder="Search city or offset"
                  class="ins-input"
                  @keydown="onTzKey"
                >
              </div>
              <ul :id="`${uid}-tz-list`" ref="tzList" role="listbox" :aria-labelledby="`${uid}-tz`" class="ins-list">
                <li
                  v-for="(z, i) in tzMatches"
                  :id="`${uid}-tz-${i}`"
                  :key="z"
                  :data-i="i"
                  role="option"
                  :aria-selected="z === values.timeZone"
                  class="ins-option"
                  :data-active="(tzMoved && i === tzActive) || undefined"
                  @pointermove="tzActive = i; tzMoved = true"
                  @click="pickTz(z)"
                >
                  <span class="min-w-0 flex-1 truncate">{{ z }}</span>
                  <UIcon v-if="z === values.timeZone" name="i-lucide-check" mode="svg" class="ins-glyph ins-on" />
                </li>
                <li v-if="!tzMatches.length" class="ins-empty">
                  No time zone matches
                </li>
              </ul>
            </div>
          </div>
        </div>

        <!-- Save row -->
        <div class="ins-fold ins-fold--save" :data-open="dirty || undefined" :inert="!dirty || undefined">
          <div class="ins-save-clip">
            <div class="ins-save">
              <span class="min-w-0 flex-1 truncate">Unsaved changes</span>
              <div class="flex gap-1.5">
                <button type="button" class="ins-btn" @click="discard">
                  Discard
                </button>
                <button type="button" class="ins-btn ins-btn--solid" :disabled="!siteValid || saving" @click="save">
                  {{ saving ? 'Saving…' : 'Save' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.ins {
  --ins-bg: #fff;
  --ins-text: rgb(0 0 0 / 0.88);
  --ins-strong: #000;
  --ins-muted: rgb(0 0 0 / 0.61);
  --ins-dimmed: rgb(0 0 0 / 0.45);
  --ins-faint: rgb(0 0 0 / 0.27);
  --ins-icon: rgb(0 0 0 / 0.447);
  --ins-line: rgb(0 0 0 / 0.06);
  --ins-chip: rgb(0 0 0 / 0.06);
  --ins-fill: rgb(0 0 0 / 0.03);
  --ins-fill-line: rgb(0 0 0 / 0.06);
  --ins-hover: rgb(0 0 0 / 0.04);
  --ins-on: rgb(0 96 226 / 0.765);
  --ins-off: rgb(0 0 0 / 0.12);
  --ins-thumb: #fff;
  --ins-thumb-shadow: var(--ins-raise);
  --ins-ok: #1e8a4f;
  --ins-ok-bg: rgb(95 200 138 / 0.08);
  --ins-error: #f04438;
  --ins-error-bg: rgb(240 68 56 / 0.08);
  --ins-solid: rgb(0 0 0 / 0.88);
  --ins-solid-text: #fcfcfc;
  --ins-pop: #fff;
  --ins-raise: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ins-focus: 0 0 0 0.5px rgb(0 0 0 / 0.16), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --ins-pop-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 12px 28px -10px rgb(0 0 0 / 0.16), 0 1px 2px rgb(0 0 0 / 0.05);
  --ins-ease: cubic-bezier(0.22, 1, 0.36, 1);
  width: 100%;
  max-width: 500px;
  border-radius: 10px;
  background: var(--ins-bg);
  box-shadow: var(--ins-raise);
  font-size: 13px;
  line-height: 20px;
  color: var(--ins-text);
  -webkit-font-smoothing: antialiased;
}
.dark .ins,
[data-theme='dark'] .ins {
  --ins-bg: #1c1c1e;
  --ins-text: rgb(255 255 255 / 0.9);
  --ins-strong: #fff;
  --ins-muted: rgb(255 255 255 / 0.62);
  --ins-dimmed: rgb(255 255 255 / 0.46);
  --ins-faint: rgb(255 255 255 / 0.3);
  --ins-icon: rgb(255 255 255 / 0.5);
  --ins-line: rgb(255 255 255 / 0.08);
  --ins-chip: rgb(255 255 255 / 0.08);
  --ins-fill: rgb(255 255 255 / 0.04);
  --ins-fill-line: rgb(255 255 255 / 0.08);
  --ins-hover: rgb(255 255 255 / 0.06);
  --ins-on: #4fb0fe;
  --ins-off: rgb(255 255 255 / 0.16);
  --ins-thumb: #f4f4f5;
  --ins-thumb-shadow: 0 1px 2px rgb(0 0 0 / 0.4);
  --ins-ok: #5fc88a;
  --ins-ok-bg: rgb(125 207 159 / 0.14);
  --ins-error: #ff6b5f;
  --ins-error-bg: rgb(255 107 95 / 0.14);
  --ins-solid: rgb(255 255 255 / 0.9);
  --ins-solid-text: #161618;
  --ins-pop: #232326;
  --ins-raise: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px rgb(0 0 0 / 0.4);
  --ins-focus: 0 0 0 0.5px rgb(255 255 255 / 0.16), 0 1px 2px rgb(0 0 0 / 0.4);
  --ins-pop-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.12), 0 12px 28px -10px rgb(0 0 0 / 0.6);
}
.ins-head { display: flex; align-items: center; gap: 12px; padding: 16px; }
.ins-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 8px;
  background: var(--ins-bg);
  box-shadow: var(--ins-raise);
}
.ins-name { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 15px; line-height: 24px; font-weight: 500; color: var(--ins-strong); }
.ins-count {
  flex-shrink: 0;
  height: 16px;
  padding: 0 5px;
  border-radius: 5px;
  background: var(--ins-chip);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--ins-muted);
}
.ins-meta { margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; line-height: 16px; color: var(--ins-dimmed); }
.ins-switch {
  position: relative;
  flex-shrink: 0;
  width: 28px;
  height: 16px;
  border-radius: 8px;
  background: var(--ins-off);
  cursor: pointer;
  transition: background-color 220ms;
}
.ins-switch[aria-checked='true'] { background: var(--ins-on); }
.ins-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--ins-thumb);
  box-shadow: var(--ins-thumb-shadow);
  transition: transform 280ms var(--ins-ease);
}
.ins-switch[aria-checked='true'] .ins-thumb { transform: translateX(12px); }
.ins-fold { display: grid; grid-template-rows: 0fr; }
.ins-fold--body { opacity: 0; transition: grid-template-rows 420ms var(--ins-ease), opacity 260ms; }
.ins-fold--save { transition: grid-template-rows 360ms var(--ins-ease); }
.ins-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
/* The time zone popup has to escape the fold once it has opened */
.ins-fold[data-open][data-settled] > div { overflow: visible; }
.ins-section { padding: 14px 16px 16px; border-top: 1px solid var(--ins-line); }
.ins-label { display: block; margin-bottom: 6px; font-weight: 500; color: var(--ins-text); }
.ins-glyph { display: block; flex-shrink: 0; width: 16px; height: 16px; }
.ins-glyph path, .ins-glyph circle, .ins-glyph rect { stroke-width: 1.8; }
.ins-icon-dim { color: var(--ins-icon); }
/* The original's key is solid: fill Lucide's outline and punch its hole in the field colour */
.ins-glyph--key path { fill: currentColor; stroke: none; }
.ins-glyph--key { transform: scale(0.9); }
.ins-glyph--key circle { r: 1.7px; fill: color-mix(in srgb, var(--ins-bg), var(--ins-strong) 4%); stroke: none; }
.ins-dim { color: var(--ins-faint); }
.ins-input { min-width: 0; flex: 1; height: 100%; background: transparent; color: var(--ins-text); outline: none; }
.ins-input::placeholder { color: var(--ins-faint); }
.ins-field {
  display: flex;
  align-items: center;
  width: 100%;
  height: 32px;
  padding: 0 8px 0 10px;
  border-radius: 8px;
  background: var(--ins-bg);
  box-shadow: var(--ins-raise);
  text-align: left;
  color: var(--ins-text);
  transition: box-shadow 160ms, background-color 160ms;
}
.ins-field:focus-within, .ins-field--button:focus-visible {
  box-shadow: var(--ins-focus);
  outline: none;
}
.ins-field[data-invalid] { background: var(--ins-error-bg); box-shadow: inset 0 0 0 0.5px rgb(240 68 56 / 0.35); }
.ins-field--button { cursor: pointer; }
.ins-valid { color: var(--ins-ok); }
.ins-on { color: var(--ins-on); }
.ins-generate {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  padding: 0 8px 0 10px;
  border-radius: 8px;
  background: var(--ins-fill);
  box-shadow: inset 0 0 0 0.5px var(--ins-fill-line);
  text-align: left;
  color: var(--ins-muted);
  cursor: pointer;
  transition: background-color 160ms, color 160ms;
}
.ins-generate .ins-glyph { color: var(--ins-icon); transition: color 160ms; }
.ins-generate:hover:not(:disabled) { background: var(--ins-hover); color: var(--ins-text); }
.ins-generate:hover:not(:disabled) .ins-glyph { color: var(--ins-text); }
.ins-generate:disabled { cursor: progress; }
.ins-key {
  display: flex;
  align-items: center;
  gap: 2px;
  height: 36px;
  padding: 0 4px 0 10px;
  border-radius: 8px;
  background: var(--ins-fill);
  box-shadow: inset 0 0 0 0.5px var(--ins-fill-line);
}
.ins-key[data-fresh] { background: var(--ins-ok-bg); box-shadow: none; }
.ins-code {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  line-height: 16px;
  color: var(--ins-text);
}
.ins-icon {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--ins-icon);
  cursor: pointer;
  transition: color 160ms, background-color 160ms;
}
.ins-icon .ins-glyph { transform: scale(0.8); }
.ins-icon .ins-glyph :is(path, circle, rect) { stroke-width: 2.25; }
/* Front copy on the left, like the original */
.ins-icon .ins-glyph--copy { transform: scale(-0.8, 0.8); }
.ins-icon:hover { color: var(--ins-text); background: var(--ins-hover); }
.ins-hint { margin: 6px 0 0; font-size: 12px; line-height: 16px; color: var(--ins-dimmed); }
.ins-hint--ok { color: var(--ins-ok); }
.ins-hint--error { color: var(--ins-error); }
.ins-btn {
  flex-shrink: 0;
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--ins-bg);
  box-shadow: var(--ins-raise);
  font-weight: 500;
  color: var(--ins-strong);
  cursor: pointer;
  transition: box-shadow 140ms, background-color 140ms;
}
.ins-btn:hover:not(:disabled) { background: color-mix(in oklab, var(--ins-bg), var(--ins-strong) 4%); }
.ins-btn--solid { min-width: 56px; background: var(--ins-solid); color: var(--ins-solid-text); box-shadow: none; }
.ins-btn--solid:hover:not(:disabled) { background: var(--ins-strong); }
.ins-btn--solid:disabled { opacity: 0.5; cursor: not-allowed; }
.ins-switch:focus-visible, .ins-btn:focus-visible, .ins-icon:focus-visible, .ins-generate:focus-visible { outline: 2px solid var(--ins-on); outline-offset: 2px; }
.ins-save-clip { min-height: 0; overflow: hidden; border-top: 1px solid var(--ins-line); }
.ins-save { display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 16px; color: var(--ins-muted); }
.ins-pop {
  position: absolute;
  inset-inline: 0;
  top: calc(100% + 6px);
  z-index: 20;
  padding: 4px;
  border-radius: 10px;
  background: var(--ins-pop);
  box-shadow: var(--ins-pop-shadow);
}
.ins-pop-search { display: flex; align-items: center; gap: 8px; height: 32px; margin-bottom: 4px; padding: 0 8px; border-bottom: 1px solid var(--ins-line); }
.ins-list { display: flex; flex-direction: column; gap: 1px; max-height: 200px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
.ins-option { display: flex; flex-shrink: 0; align-items: center; gap: 8px; height: 32px; padding: 0 8px; border-radius: 6px; cursor: pointer; }
.ins-option[data-active] { background: var(--ins-hover); }
.ins-empty { padding: 6px 8px; font-size: 12px; color: var(--ins-dimmed); }
@media (prefers-reduced-motion: reduce) {
  .ins *, .ins-fold { transition: none !important; }
}
</style>
