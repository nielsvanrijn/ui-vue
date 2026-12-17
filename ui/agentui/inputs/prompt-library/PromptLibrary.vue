<script lang="ts">
export type PromptTone = 'blue' | 'violet' | 'amber' | 'green' | 'red' | 'gray'
export interface PromptVariable { description?: string, default?: string }
export interface PromptTemplate {
  id: string
  title: string
  category?: string
  tone?: PromptTone
  /** Holds the variables in curly braces, e.g. {audience} */
  body: string
  variables?: Record<string, PromptVariable>
}

/** glue: punctuation right after a variable, kept on its line */
type Part = { text: string } | { name: string, glue?: string }

const TONES: PromptTone[] = ['blue', 'violet', 'amber', 'green', 'red', 'gray']
const VAR = /\{([\w-]+)\}/g

function parse(body: string): Part[] {
  const parts: Part[] = []
  let last = 0
  for (const m of body.matchAll(VAR)) {
    if (m.index! > last) parts.push({ text: body.slice(last, m.index) })
    last = m.index! + m[0].length
    const glue = /^[^\s{]+/.exec(body.slice(last))?.[0]
    parts.push({ name: m[1]!, glue })
    last += glue?.length ?? 0
  }
  if (last < body.length) parts.push({ text: body.slice(last) })
  return parts
}

function braced(name: string) {
  return `{${name}}`
}

function names(body: string) {
  return [...new Set([...body.matchAll(VAR)].map(m => m[1]!))]
}

// About four characters per token
function tokens(text: string) {
  return Math.max(1, Math.ceil(text.length / 4))
}

/** Restarts a CSS animation keyed on a data attribute */
function replay(el: Element | null | undefined, attr: string) {
  if (!el) return
  el.removeAttribute(attr)
  void (el as HTMLElement).offsetWidth
  el.setAttribute(attr, '')
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, useId, watch, watchEffect } from 'vue'

export interface PromptLibraryProps {
  templates: PromptTemplate[]
  /** Id of the chosen template, for v-model */
  modelValue?: string
  /** Id chosen at first when uncontrolled – the first template by default */
  defaultValue?: string
  /** Heading above the list */
  title?: string
  /** Label of the use button */
  useLabel?: string
}

const props = withDefaults(defineProps<PromptLibraryProps>(), {
  modelValue: undefined,
  title: 'Prompts',
  useLabel: 'Use prompt',
})
const emit = defineEmits<{
  'update:modelValue': [id: string]
  'use': [prompt: string, template: PromptTemplate, values: Record<string, string>]
  'copy': [prompt: string]
}>()

const id = useId()
const chosenState = ref(props.defaultValue ?? props.templates[0]?.id)
const chosenId = computed(() => props.modelValue ?? chosenState.value)
const template = computed(() => props.templates.find(t => t.id === chosenId.value) ?? props.templates[0])

function select(tid: string) {
  if (tid === chosenId.value) return
  if (props.modelValue === undefined) chosenState.value = tid
  emit('update:modelValue', tid)
}

// Category colors follow the order the categories appear
const toneOf = computed(() => {
  const map = new Map<string, PromptTone>()
  for (const t of props.templates) if (t.category && !map.has(t.category)) map.set(t.category, TONES[map.size % TONES.length]!)
  return (t: PromptTemplate) => t.tone ?? (t.category ? map.get(t.category)! : 'gray')
})

// Values live per template, so switching back keeps what was typed
const store = reactive<Record<string, Record<string, string>>>({})
function defaults(t: PromptTemplate) {
  return Object.fromEntries(names(t.body).map(n => [n, t.variables?.[n]?.default ?? '']))
}
watchEffect(() => {
  for (const t of props.templates) if (!store[t.id]) store[t.id] = defaults(t)
})
function valuesOf(t: PromptTemplate) {
  return store[t.id] ?? defaults(t)
}

const parts = computed(() => (template.value ? parse(template.value.body) : []))
const vars = computed(() => (template.value ? names(template.value.body) : []))
const values = computed(() => (template.value ? valuesOf(template.value) : {}))
const filled = computed(() => vars.value.filter(n => values.value[n]?.trim()).length)
const missing = computed(() => vars.value.length - filled.value)
const ready = computed(() => missing.value === 0)
const prompt = computed(() => parts.value.map(p => ('text' in p ? p.text : (values.value[p.name]?.trim() || `{${p.name}}`) + (p.glue ?? ''))).join(''))
const tokenCount = computed(() => tokens(prompt.value))

// The token estimate counts through the numbers in between
const shownTokens = ref(tokenCount.value)
let tokenFrame = 0
watch(tokenCount, (to) => {
  cancelAnimationFrame(tokenFrame)
  const from = shownTokens.value
  const start = performance.now()
  const step = (now: number) => {
    const k = Math.min(1, (now - start) / 200)
    shownTokens.value = Math.round(from + (to - from) * k)
    if (k < 1) tokenFrame = requestAnimationFrame(step)
  }
  tokenFrame = requestAnimationFrame(step)
})

const query = ref('')
const shown = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return props.templates
  return props.templates.filter(t => [t.title, t.category ?? '', t.body].some(s => s.toLowerCase().includes(q)))
})
const chosenIndex = computed(() => shown.value.findIndex(t => t.id === chosenId.value))

const announce = ref('')
const fieldEls = new Map<string, HTMLElement>()
const markEls = new Map<string, HTMLElement>()
const useEl = ref<HTMLButtonElement>()
const searchEl = ref<HTMLInputElement>()
const optionEls = ref<HTMLElement[]>([])

function setValue(name: string, v: string) {
  if (!template.value) return
  const wasReady = ready.value
  store[template.value.id] = { ...valuesOf(template.value), [name]: v }
  replay(fieldEls.get(name), 'data-flash')
  nextTick(() => replay(markEls.get(name), 'data-flash'))
  if (!wasReady && ready.value) {
    replay(useEl.value, 'data-pulse')
    announce.value = 'All variables filled'
  }
}

/** Fills a variable from outside, e.g. to play typing back in a demo */
function fill(name: string, v: string) {
  setValue(name, v)
}
function reset(tid = chosenId.value) {
  const t = props.templates.find(x => x.id === tid)
  if (t) store[t.id] = defaults(t)
}
defineExpose({ fill, reset })

function onFieldKey(e: KeyboardEvent, name: string) {
  if (e.key !== 'Enter') return
  e.preventDefault()
  const at = vars.value.indexOf(name)
  const order = [...vars.value.slice(at + 1), ...vars.value.slice(0, at)]
  const next = order.find(n => !values.value[n]?.trim())
  if (next) fieldEls.get(next)?.querySelector('input')?.focus()
  else if (ready.value) use()
}

const missingNote = ref(false)
let noteTimer: ReturnType<typeof setTimeout> | undefined
function use() {
  if (!template.value) return
  if (!ready.value) {
    missingNote.value = true
    clearTimeout(noteTimer)
    noteTimer = setTimeout(() => (missingNote.value = false), 2200)
    const first = vars.value.find(n => !values.value[n]?.trim())
    if (first) fieldEls.get(first)?.querySelector('input')?.focus()
    return
  }
  emit('use', prompt.value, template.value, { ...values.value })
  announce.value = 'Prompt used'
}

const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  try {
    await navigator.clipboard?.writeText(prompt.value)
  }
  catch {}
  copied.value = true
  announce.value = 'Prompt copied'
  emit('copy', prompt.value)
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => (copied.value = false), 1400)
}
onBeforeUnmount(() => {
  clearTimeout(copyTimer)
  clearTimeout(noteTimer)
  cancelAnimationFrame(tokenFrame)
})

watch(chosenId, () => {
  announce.value = ''
  missingNote.value = false
})

function focusOption(i: number) {
  const t = shown.value[i]
  if (!t) return
  select(t.id)
  nextTick(() => optionEls.value[i]?.focus())
}
function onSearchKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    focusOption(Math.max(0, chosenIndex.value))
  }
  else if (e.key === 'Escape' && query.value) {
    e.preventDefault()
    query.value = ''
  }
}
function onListKey(e: KeyboardEvent, i: number) {
  const n = shown.value.length
  const map: Record<string, number> = { ArrowDown: Math.min(n - 1, i + 1), ArrowUp: i - 1, Home: 0, End: n - 1 }
  if (!(e.key in map)) return
  e.preventDefault()
  if (map[e.key]! < 0) searchEl.value?.focus()
  else focusOption(map[e.key]!)
}

// The outgoing template fades out underneath, out of reach
function hideLeaving(el: Element) {
  el.setAttribute('inert', '')
  el.setAttribute('aria-hidden', 'true')
}

function fieldRef(name: string) {
  return (el: unknown) => {
    if (el) fieldEls.set(name, el as HTMLElement)
    else fieldEls.delete(name)
  }
}
function markRef(name: string) {
  return (el: unknown) => {
    if (el) markEls.set(name, el as HTMLElement)
    else markEls.delete(name)
  }
}
</script>

<template>
  <div class="plib @container w-full max-w-[640px] min-w-0" role="group" :aria-labelledby="`${id}-title`">
    <div class="plib-card">
      <div class="grid @min-[540px]:grid-cols-[220px_minmax(0,1fr)]">
        <!-- List -->
        <div class="plib-side px-2 pt-3 pb-2">
          <div class="flex h-5 items-center gap-1.5 px-2">
            <span :id="`${id}-title`" class="plib-strong truncate font-medium" :title="title">{{ title }}</span>
            <span class="plib-count text-xs tabular-nums">{{ templates.length }}</span>
          </div>
          <label class="plib-search mt-2.5 flex h-7 items-center gap-1.5 pr-2 pl-1.5">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" class="shrink-0" aria-hidden="true">
              <circle cx="7" cy="7" r="4.25" stroke="currentColor" stroke-width="1.1" />
              <path d="m10.5 10.5 3 3" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" />
            </svg>
            <input
              ref="searchEl"
              v-model="query"
              type="search"
              aria-label="Search templates"
              placeholder="Search templates"
              class="plib-search-input h-full min-w-0 flex-1 bg-transparent outline-none"
              @keydown="onSearchKey"
            >
          </label>
          <div role="listbox" aria-label="Templates" class="relative mt-2 grid gap-0.5">
            <span
              v-if="chosenIndex >= 0"
              class="plib-highlight pointer-events-none absolute inset-x-0 top-0"
              :style="{ '--i': chosenIndex }"
              aria-hidden="true"
            />
            <div
              v-for="(t, i) in shown"
              :key="t.id"
              ref="optionEls"
              role="option"
              class="plib-option relative flex items-center justify-between gap-2 pr-1.5 pl-2"
              :aria-selected="t.id === chosenId"
              :tabindex="t.id === chosenId || (chosenIndex < 0 && i === 0) ? 0 : -1"
              @click="select(t.id)"
              @keydown="onListKey($event, i)"
            >
              <span class="min-w-0 flex-1 truncate" :title="t.title">{{ t.title }}</span>
              <span v-if="t.category" class="plib-chip shrink-0" :data-tone="toneOf(t)" :title="t.category">{{ t.category }}</span>
            </div>
            <p v-if="!shown.length" class="plib-muted m-0 px-2 py-1.5">
              No templates match
            </p>
          </div>
        </div>

        <!-- Template -->
        <div class="plib-main relative min-w-0">
          <Transition name="plib-x" @before-leave="hideLeaving">
            <div v-if="template" :key="template.id" class="plib-pane pt-3 px-4 pb-4">
              <div class="flex h-5 items-center gap-2">
                <span class="plib-strong min-w-0 flex-1 truncate font-medium" :title="template.title">{{ template.title }}</span>
                <span v-if="template.category" class="plib-chip shrink-0" :data-tone="toneOf(template)" :title="template.category">{{ template.category }}</span>
                <span v-if="vars.length" class="plib-muted flex shrink-0 items-center gap-1.5 text-xs">
                  <span class="flex gap-0.5" aria-hidden="true">
                    <span v-for="n in vars" :key="n" class="plib-pip" :data-on="values[n]?.trim() ? '' : undefined" />
                  </span>
                  {{ filled }} of {{ vars.length }} filled
                </span>
              </div>

              <p class="plib-body m-0 mt-2.5">
                <template v-for="(p, i) in parts" :key="i">
                  <template v-if="'text' in p">{{ p.text }}</template>
                  <span v-else class="whitespace-nowrap"><span
                    :ref="fieldRef(p.name)"
                    class="plib-field"
                    :data-filled="values[p.name]?.trim() ? '' : undefined"
                  >
                    <span class="plib-size" aria-hidden="true">{{ values[p.name] || p.name }}</span>
                    <input
                      :value="values[p.name]"
                      :placeholder="p.name"
                      size="1"
                      :aria-label="template.variables?.[p.name]?.description ? `${p.name} – ${template.variables[p.name]!.description}` : p.name"
                      :title="template.variables?.[p.name]?.description"
                      autocomplete="off"
                      spellcheck="false"
                      class="plib-input"
                      @input="setValue(p.name, ($event.target as HTMLInputElement).value)"
                      @keydown="onFieldKey($event, p.name)"
                    >
                  </span>{{ p.glue }}</span>
                </template>
              </p>

              <div class="plib-label mt-3">
                Preview
              </div>
              <div role="region" aria-label="Finished prompt" class="plib-preview mt-1 px-3 py-2">
                <template v-for="(p, i) in parts" :key="i">
                  <template v-if="'text' in p">{{ p.text }}</template>
                  <span v-else><span v-if="values[p.name]?.trim()" :ref="markRef(p.name)" class="plib-val">{{ values[p.name]!.trim() }}</span><span v-else class="plib-ph" v-text="braced(p.name)" />{{ p.glue }}</span>
                </template>
              </div>
            </div>
          </Transition>
        </div>
      </div>

      <!-- Last row -->
      <div class="plib-foot flex h-11 items-center gap-2 pr-2 pl-4">
        <span class="plib-muted min-w-0 flex-1 truncate text-xs tabular-nums">
          <Transition name="plib-roll" mode="out-in">
            <span v-if="missingNote && missing" key="missing" class="inline-block">{{ missing }} {{ missing === 1 ? 'variable' : 'variables' }} missing</span>
            <span v-else key="tokens" class="plib-tokens inline-block">~{{ shownTokens }} tokens</span>
          </Transition>
        </span>
        <span class="sr-only" aria-live="polite">{{ announce }}</span>
        <button type="button" class="plib-copy" aria-label="Copy prompt" @click="copy">
          <Transition name="plib-roll" mode="out-in">
            <svg v-if="copied" key="ok" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"><path d="m3.5 8.5 3 3 6-6.5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <svg v-else key="copy" viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
              <rect x="5.5" y="5.5" width="8" height="8" rx="1.75" stroke="currentColor" stroke-width="1.1" />
              <path d="M10.5 5.5V4.25A1.75 1.75 0 0 0 8.75 2.5h-4.5A1.75 1.75 0 0 0 2.5 4.25v4.5c0 .97.78 1.75 1.75 1.75H5.5" stroke="currentColor" stroke-width="1.1" />
            </svg>
          </Transition>
          <span class="@max-[359px]:hidden">Copy</span>
        </button>
        <button
          ref="useEl"
          type="button"
          class="plib-use"
          :title="useLabel"
          :aria-disabled="!ready"
          :aria-describedby="!ready ? `${id}-missing` : undefined"
          @click="use"
        >
          <span>{{ useLabel }}</span>
          <svg viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true"><path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <span :id="`${id}-missing`" class="sr-only">{{ missing }} {{ missing === 1 ? 'variable' : 'variables' }} missing</span>
      </div>
    </div>
  </div>
</template>

<style>
.plib {
  --plib-bg: #fff;
  --plib-text: rgb(0 0 0 / 0.88);
  --plib-strong: #000;
  --plib-soft: rgb(0 0 0 / 0.61);
  --plib-muted: rgb(0 0 0 / 0.45);
  --plib-icon: rgb(0 0 0 / 0.447);
  --plib-faint: rgb(0 0 0 / 0.27);
  --plib-line: rgb(0 0 0 / 0.06);
  --plib-ring: rgb(0 0 0 / 0.1);
  --plib-select: rgb(0 0 0 / 0.06);
  --plib-hover: rgb(0 0 0 / 0.03);
  --plib-empty: rgb(0 0 0 / 0.03);
  --plib-filled: rgb(0 96 226 / 0.05);
  --plib-flash: rgb(0 96 226 / 0.153);
  --plib-pip: rgb(0 0 0 / 0.06);
  --plib-accent: rgb(0 96 226 / 0.765);
  --plib-preview: rgb(0 0 0 / 0.024);
  --plib-btn: rgb(0 0 0 / 0.88);
  --plib-btn-text: rgb(252 252 252);
  --plib-off: rgb(0 0 0 / 0.06);
  --plib-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.06), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.05);
  --plib-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --plib-row: 32px;
  font-size: 13px;
  line-height: 20px;
  color: var(--plib-text);
}
:is(.dark, [data-theme='dark']) .plib {
  --plib-bg: rgb(28 28 30);
  --plib-text: rgb(255 255 255 / 0.9);
  --plib-strong: #fff;
  --plib-soft: rgb(255 255 255 / 0.62);
  --plib-muted: rgb(255 255 255 / 0.46);
  --plib-icon: rgb(255 255 255 / 0.5);
  --plib-faint: rgb(255 255 255 / 0.3);
  --plib-line: rgb(255 255 255 / 0.08);
  --plib-ring: rgb(255 255 255 / 0.12);
  --plib-select: rgb(255 255 255 / 0.08);
  --plib-hover: rgb(255 255 255 / 0.04);
  --plib-empty: rgb(255 255 255 / 0.04);
  --plib-filled: rgb(77 141 255 / 0.14);
  --plib-flash: rgb(77 141 255 / 0.32);
  --plib-pip: rgb(255 255 255 / 0.08);
  --plib-accent: rgb(79 176 254);
  --plib-preview: rgb(255 255 255 / 0.03);
  --plib-btn: rgb(255 255 255 / 0.9);
  --plib-btn-text: rgb(28 28 30);
  --plib-off: rgb(255 255 255 / 0.08);
  --plib-shadow: 0 0 0 0.5px rgb(255 255 255 / 0.1), 0 1px 2px 0 rgb(0 0 0 / 0.4);
}

.plib-card { background: var(--plib-bg); border-radius: 10px; box-shadow: var(--plib-shadow); }
.plib-strong { color: var(--plib-strong); }
.plib-count { color: var(--plib-faint); }
.plib-muted { color: var(--plib-muted); }
.plib-main { border-top: 1px solid var(--plib-line); }
@container (min-width: 540px) {
  .plib-main { border-top: 0; }
  .plib-side { border-right: 1px solid var(--plib-line); }
}

.plib-search { border-radius: 6px; color: var(--plib-icon); box-shadow: inset 0 0 0 0.5px var(--plib-ring); transition: box-shadow 0.16s; }
.plib-search:focus-within { box-shadow: inset 0 0 0 1px var(--plib-accent); }
.plib-search-input { color: var(--plib-text); }
.plib-search-input::placeholder { color: var(--plib-icon); }
.plib-search-input::-webkit-search-cancel-button { display: none; }

.plib-highlight {
  height: var(--plib-row); border-radius: 6px; background: var(--plib-select);
  transform: translateY(calc(var(--i) * (var(--plib-row) + 2px)));
  transition: transform 0.16s var(--plib-ease), opacity 0.14s;
}
.plib-option { height: var(--plib-row); border-radius: 6px; color: var(--plib-soft); cursor: pointer; outline: none; transition: color 0.14s, background-color 0.14s; }
.plib-option:hover { color: var(--plib-text); background: var(--plib-hover); }
.plib-option[aria-selected='true'] { color: var(--plib-text); background: transparent; }
.plib-option:focus-visible { box-shadow: inset 0 0 0 1.5px var(--plib-accent); }

.plib-chip { font-size: 11px; line-height: 18px; font-weight: 500; padding: 0 6px; border-radius: 5px; color: var(--plib-tone); background: var(--plib-tone-bg); }
.plib [data-tone='blue'] { --plib-tone: rgb(0 112 214); --plib-tone-bg: rgb(0 96 226 / 0.07); }
.plib [data-tone='violet'] { --plib-tone: rgb(138 53 214); --plib-tone-bg: rgb(166 81 240 / 0.08); }
.plib [data-tone='amber'] { --plib-tone: rgb(143 108 0); --plib-tone-bg: rgb(232 176 0 / 0.1); }
.plib [data-tone='green'] { --plib-tone: rgb(30 138 79); --plib-tone-bg: rgb(95 200 138 / 0.08); }
.plib [data-tone='red'] { --plib-tone: rgb(204 40 40); --plib-tone-bg: rgb(230 60 60 / 0.08); }
.plib [data-tone='gray'] { --plib-tone: rgb(0 0 0 / 0.55); --plib-tone-bg: rgb(0 0 0 / 0.05); }
:is(.dark, [data-theme='dark']) .plib [data-tone='blue'] { --plib-tone: rgb(144 205 254); --plib-tone-bg: rgb(77 141 255 / 0.14); }
:is(.dark, [data-theme='dark']) .plib [data-tone='violet'] { --plib-tone: rgb(185 138 240); --plib-tone-bg: rgb(185 138 240 / 0.15); }
:is(.dark, [data-theme='dark']) .plib [data-tone='amber'] { --plib-tone: rgb(230 194 77); --plib-tone-bg: rgb(230 194 77 / 0.14); }
:is(.dark, [data-theme='dark']) .plib [data-tone='green'] { --plib-tone: rgb(125 207 159); --plib-tone-bg: rgb(125 207 159 / 0.16); }
:is(.dark, [data-theme='dark']) .plib [data-tone='red'] { --plib-tone: rgb(248 113 113); --plib-tone-bg: rgb(248 113 113 / 0.14); }
:is(.dark, [data-theme='dark']) .plib [data-tone='gray'] { --plib-tone: rgb(255 255 255 / 0.62); --plib-tone-bg: rgb(255 255 255 / 0.08); }

.plib-pip { width: 6px; height: 6px; border-radius: 1.5px; background: var(--plib-pip); transition: background-color 0.3s; }
.plib-pip[data-on] { background: var(--plib-accent); }

.plib-pane { animation: plib-in 0.36s var(--plib-ease) backwards; }
.plib-tokens { animation: plib-blur-in 0.32s ease-out backwards; }
.plib-x-leave-active { position: absolute; inset: 0 0 auto; transition: opacity 0.24s, filter 0.24s; pointer-events: none; }
.plib-x-leave-to { opacity: 0; filter: blur(2px); }
.plib-x-enter-active { animation: none; }

.plib-body { line-height: 28px; color: var(--plib-text); overflow-wrap: anywhere; }
.plib-field {
  display: inline-grid; vertical-align: baseline; height: 22px; max-width: 100%; grid-template-columns: minmax(0, auto); padding: 0 6px; line-height: 22px;
  border-radius: 5px; background: var(--plib-empty); box-shadow: inset 0 0 0 0.5px var(--plib-ring);
  transition: background-color 0.2s, box-shadow 0.2s, color 0.2s;
}
.plib-field[data-filled] { background: var(--plib-filled); box-shadow: inset 0 0 0 0.5px transparent; }
.plib-field:focus-within { box-shadow: inset 0 0 0 1px var(--plib-accent); }
.plib-field[data-flash] { animation: plib-flash 0.9s ease-out; }
.plib-size, .plib-input { grid-area: 1 / 1; font-weight: 500; line-height: 22px; padding-right: 1px; }
.plib-field:not([data-filled]) .plib-size { font-weight: 400; }
.plib-size { visibility: hidden; white-space: pre; overflow: hidden; }
.plib-input { width: 100%; min-width: 0; background: transparent; outline: none; color: var(--plib-text); font: inherit; font-weight: 500; }
.plib-input::placeholder { color: var(--plib-muted); font-weight: 400; }

.plib-label { font-size: 10px; line-height: 16px; font-weight: 500; letter-spacing: 0.05em; text-transform: uppercase; color: var(--plib-muted); }
.plib-preview { border-radius: 8px; color: var(--plib-soft); background: var(--plib-preview); box-shadow: inset 0 0 0 0.5px var(--plib-line); overflow-wrap: anywhere; }
.plib-val { font-weight: 500; color: var(--plib-text); border-radius: 4px; }
.plib-val[data-flash] { animation: plib-mark 1.1s ease-out; }
.plib-ph { color: var(--plib-faint); }

.plib-foot { border-top: 1px solid var(--plib-line); }
.plib-copy {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 10px 0 8px; border-radius: 6px; flex-shrink: 0;
  font-weight: 500; color: var(--plib-strong); background: var(--plib-bg); box-shadow: var(--plib-shadow);
  transition: background-color 0.16s; outline: none; cursor: pointer;
}
.plib-copy svg { color: var(--plib-icon); }
.plib-copy:hover { background: color-mix(in srgb, var(--plib-bg) 96%, var(--plib-strong)); }
.plib-use {
  display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px 0 10px; border-radius: 6px; flex-shrink: 0;
  font-weight: 500; color: var(--plib-btn-text); background: var(--plib-btn); outline: none; cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}
.plib-use svg { transition: transform 0.22s var(--plib-ease); }
.plib-use:not([aria-disabled='true']):hover svg { transform: translateX(2px); }
.plib-use[aria-disabled='true'] { color: var(--plib-muted); background: var(--plib-off); cursor: default; }
.plib-use[data-pulse] { animation: plib-pulse 1.4s ease-out; }
.plib-copy:focus-visible, .plib-use:focus-visible { box-shadow: 0 0 0 2px var(--plib-bg), 0 0 0 3.5px var(--plib-accent); }

.plib-roll-enter-active, .plib-roll-leave-active { transition: opacity 0.16s, transform 0.16s var(--plib-ease); }
.plib-roll-enter-from { opacity: 0; transform: translateY(5px); }
.plib-roll-leave-to { opacity: 0; transform: translateY(-5px); }

@media (hover: none) {
  .plib { --plib-row: 40px; }
  .plib-search, .plib-copy, .plib-use { height: 36px; }
  .plib-field { height: 26px; }
}

@keyframes plib-in { from { opacity: 0; filter: blur(2px); transform: translateY(3px); } }
@keyframes plib-blur-in { from { opacity: 0; filter: blur(2px); } }
@keyframes plib-flash { from { background-color: var(--plib-flash); } }
@keyframes plib-mark { from { background-color: var(--plib-flash); box-shadow: 0 0 0 2px var(--plib-flash); } to { box-shadow: 0 0 0 2px transparent; } }
@keyframes plib-pulse { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--plib-btn) 28%, transparent); } 100% { box-shadow: 0 0 0 8px transparent; } }

@media (prefers-reduced-motion: reduce) {
  .plib *, .plib-x-leave-active, .plib-roll-enter-active, .plib-roll-leave-active { transition: none !important; animation: none !important; }
}
</style>
