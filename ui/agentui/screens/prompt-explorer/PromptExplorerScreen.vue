<script lang="ts">
import type { PexKeyword, PexMode, PexResult } from './explorer'

export type { PexKeyword, PexMode, PexResult }

const NAV = [
  { label: 'Overview', icon: 'i-hugeicons-dashboard-square-01' },
  { label: 'Answer Engine Insights', icon: 'i-hugeicons-zap' },
  { label: 'My Website', icon: 'i-hugeicons-globe-02' },
  { label: 'Conversations', icon: 'i-hugeicons-bubble-chat' },
  { label: 'Actions', icon: 'i-hugeicons-target-02' },
]

/** ←/→/Home/End over a radio group: focus and pick the next button */
function rove(e: KeyboardEvent) {
  const list = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
  const i = list.indexOf(document.activeElement as HTMLButtonElement)
  const to = e.key === 'ArrowRight' ? (i + 1) % list.length : e.key === 'ArrowLeft' ? (i - 1 + list.length) % list.length : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1
  if (to < 0) return
  e.preventDefault()
  list[to]!.focus()
  list[to]!.click()
}
</script>

<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import AppShell from '../app-shell/AppShell.vue'
import EmptyState from '../../feedback/empty-state/EmptyState.vue'
import Skeleton from '../../feedback/skeleton/Skeleton.vue'
import { FALLING, POPULAR, PROMPTS, RISING, guess, guessForPage, short, sparkPath } from './explorer'

const props = withDefaults(defineProps<{
  /** The workspace in the sidebar, and the brand the analysis counts mentions of */
  workspace?: string
  user?: { name: string, avatar?: string, email?: string }
  /** The heading over the field */
  title?: string
  /** What the field completes from */
  prompts?: PexKeyword[]
  /** Popular keywords, on the left */
  popular?: PexKeyword[]
  /** Trending keywords, on the right; the switch picks the list */
  rising?: PexKeyword[]
  falling?: PexKeyword[]
  /** How Analyse answers. Left out, the screen makes up steady numbers */
  analyse?: (prompts: string[], mode: PexMode) => PexResult[] | Promise<PexResult[]>
  /** Gray rows in place of the keywords; the field still works */
  loading?: boolean
  /** No keyword data yet */
  empty?: boolean
}>(), {
  workspace: 'Acme',
  user: () => ({ name: 'Alex Morgan' }),
  title: undefined,
  prompts: () => PROMPTS,
  popular: () => POPULAR,
  rising: () => RISING,
  falling: () => FALLING,
  analyse: undefined,
})
const emit = defineEmits<{ navigate: [label: string] }>()

const id = useId()
const field = useTemplateRef<HTMLTextAreaElement>('field')
const text = ref('')
const mode = ref<PexMode>('keyword')
const bulk = ref(false)
watch(mode, (m) => {
  if (m === 'url') bulk.value = false
  field.value?.focus()
})
const lines = computed(() => text.value.split('\n').map(l => l.trim()).filter(Boolean))
const rows = computed(() => (bulk.value ? Math.min(8, Math.max(3, text.value.split('\n').length)) : 2))

// Relevant searches under the field
const focused = ref(false)
const dismissed = ref(false)
const active = ref(-1)
watch(text, () => {
  dismissed.value = false
  active.value = -1
})
const query = computed(() => text.value.trim().toLowerCase())
const matches = computed(() => {
  if (mode.value !== 'keyword' || bulk.value || !query.value) return []
  return props.prompts.filter(p => p.text.toLowerCase().includes(query.value)).sort((a, b) => b.volume - a.volume).slice(0, 6)
})
const listOpen = computed(() => focused.value && !dismissed.value && matches.value.length > 0)
function parts(t: string) {
  const at = t.toLowerCase().indexOf(query.value)
  return at < 0 ? [t, '', ''] : [t.slice(0, at), t.slice(at, at + query.value.length), t.slice(at + query.value.length)]
}

function onFieldKey(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!matches.value.length || bulk.value) return
    e.preventDefault()
    dismissed.value = false
    const n = matches.value.length
    active.value = e.key === 'ArrowDown' ? (active.value + 1) % n : (active.value - 1 + n) % n
  }
  else if (e.key === 'Escape' && listOpen.value) {
    e.preventDefault()
    dismissed.value = true
    active.value = -1
  }
  else if (e.key === 'Enter' && !e.shiftKey) {
    if (bulk.value && !(e.metaKey || e.ctrlKey)) return
    e.preventDefault()
    const pick = listOpen.value ? matches.value[active.value] : undefined
    if (pick) text.value = pick.text
    run()
  }
}

// Analysis
const results = ref<PexResult[] | null>(null)
const resultsTitle = ref('Analysis')
const busy = ref(false)
let ticket = 0
async function run(prompts = bulk.value ? lines.value : text.value.trim() ? [text.value.trim()] : []) {
  if (!prompts.length) {
    field.value?.focus()
    return
  }
  dismissed.value = true
  const m = mode.value
  const mine = ++ticket
  busy.value = true
  try {
    const out = props.analyse
      ? await props.analyse(prompts, m)
      : m === 'url' ? guessForPage(prompts[0]!, props.workspace) : prompts.map(p => guess(p, props.workspace))
    if (mine !== ticket) return
    results.value = out
    resultsTitle.value = m === 'url' ? 'Prompts this page answers' : prompts.length > 1 ? `${prompts.length} prompts` : 'Analysis'
  }
  finally {
    if (mine === ticket) busy.value = false
  }
}
function analyseKeyword(k: PexKeyword) {
  mode.value = 'keyword'
  bulk.value = false
  text.value = k.text
  nextTick(() => run([k.text]))
}
function closeResults() {
  results.value = null
  field.value?.focus()
}

// Trending
const trend = ref<'rising' | 'falling'>('rising')
const trending = computed(() => (trend.value === 'rising' ? props.rising : props.falling))
const kwLabel = (k: PexKeyword) => `${k.text}, ${short(k.volume)} prompts a month, ${k.change < 0 ? 'down' : 'up'} ${short(Math.abs(k.change))} – analyse`
</script>

<template>
  <AppShell active="Conversations" :workspace="workspace" :user="user" :nav="NAV" @navigate="emit('navigate', $event)">
    <div class="pex">
      <h1 class="sr-only">
        Prompt explorer
      </h1>
      <section class="pex-hero" :aria-labelledby="`${id}-title`">
        <span class="pex-hero__bg" aria-hidden="true"><i /></span>
        <h2 :id="`${id}-title`" class="pex-title">
          <template v-if="title">
            {{ title }}
          </template>
          <template v-else>
            Explore what people are <br class="pex-title__br">prompting ChatGPT
          </template>
        </h2>
        <div class="pex-box" :data-open="listOpen || undefined">
          <label :for="`${id}-field`" class="sr-only">{{ mode === 'url' ? 'A page\'s address' : 'A prompt or keyword' }}</label>
          <textarea
            :id="`${id}-field`"
            ref="field"
            v-model="text"
            class="pex-field"
            :rows="rows"
            :placeholder="mode === 'url' ? 'Paste a page – see which prompts it answers' : bulk ? 'One prompt per line…' : 'Type a prompt or keyword…'"
            role="combobox"
            :aria-expanded="listOpen"
            :aria-controls="`${id}-list`"
            aria-autocomplete="list"
            :aria-activedescendant="listOpen && active >= 0 ? `${id}-opt-${active}` : undefined"
            spellcheck="false"
            @focus="focused = true"
            @blur="focused = false"
            @keydown="onFieldKey"
          />
          <div class="pex-bar">
            <div class="pex-modes" role="radiogroup" aria-label="Analyse" @keydown="rove">
              <span class="pex-modes__fill" :style="{ transform: `translateX(${mode === 'url' ? 30 : 0}px)` }" aria-hidden="true" />
              <button
                type="button"
                role="radio"
                :aria-checked="mode === 'keyword'"
                :tabindex="mode === 'keyword' ? 0 : -1"
                aria-label="Prompts and keywords"
                data-tip="Prompts and keywords"
                @click="mode = 'keyword'"
              >
                <UIcon name="i-hugeicons-search-01" />
              </button>
              <button
                type="button"
                role="radio"
                :aria-checked="mode === 'url'"
                :tabindex="mode === 'url' ? 0 : -1"
                aria-label="A page's address"
                data-tip="A page's address"
                @click="mode = 'url'"
              >
                <UIcon name="i-hugeicons-link-01" />
              </button>
            </div>
            <span class="flex-1" />
            <span v-if="bulk && lines.length" class="text-xs text-(--as-muted) tabular-nums">{{ lines.length }} {{ lines.length === 1 ? 'prompt' : 'prompts' }}</span>
            <button type="button" role="switch" class="pex-switch" :aria-checked="bulk" :disabled="mode === 'url'" @click="bulk = !bulk; field?.focus()">
              <span class="pex-switch__track" aria-hidden="true"><i /></span>
              Bulk analysis
            </button>
            <button type="button" class="pex-go" :aria-busy="busy || undefined" @click="run()">
              Analyse
            </button>
          </div>
          <div v-show="listOpen" :id="`${id}-list`" class="pex-list" role="listbox" aria-label="Relevant searches">
            <p class="pex-list__head" aria-hidden="true">
              Relevant searches
            </p>
            <div
              v-for="(m, i) in matches"
              :id="`${id}-opt-${i}`"
              :key="m.id"
              role="option"
              class="pex-opt"
              :aria-selected="i === active"
              @pointerdown.prevent
              @pointermove="active = i"
              @click="text = m.text; run([m.text])"
            >
              <span class="truncate" :title="m.text"><span class="pex-rest">{{ parts(m.text)[0] }}</span><span class="pex-typed">{{ parts(m.text)[1] }}</span><span class="pex-rest">{{ parts(m.text)[2] }}</span></span>
              <span class="pex-opt__nums">{{ short(m.volume) }} <span class="pex-change" :data-dir="m.change < 0 ? 'down' : 'up'">{{ m.change < 0 ? '−' : '+' }}{{ short(Math.abs(m.change)) }}</span></span>
            </div>
          </div>
        </div>
      </section>

      <section v-if="results" class="pex-card pex-results" :aria-label="resultsTitle">
        <header class="pex-results__head">
          <h3>{{ resultsTitle }}</h3>
          <button type="button" class="as-icon-btn" aria-label="Close analysis" @click="closeResults">
            <UIcon name="i-hugeicons-cancel-01" class="size-[15px]" />
          </button>
        </header>
        <div class="pex-rows" role="table" :aria-label="resultsTitle">
          <div class="pex-res pex-res--head" role="row">
            <span role="columnheader">Prompt</span>
            <span role="columnheader" class="text-right">Prompts / mo</span>
            <span role="columnheader" class="text-right">Change</span>
            <span role="columnheader" class="pex-res__trend">12 months</span>
            <span role="columnheader">Mentions you</span>
          </div>
          <div v-for="r in results" :key="r.text" class="pex-res" role="row">
            <span role="cell" class="truncate" :title="r.text">{{ r.text }}</span>
            <span role="cell" class="pex-num text-right">{{ short(r.volume) }}</span>
            <span role="cell" class="pex-change justify-end" :data-dir="r.change < 0 ? 'down' : 'up'">
              <UIcon :name="r.change < 0 ? 'i-hugeicons-arrow-down-02' : 'i-hugeicons-arrow-up-02'" class="size-3.5" />{{ short(Math.abs(r.change)) }}
            </span>
            <span role="cell" class="pex-res__trend">
              <svg class="pex-spark" width="72" height="16" viewBox="0 0 48 16" preserveAspectRatio="none" aria-hidden="true"><path :d="sparkPath(r.trend)" vector-effect="non-scaling-stroke" /></svg>
            </span>
            <span role="cell" class="pex-share">
              <span class="pex-share__bar" aria-hidden="true"><i :style="{ width: `${Math.round(r.share * 100)}%` }" /></span>
              <span class="pex-num">{{ Math.round(r.share * 100) }}%</span>
            </span>
          </div>
        </div>
      </section>

      <section class="pex-card pex-split" aria-label="Keywords">
        <div class="pex-col">
          <header class="pex-col__head">
            <h3>Popular Keywords</h3>
          </header>
          <div v-if="empty && !loading" class="pex-empty">
            <EmptyState bare title="No keywords yet" text="Once your prompts are tracked for a few days, the keywords people ask most show up here." />
          </div>
          <ul v-else class="pex-kws" aria-label="Popular keywords" :aria-busy="loading || undefined">
            <template v-if="loading">
              <li v-for="i in 7" :key="i" class="pex-kw pex-kw--skel">
                <Skeleton :width="[180, 140, 200, 120, 160, 130, 190][i - 1]" :height="8" :radius="4" />
                <Skeleton :width="44" :height="8" :radius="4" class="ml-auto" />
                <Skeleton :width="36" :height="8" :radius="4" class="ml-auto" />
              </li>
            </template>
            <li v-for="k in loading ? [] : popular" :key="k.id">
              <button type="button" class="pex-kw" :aria-label="kwLabel(k)" @click="analyseKeyword(k)">
                <span class="truncate" :title="k.text">{{ k.text }}</span>
                <span class="pex-change justify-end" :data-dir="k.change < 0 ? 'down' : 'up'">
                  <UIcon :name="k.change < 0 ? 'i-hugeicons-arrow-down-02' : 'i-hugeicons-arrow-up-02'" class="size-3.5" />{{ short(Math.abs(k.change)) }}
                </span>
                <span class="pex-num text-right">{{ short(k.volume) }}</span>
              </button>
            </li>
          </ul>
        </div>
        <div class="pex-col">
          <header class="pex-col__head">
            <h3>Trending Keywords</h3>
            <div class="pex-modes pex-modes--trend" role="radiogroup" aria-label="Trend" @keydown="rove">
              <span class="pex-modes__fill" :style="{ transform: `translateX(${trend === 'falling' ? 34 : 0}px)` }" aria-hidden="true" />
              <button
                type="button"
                role="radio"
                data-dir="rising"
                :aria-checked="trend === 'rising'"
                :tabindex="trend === 'rising' ? 0 : -1"
                aria-label="Rising"
                data-tip="Rising"
                @click="trend = 'rising'"
              >
                <UIcon name="i-hugeicons-chart-increase" />
              </button>
              <button
                type="button"
                role="radio"
                data-dir="falling"
                :aria-checked="trend === 'falling'"
                :tabindex="trend === 'falling' ? 0 : -1"
                aria-label="Falling"
                data-tip="Falling"
                @click="trend = 'falling'"
              >
                <UIcon name="i-hugeicons-chart-decrease" />
              </button>
            </div>
          </header>
          <div v-if="empty && !loading" class="pex-empty">
            <EmptyState bare title="No keywords yet" text="Once your prompts are tracked for a few days, the keywords people ask most show up here." />
          </div>
          <ul v-else class="pex-kws" :aria-label="trend === 'rising' ? 'Rising keywords' : 'Falling keywords'" :aria-busy="loading || undefined">
            <template v-if="loading">
              <li v-for="i in 7" :key="i" class="pex-kw pex-kw--skel" data-spark>
                <Skeleton :width="[180, 140, 200, 120, 160, 130, 190][i - 1]" :height="8" :radius="4" />
                <Skeleton :width="48" :height="8" :radius="4" />
                <Skeleton :width="44" :height="8" :radius="4" class="ml-auto" />
                <Skeleton :width="36" :height="8" :radius="4" class="ml-auto" />
              </li>
            </template>
            <li v-for="k in loading ? [] : trending" :key="k.id">
              <button type="button" class="pex-kw" data-spark :aria-label="kwLabel(k)" @click="analyseKeyword(k)">
                <span class="truncate" :title="k.text">{{ k.text }}</span>
                <svg class="pex-spark" width="48" height="16" viewBox="0 0 48 16" aria-hidden="true"><path v-if="k.trend?.length" :d="sparkPath(k.trend)" /></svg>
                <span class="pex-change justify-end" :data-dir="k.change < 0 ? 'down' : 'up'">
                  <UIcon :name="k.change < 0 ? 'i-hugeicons-arrow-down-02' : 'i-hugeicons-arrow-up-02'" class="size-3.5" />{{ short(Math.abs(k.change)) }}
                </span>
                <span class="pex-num text-right">{{ short(k.volume) }}</span>
              </button>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </AppShell>
</template>

<style>
.pex {
  --pex-up: #12a150;
  --pex-down: #e5484d;
  --pex-box: #fff;
  --pex-title: rgba(0, 0, 0, 0.88);
  --pex-go: rgba(0, 0, 0, 0.88);
  --pex-go-text: #fff;
  --pex-box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 2px 4px -2px rgba(0, 0, 0, 0.06), 0 16px 40px -12px rgba(40, 60, 140, 0.18);
  --pex-box-ring: rgba(0, 0, 0, 0.12);
  --pex-list-shadow: 0 20px 40px -16px rgba(40, 60, 140, 0.2);
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 12px 12px 24px;
  container-type: inline-size;
}
:where(.dark, [data-theme="dark"]) .pex {
  --pex-up: #3dd68c;
  --pex-down: #ff6369;
  --pex-box: #1c1c1f;
  --pex-title: rgba(255, 255, 255, 0.94);
  --pex-go: rgba(255, 255, 255, 0.9);
  --pex-go-text: #1b1b1e;
  --pex-box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 16px 40px -12px rgba(0, 0, 0, 0.6);
  --pex-box-ring: rgba(255, 255, 255, 0.14);
  --pex-list-shadow: 0 20px 40px -16px rgba(20, 30, 80, 0.28);
}

/* Hero: three soft colour layers drift on their own loops and fade into the page */
.pex-hero {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 28px;
  padding: 72px 24px 88px;
}
.pex-hero__bg {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  border-radius: 12px 12px 0 0;
  background: #eef2ff;
  pointer-events: none;
  mask-image: linear-gradient(#000 0%, #000 50%, transparent 94%);
}
.pex-hero__bg::before,
.pex-hero__bg::after,
.pex-hero__bg > i {
  content: "";
  position: absolute;
  inset: -20%;
}
.pex-hero__bg::before {
  opacity: 0.7;
  background:
    radial-gradient(72% 90% at 12% 66%, rgba(92, 157, 238, 0.7), rgba(92, 157, 238, 0) 72%),
    radial-gradient(62% 78% at 86% 62%, rgba(106, 217, 232, 0.52), rgba(106, 217, 232, 0) 74%),
    linear-gradient(#fff 8%, #f8faf9 100%);
  animation: pex-drift-a 9s ease-in-out infinite alternate;
}
.pex-hero__bg > i {
  inset: -46% -12% 6%;
  opacity: 0.85;
  background:
    radial-gradient(34% 50% at 50% 62%, rgba(255, 255, 255, 0.8), rgba(255, 255, 255, 0) 70%),
    radial-gradient(30% 60% at 8% 70%, rgba(120, 170, 250, 0.5), rgba(120, 170, 250, 0) 70%);
  animation: pex-drift-b 11s ease-in-out infinite alternate;
}
.pex-hero__bg::after {
  background:
    radial-gradient(120% 120% at 85% 85%, rgba(221, 201, 255, 0.72), rgba(221, 201, 255, 0) 65%),
    radial-gradient(116% 116% at 12% 25%, rgba(210, 231, 255, 0.55), rgba(210, 231, 255, 0) 60%),
    linear-gradient(rgba(255, 255, 255, 0.3), rgba(238, 227, 255, 0.22));
  animation: pex-drift-c 13s ease-in-out infinite alternate;
}
:where(.dark, [data-theme="dark"]) .pex-hero__bg {
  background: #131527;
}
:where(.dark, [data-theme="dark"]) .pex-hero__bg::before {
  opacity: 0.8;
  background:
    radial-gradient(72% 90% at 12% 66%, rgba(70, 120, 230, 0.55), rgba(70, 120, 230, 0) 72%),
    radial-gradient(62% 78% at 86% 62%, rgba(60, 170, 200, 0.32), rgba(60, 170, 200, 0) 74%),
    linear-gradient(#14162a 8%, #181a2e 100%);
}
:where(.dark, [data-theme="dark"]) .pex-hero__bg > i {
  opacity: 0.5;
  background:
    radial-gradient(50% 60% at 55% 30%, rgba(90, 130, 255, 0.6), rgba(90, 130, 255, 0) 70%),
    linear-gradient(104deg, transparent 60%, rgba(160, 180, 255, 0.22) 64%, transparent 68%);
  mix-blend-mode: screen;
}
:where(.dark, [data-theme="dark"]) .pex-hero__bg::after {
  background:
    radial-gradient(120% 120% at 85% 85%, rgba(120, 90, 220, 0.4), rgba(120, 90, 220, 0) 65%),
    radial-gradient(116% 116% at 12% 25%, rgba(60, 90, 190, 0.3), rgba(60, 90, 190, 0) 60%),
    linear-gradient(rgba(12, 14, 34, 0.2), rgba(40, 30, 80, 0.25));
}
@keyframes pex-drift-a {
  0% { transform: translate(-12%, 4%) scale(1); }
  50% { transform: translate(6%, -6%) scale(1.1); }
  100% { transform: translate(12%, 5%) scale(0.96); }
}
@keyframes pex-drift-b {
  0% { transform: translate(9%, 3%) scale(1.04) rotate(0deg); }
  50% { transform: translate(-9%, -5%) scale(1.16) rotate(6deg); }
  100% { transform: translate(-3%, 7%) scale(1) rotate(-5deg); }
}
@keyframes pex-drift-c {
  0% { transform: translate(10%, -5%) scale(1.02); }
  50% { transform: translate(-10%, 6%) scale(1.12); }
  100% { transform: translate(5%, 3%) scale(0.98); }
}
.pex-title {
  color: var(--pex-title);
  font-size: 28px;
  font-weight: 500;
  line-height: 36px;
  letter-spacing: -0.01em;
  text-align: center;
  text-wrap: balance;
}

/* Field */
.pex-box {
  position: relative;
  z-index: 2;
  width: 600px;
  max-width: 100%;
  border-radius: 10px;
  background: var(--pex-box);
  box-shadow: var(--pex-box-shadow);
  transition: box-shadow 0.16s ease;
}
.pex-box:focus-within {
  box-shadow: 0 0 0 1px var(--pex-box-ring), var(--pex-box-shadow);
}
.pex-box[data-open] {
  border-radius: 10px 10px 0 0;
}
.pex-field {
  display: block;
  width: 100%;
  padding: 14px 16px 4px;
  background: none;
  color: var(--as-ink);
  font-size: 14px;
  line-height: 20px;
  resize: none;
  outline: none;
}
.pex-field::placeholder {
  color: var(--as-muted);
}
.pex-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 10px 10px 12px;
}
.pex-modes {
  position: relative;
  display: flex;
  gap: 2px;
}
/* The checked button's fill slides between the two */
.pex-modes__fill {
  position: absolute;
  top: 0;
  left: 0;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--as-chip);
  transition: transform 0.38s cubic-bezier(0.32, 0.72, 0, 1);
}
.pex-modes--trend .pex-modes__fill {
  width: 32px;
}
.pex-modes button:is(:hover, :focus-visible)::after {
  content: attr(data-tip);
  position: absolute;
  top: -28px;
  left: 50%;
  z-index: 3;
  height: 22px;
  padding: 3px 7px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.86);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  line-height: 16px;
  white-space: nowrap;
  translate: -50%;
  pointer-events: none;
}
.pex-modes button {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: var(--as-faint);
  outline: none;
  transition: color 0.2s;
}
.pex-modes button:hover,
.pex-modes button[aria-checked="true"] {
  color: var(--as-ink);
}
.pex-modes button .iconify {
  width: 15px;
  height: 15px;
}
.pex-modes--trend button {
  width: 32px;
}
.pex-modes--trend button .iconify {
  width: 16px;
  height: 16px;
}
.pex-modes--trend button[data-dir="rising"][aria-checked="true"] {
  color: var(--pex-up);
}
.pex-modes--trend button[data-dir="falling"][aria-checked="true"] {
  color: var(--pex-down);
}
.pex-switch {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 28px;
  padding: 0 4px;
  border-radius: 6px;
  color: var(--as-text);
  outline: none;
}
.pex-switch:disabled {
  opacity: 0.5;
}
.pex-switch__track {
  position: relative;
  width: 30px;
  height: 18px;
  border-radius: 9px;
  background: var(--as-line-strong);
  transition: background-color 0.16s ease;
}
.pex-switch__track i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 0.18s var(--as-ease);
}
.pex-switch[aria-checked="true"] .pex-switch__track {
  background: #0a84ff;
}
.pex-switch[aria-checked="true"] .pex-switch__track i {
  transform: translateX(12px);
}
.pex-go {
  height: 28px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--pex-go);
  color: var(--pex-go-text);
  font-weight: 500;
  outline: none;
}
.pex-go:hover {
  opacity: 0.9;
}
.pex-list {
  position: absolute;
  top: calc(100% + 1px);
  right: 0;
  left: 0;
  padding: 6px;
  border-radius: 0 0 10px 10px;
  background: var(--pex-box);
  box-shadow: 0 0 0 1px var(--pex-box-ring), var(--pex-list-shadow);
  transform-origin: top;
}
.pex-list__head {
  padding: 8px 10px 6px;
  color: var(--as-muted);
  font-size: 12px;
}
.pex-opt {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  height: 34px;
  padding: 0 10px;
  border-radius: 6px;
  cursor: pointer;
}
.pex-opt[aria-selected="true"] {
  background: var(--as-hover);
}
.pex-rest {
  color: var(--as-muted);
}
.pex-typed {
  color: var(--as-ink);
}
.pex-opt__nums {
  display: flex;
  flex: none;
  gap: 6px;
  color: var(--as-ink);
  font-variant-numeric: tabular-nums;
}

/* Cards */
.pex-card {
  border-radius: 10px;
  background: var(--as-card);
  box-shadow: var(--as-shadow-card);
}
.pex-num {
  font-variant-numeric: tabular-nums;
}
.pex-change {
  display: flex;
  align-items: center;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}
.pex-change[data-dir="up"] {
  color: var(--pex-up);
}
.pex-change[data-dir="down"] {
  color: var(--pex-down);
}
.pex-spark {
  justify-self: center;
  overflow: visible;
}
.pex-spark path {
  fill: none;
  stroke: var(--as-faint);
  stroke-width: 1.25;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.pex-results__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px 4px 20px;
}
.pex-results__head h3,
.pex-col__head h3 {
  color: var(--as-strong);
  font-size: 15px;
  font-weight: 500;
  line-height: 24px;
}
.pex-rows {
  padding: 0 12px 8px;
}
.pex-res {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 96px 80px 96px 150px;
  align-items: center;
  gap: 16px;
  height: 44px;
  padding: 0 8px;
  box-shadow: inset 0 0.5px 0 var(--as-line);
  color: var(--as-ink);
}
.pex-res--head {
  height: 28px;
  box-shadow: none;
  color: var(--as-muted);
  font-size: 10px;
  font-weight: 500;
  line-height: 16px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.pex-res__trend {
  display: flex;
  justify-content: center;
}
.pex-share {
  display: flex;
  align-items: center;
  gap: 10px;
}
.pex-share__bar {
  flex: 1;
  height: 6px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--as-chip);
}
.pex-share__bar i {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: #0190fe;
  transition: width 0.5s var(--as-ease);
}
.pex-share .pex-num {
  width: 30px;
  text-align: right;
}
.pex-results {
  animation: pex-rise 320ms var(--as-ease) both;
}
@keyframes pex-rise {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}
.pex-split {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.pex-col {
  min-width: 0;
  padding: 16px 20px 10px;
}
.pex-col + .pex-col {
  box-shadow: inset 0.5px 0 0 var(--as-line-strong);
}
.pex-col__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 28px;
  margin-bottom: 8px;
}
.pex-kws {
  display: grid;
  margin: 0 -8px;
}
.pex-kws > li + li {
  box-shadow: inset 0 0.5px 0 var(--as-line);
}
.pex-kw {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px 52px;
  align-items: center;
  gap: 16px;
  width: 100%;
  height: 44px;
  padding: 0 8px;
  border-radius: 6px;
  color: var(--as-ink);
  text-align: left;
  outline: none;
  transition: background-color 0.15s ease;
}
.pex-kw[data-spark] {
  grid-template-columns: minmax(0, 1fr) 56px 72px 52px;
}
button.pex-kw:hover {
  background: var(--as-hover);
}
.pex-empty {
  padding: 32px 8px;
}
@container (max-width: 760px) {
  .pex-split {
    grid-template-columns: minmax(0, 1fr);
  }
  .pex-col + .pex-col {
    box-shadow: inset 0 0.5px 0 var(--as-line-strong);
  }
  .pex-res {
    grid-template-columns: minmax(0, 1fr) 80px 72px;
  }
  .pex-res > :nth-child(n + 4) {
    display: none;
  }
}
.as-root[data-narrow] .pex {
  padding-top: 56px;
}
/* Phone widths: the .pex padding and gap shrink by 4px, set through its children */
@container (max-width: 522px) {
  .pex > * {
    margin-inline: -4px;
  }
  .pex > * + * {
    margin-top: -4px;
  }
  .pex > :last-child {
    margin-bottom: -8px;
  }
  .pex-hero {
    gap: 22px;
    padding: 40px 12px 16px;
  }
  .pex-title {
    font-size: 22px;
    line-height: 28px;
  }
  .pex-title__br {
    display: none;
  }
  .pex-field {
    font-size: 16px;
  }
  .pex-bar {
    gap: 8px;
  }
  .pex-kw[data-spark] {
    grid-template-columns: minmax(0, 1fr) 72px 52px;
  }
  .pex-spark {
    display: none;
  }
  .pex-col {
    padding: 14px 14px 8px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .pex-hero__bg::before,
  .pex-hero__bg::after,
  .pex-hero__bg > i {
    animation: none;
  }
  .pex-results {
    animation: none;
  }
  .pex-modes__fill {
    transition: none;
  }
}
</style>
