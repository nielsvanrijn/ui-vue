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
  '(GMT +02:00) Athens',
  '(GMT +04:00) Dubai',
  '(GMT +05:30) Mumbai',
  '(GMT +08:00) Singapore',
  '(GMT +09:00) Tokyo',
  '(GMT +11:00) Sydney',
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
  foldTimer = setTimeout(() => (settled.value = enabled.value), 340)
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
    const key = props.onGenerateKey ? await props.onGenerateKey() : await new Promise<string>(r => setTimeout(() => r(demoKey()), 600))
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
  <section class="ins w-full max-w-[560px] rounded-xl bg-default text-[13px]/5 text-default" :aria-labelledby="`${uid}-name`">
    <!-- Header -->
    <header class="flex items-center gap-3.5 p-[18px]">
      <span class="ins-tile" aria-hidden="true"><slot name="logo" /></span>
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-2">
          <h3 :id="`${uid}-name`" class="m-0 truncate text-[15px]/6 font-medium text-highlighted">
            {{ name }}
          </h3>
          <span v-if="count !== undefined" class="ins-count">{{ count }}</span>
        </div>
        <p class="m-0 truncate text-xs text-muted">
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

    <div class="ins-fold" :data-open="enabled || undefined" :data-settled="settled || undefined" :inert="!enabled || undefined">
      <div class="min-h-0 overflow-hidden">
        <!-- API key -->
        <div class="ins-section">
          <div :id="`${uid}-key`" class="ins-label">
            API key
          </div>
          <div v-if="values.apiKey" class="ins-key" :data-fresh="freshKey || undefined">
            <code class="min-w-0 flex-1 truncate text-xs text-highlighted" :aria-labelledby="`${uid}-key`">{{ maskedKey }}</code>
            <button type="button" class="ins-icon" :aria-label="showKey ? 'Hide key' : 'Show key'" @click="showKey = !showKey">
              <UIcon :name="showKey ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="size-4" />
            </button>
            <button type="button" class="ins-icon" :aria-label="copied ? 'Copied' : 'Copy key'" @click="copy">
              <UIcon :name="copied ? 'i-lucide-check' : 'i-lucide-copy'" class="size-4" />
            </button>
            <button type="button" class="ins-btn ms-0.5" :disabled="generating" @click="generate">
              {{ generating ? 'Generating…' : 'Regenerate' }}
            </button>
          </div>
          <button v-else type="button" class="ins-generate" :disabled="generating" :aria-describedby="`${uid}-key`" @click="generate">
            <span class="flex-1 truncate text-start">{{ generating ? 'Generating…' : 'Generate a new API key' }}</span>
            <UIcon name="i-lucide-key-round" class="size-4 shrink-0" />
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
          <div class="ins-field" :data-invalid="!siteValid || undefined">
            <span class="text-dimmed" aria-hidden="true">https://</span>
            <input
              :id="`${uid}-site`"
              :value="values.siteUrl"
              type="text"
              inputmode="url"
              autocomplete="url"
              spellcheck="false"
              class="min-w-0 flex-1 bg-transparent text-highlighted outline-none"
              :aria-invalid="!siteValid"
              :aria-describedby="`${uid}-site-hint`"
              @input="onSiteInput"
            >
            <UIcon v-if="siteOk" name="i-lucide-check" class="ins-valid size-4 shrink-0" aria-hidden="true" />
          </div>
          <p v-if="!siteValid" :id="`${uid}-site-hint`" class="ins-hint ins-hint--error">
            That doesn't look like a domain – try something like yourstore.com
          </p>
          <p v-else-if="siteHint" :id="`${uid}-site-hint`" class="ins-hint">
            {{ siteHint }}
          </p>
        </div>

        <!-- Time zone -->
        <div ref="tzRoot" class="ins-section relative">
          <div :id="`${uid}-tz`" class="ins-label">
            Time zone
          </div>
          <button
            ref="tzButton"
            type="button"
            class="ins-field ins-field--button"
            aria-haspopup="listbox"
            :aria-expanded="tzOpen"
            :aria-labelledby="`${uid}-tz ${uid}-tz-v`"
            @click="tzOpen ? closeTz() : openTz()"
          >
            <span :id="`${uid}-tz-v`" class="min-w-0 flex-1 truncate text-start text-highlighted">{{ values.timeZone }}</span>
            <UIcon name="i-lucide-clock" class="size-4 shrink-0 text-dimmed" />
          </button>
          <Transition name="ins-pop">
            <div v-if="tzOpen" class="ins-pop absolute inset-x-[18px] top-[calc(100%-14px)] z-20">
              <div class="ins-pop-search flex h-10 items-center gap-2 px-3">
                <UIcon name="i-lucide-search" class="size-4 shrink-0 text-dimmed" />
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
                  class="min-w-0 flex-1 bg-transparent text-[13px] text-highlighted outline-none placeholder:text-dimmed"
                  @keydown="onTzKey"
                >
              </div>
              <ul :id="`${uid}-tz-list`" ref="tzList" role="listbox" :aria-labelledby="`${uid}-tz`" class="m-0 max-h-[196px] list-none overflow-y-auto p-1">
                <li
                  v-for="(z, i) in tzMatches"
                  :id="`${uid}-tz-${i}`"
                  :key="z"
                  :data-i="i"
                  role="option"
                  :aria-selected="z === values.timeZone"
                  class="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2.5 text-[13px] text-highlighted"
                  :class="i === tzActive && 'bg-(--ui-ins-hover)'"
                  @pointermove="tzActive = i"
                  @click="pickTz(z)"
                >
                  <span class="min-w-0 flex-1 truncate">{{ z }}</span>
                  <UIcon v-if="z === values.timeZone" name="i-lucide-check" class="size-4 shrink-0 text-primary" />
                </li>
                <li v-if="!tzMatches.length" class="px-2.5 py-1.5 text-xs text-muted">
                  No time zone matches
                </li>
              </ul>
            </div>
          </Transition>
        </div>

        <!-- Save row -->
        <div class="ins-fold" :data-open="dirty || undefined" :inert="!dirty || undefined">
          <div class="min-h-0 overflow-hidden">
            <div class="ins-save flex h-12 items-center gap-2 ps-[18px] pe-2">
              <span class="min-w-0 flex-1 truncate text-[13px] text-muted">Unsaved changes</span>
              <button type="button" class="ins-btn ins-btn--lg" @click="discard">
                Discard
              </button>
              <button type="button" class="ins-btn ins-btn--lg ins-btn--solid" :disabled="!siteValid || saving" @click="save">
                {{ saving ? 'Saving…' : 'Save' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.ins {
  --ui-ins-line: #f0f0f0;
  --ui-ins-input: #eeeeee;
  --ui-ins-fill: #f7f7f7;
  --ui-ins-fill-line: #e8e8e8;
  --ui-ins-hover: #f3f3f3;
  --ui-ins-on: #3a80e0;
  --ui-ins-off: #e5e5e5;
  --ui-ins-ok: #1e8a4f;
  --ui-ins-ok-bg: #f2fbf6;
  --ui-ins-error: #f04438;
  --ui-ins-error-bg: #fef0ef;
  --ui-ins-error-line: #f9b4af;
  --ui-ins-solid: #1f1f1f;
  --ins-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-shadow: 0 0 0 1px #e8e8e8, 0 1px 2px rgb(0 0 0 / 0.04);
}
.dark .ins,
[data-theme='dark'] .ins {
  --ui-bg: #1c1c1e;
  --ui-text-highlighted: #f2f2f2;
  --ui-text-muted: #9f9fa0;
  --ui-text-dimmed: #7a7a7c;
  --ui-ins-line: #2e2e30;
  --ui-ins-input: #323233;
  --ui-ins-fill: #252527;
  --ui-ins-fill-line: #363638;
  --ui-ins-hover: #2a2a2c;
  --ui-ins-on: #4ca9f4;
  --ui-ins-off: #3a3a3c;
  --ui-ins-ok: #5fc88a;
  --ui-ins-ok-bg: #2a3530;
  --ui-ins-error: #ff6b5f;
  --ui-ins-error-bg: #3c2727;
  --ui-ins-error-line: #7b312d;
  --ui-ins-solid: #f2f2f2;
  box-shadow: 0 0 0 1px #313133;
  -webkit-font-smoothing: antialiased;
}
.ins-tile {
  display: grid;
  flex-shrink: 0;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 10px;
  background: #fff;
  box-shadow: 0 0 0 1px #ececec, 0 2px 6px -2px rgb(0 0 0 / 0.1);
}
.dark .ins-tile { background: #232325; box-shadow: 0 0 0 1px #313133, 0 2px 6px -2px rgb(0 0 0 / 0.4); }
.ins-count {
  display: inline-flex;
  align-items: center;
  height: 1.125rem;
  padding: 0 0.3125rem;
  border-radius: 0.25rem;
  background: var(--ui-ins-line);
  font-size: 11px;
  line-height: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-muted);
}
.ins-switch {
  position: relative;
  flex-shrink: 0;
  width: 32px;
  height: 18px;
  border-radius: 999px;
  background: var(--ui-ins-off);
  cursor: pointer;
  transition: background-color 160ms ease;
}
.ins-switch[aria-checked='true'] { background: var(--ui-ins-on); }
.ins-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #fff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transition: transform 180ms var(--ins-ease);
}
.ins-switch[aria-checked='true'] .ins-thumb { transform: translateX(14px); }
.ins-fold { display: grid; grid-template-rows: 0fr; transition: grid-template-rows 320ms var(--ins-ease); }
.ins-fold[data-open] { grid-template-rows: 1fr; }
/* The time zone popup has to escape the fold once it has opened */
.ins-fold[data-open][data-settled] > div { overflow: visible; }
.ins-section { padding: 16px 18px 18px; border-top: 1px solid var(--ui-ins-line); }
.ins-label { display: block; margin-bottom: 10px; font-size: 13px; line-height: 20px; font-weight: 500; color: var(--ui-text-highlighted); }
.ins-field {
  display: flex;
  align-items: center;
  width: 100%;
  height: 36px;
  padding: 0 11px 0 12px;
  border-radius: 8px;
  background: var(--ui-bg);
  box-shadow: inset 0 0 0 1px var(--ui-ins-input), 0 1px 1px rgb(0 0 0 / 0.04);
  font-size: 13px;
  transition: box-shadow 140ms ease, background-color 140ms ease;
}
.ins-field:focus-within, .ins-field--button:focus-visible, .ins-field--button[aria-expanded='true'] {
  box-shadow: inset 0 0 0 1px var(--ui-ins-on), 0 0 0 3px color-mix(in oklab, var(--ui-ins-on) 18%, transparent);
  outline: none;
}
.ins-field[data-invalid] { background: var(--ui-ins-error-bg); box-shadow: inset 0 0 0 1px var(--ui-ins-error-line); }
.ins-field--button { gap: 8px; cursor: pointer; }
.ins-valid { color: var(--ui-ins-ok); }
.ins-generate {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 36px;
  padding: 0 11px 0 12px;
  border-radius: 8px;
  background: var(--ui-ins-fill);
  box-shadow: inset 0 0 0 1px var(--ui-ins-fill-line);
  font-size: 13px;
  color: var(--ui-text-toned);
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}
.ins-generate:hover:not(:disabled) { background: var(--ui-ins-line); color: var(--ui-text-highlighted); }
.ins-generate:disabled { cursor: progress; color: var(--ui-text-muted); }
.ins-key {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 41px;
  padding: 0 4px 0 12px;
  border-radius: 8px;
  background: var(--ui-ins-fill);
  box-shadow: inset 0 0 0 1px var(--ui-ins-fill-line);
}
.ins-key[data-fresh] { background: var(--ui-ins-ok-bg); box-shadow: none; animation: ins-in 260ms var(--ins-ease); }
.ins-key code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: -0.01em; }
.ins-icon {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 6px;
  color: var(--ui-text-dimmed);
  cursor: pointer;
}
.ins-icon:hover { color: var(--ui-text-highlighted); background: color-mix(in oklab, var(--ui-text-highlighted) 6%, transparent); }
.ins-hint { margin: 6px 0 0; font-size: 12px; line-height: 16px; color: var(--ui-text-dimmed); }
.ins-hint--ok { color: var(--ui-ins-ok); }
.ins-hint--error { color: var(--ui-ins-error); }
.ins-btn {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  height: 30px;
  padding: 0 11px;
  border-radius: 6px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px #ebebeb, 0 1px 2px rgb(0 0 0 / 0.05);
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-highlighted);
  cursor: pointer;
  transition: background-color 120ms ease, opacity 120ms ease;
}
.dark .ins-btn { background: #232325; box-shadow: 0 0 0 1px #343436; }
.ins-btn:hover:not(:disabled) { background: var(--ui-ins-hover); }
.ins-btn--lg { height: 32px; padding: 0 14px; }
.ins-btn--solid, .dark .ins-btn--solid { background: var(--ui-ins-solid); color: var(--ui-bg); box-shadow: none; }
.ins-btn--solid:hover:not(:disabled), .dark .ins-btn--solid:hover:not(:disabled) { background: color-mix(in oklab, var(--ui-ins-solid) 86%, var(--ui-bg)); }
.ins-btn--solid:disabled { background: #a3a3a3; cursor: not-allowed; }
.dark .ins-btn--solid:disabled { background: #555557; color: #9f9fa0; }
.ins-switch:focus-visible, .ins-btn:focus-visible, .ins-icon:focus-visible, .ins-generate:focus-visible { outline: 2px solid var(--ui-ins-on); outline-offset: 2px; }
.ins-save { border-top: 1px solid var(--ui-ins-line); }
.ins-pop {
  overflow: hidden;
  border-radius: 10px;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-ins-input), 0 12px 32px -8px rgb(0 0 0 / 0.16);
}
.dark .ins-pop { background: #232325; box-shadow: 0 0 0 1px #343436, 0 12px 32px -8px rgb(0 0 0 / 0.6); }
.ins-pop-search { border-bottom: 1px solid var(--ui-ins-line); }
.ins-pop-enter-active { transition: opacity 140ms ease, transform 180ms var(--ins-ease); }
.ins-pop-leave-active { transition: opacity 100ms ease; }
.ins-pop-enter-from, .ins-pop-leave-to { opacity: 0; transform: translateY(-4px); }
@keyframes ins-in { from { opacity: 0; transform: translateY(2px); } }
@media (prefers-reduced-motion: reduce) {
  .ins *, .ins-fold { transition: none !important; animation: none !important; }
}
</style>
