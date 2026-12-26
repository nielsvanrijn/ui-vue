<script lang="ts">
import type { DecisionLogo, DecisionTone } from './decision-table'

export type { DecisionCell, DecisionInput, DecisionLogo, DecisionOutput, DecisionRequest, DecisionRule, DecisionTone, DecisionValue, HitPolicy } from './decision-table'

type RuleState = 'idle' | 'failed' | 'matched'

const TONE: Record<DecisionTone, string> = {
  ok: 'dmn-tone-ok',
  warn: 'dmn-tone-warn',
  bad: 'dmn-tone-bad',
  info: 'dmn-tone-info',
}

const logoColor = (logo?: DecisionLogo) => (logo?.color ? { color: logo.color } : undefined)

// The agent's pixel mark at rest: an "I" of nine dots
const IDLE_DOTS = [1, 1, 1, 0, 1, 0, 1, 1, 1]
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useKeepInside } from '../_shared/keep-inside'
import { cellText, describe, evaluate, HIT_POLICY, type DecisionCell, type DecisionInput, type DecisionRule, type HitPolicy } from './decision-table'
import type { DecisionOutput, DecisionRequest } from './decision-table'

const props = withDefaults(defineProps<{
  /** The decision's name, in the head */
  name: string
  inputs: DecisionInput[]
  outputs: DecisionOutput[]
  rules: DecisionRule[]
  hitPolicy?: HitPolicy
  /** The request being decided – a new id starts the check */
  request?: DecisionRequest
  /** The agent that decides – its pixel mark twinkles while it checks */
  agent?: { id: string, name: string }
  /** A small tag beside the name, e.g. "v3" */
  version?: string
  /** Earlier requests as faces in the foot */
  history?: DecisionRequest[]
  /** Makes the faces in the foot clickable */
  onPick?: (requestId: string) => void
  /** Milliseconds per checked cell */
  pace?: number
}>(), { hitPolicy: 'F', pace: 74 })

const emit = defineEmits<{ decide: [ruleIds: string[]] }>()

const id = useId()
/** Per rule, per input: the result of each cell checked so far */
const results = ref<(boolean | null | undefined)[][]>([])
const states = ref<RuleState[]>([])
/** The cell being checked right now */
const active = ref<{ row: number, col: number } | null>(null)
const checkingRule = ref(-1)
const decided = ref(false)
const announce = ref('')
const reduced = ref(false)

const matched = computed(() => props.rules.filter((_, i) => states.value[i] === 'matched'))
const hasNotes = computed(() => props.rules.some(r => r.note))
const activeInput = computed(() => (active.value ? props.inputs[active.value.col]?.id : undefined))

const cols = computed(() => {
  const w = [...props.inputs, ...props.outputs].map(c => `minmax(0, ${c.width ?? 1}fr)`)
  return { '--dmn-cols': `34px ${w.join(' ')}`, '--dmn-cols-note': `34px ${w.join(' ')} minmax(0, 1.4fr)` }
})

function reset() {
  results.value = props.rules.map(() => props.inputs.map(() => undefined))
  states.value = props.rules.map(() => 'idle')
  active.value = null
  checkingRule.value = -1
  decided.value = false
}

let timer: ReturnType<typeof setTimeout> | undefined
const later = (ms: number, fn: () => void) => {
  timer = setTimeout(fn, ms)
}

function finish() {
  active.value = null
  checkingRule.value = -1
  decided.value = true
  const ids = matched.value.map(r => r.id)
  const first = matched.value[0]
  if (first) {
    const n = props.rules.indexOf(first) + 1
    const outs = props.outputs.map(o => cellText(first.then[o.id])).filter(Boolean).join(', ')
    announce.value = `${props.request?.name ?? 'Request'}: rule ${n} matched – ${outs}`
    activeRow.value = props.rules.indexOf(first)
  }
  else {
    announce.value = `${props.request?.name ?? 'Request'}: no rule matched`
  }
  emit('decide', ids)
}

function evalCell(ri: number, ci: number) {
  const input = props.inputs[ci]!
  return evaluate(props.rules[ri]!.when[input.id], props.request?.values[input.id])
}

function runAll() {
  let done = false
  props.rules.forEach((_, ri) => {
    if (done) return
    for (let ci = 0; ci < props.inputs.length; ci++) {
      const r = evalCell(ri, ci)
      results.value[ri]![ci] = r
      if (r !== true) {
        states.value[ri] = 'failed'
        return
      }
    }
    states.value[ri] = 'matched'
    if (props.hitPolicy === 'F') done = true
  })
  finish()
}

function start() {
  reset()
  if (!props.request || !props.rules.length) return
  if (reduced.value) return runAll()

  const cell = props.pace
  const stopAtFirst = props.hitPolicy === 'F'
  const row = (ri: number) => {
    if (ri >= props.rules.length) return later(cell, finish)
    checkingRule.value = ri
    active.value = { row: ri, col: 0 }
    announce.value = `Checking rule ${ri + 1} of ${props.rules.length}`
    later(cell, () => step(ri, 0))
  }
  const step = (ri: number, ci: number) => {
    const r = evalCell(ri, ci)
    results.value[ri]![ci] = r
    if (r !== true) {
      active.value = null
      states.value[ri] = 'failed'
      later(cell * 3.7, () => row(ri + 1))
    }
    else if (ci === props.inputs.length - 1) {
      active.value = null
      later(cell * 4.7, () => {
        states.value[ri] = 'matched'
        if (stopAtFirst) finish()
        else row(ri + 1)
      })
    }
    else {
      active.value = { row: ri, col: ci + 1 }
      later(cell, () => step(ri, ci + 1))
    }
  }
  row(0)
}

/** A new request: the cells checked so far flip to its values, then the check starts over */
const runKey = ref(0)
function check() {
  clearTimeout(timer)
  openRule.value = null
  const last = states.value.findIndex(s => s === 'matched')
  if (reduced.value || last < 0 || !props.request) return start()
  results.value = results.value.map((row, ri) => {
    let stop = ri > last
    return row.map((_, ci) => {
      if (stop) return undefined
      const r = evalCell(ri, ci)
      stop = r !== true
      return r
    })
  })
  states.value = states.value.map((_, ri) => (ri < last && results.value[ri]!.some(r => r !== true) ? 'failed' : 'idle'))
  runKey.value++
  decided.value = false
  checkingRule.value = last
  later(props.pace * 3.7, start)
}

watch(() => props.request?.id, () => check())
watch(() => [props.rules, props.inputs, props.hitPolicy], () => start())

let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduced.value = mq.matches
  mq.addEventListener('change', onMq)
  document.addEventListener('pointerdown', onOutside)
  start()
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  mq?.removeEventListener('change', onMq)
  document.removeEventListener('pointerdown', onOutside)
})

// Rows: one Tab stop, arrows move, Enter opens the rule's card
const activeRow = ref(0)
const openRule = ref<number | null>(null)
const rowEls = ref<HTMLElement[]>([])
const frame = ref<HTMLElement>()
const cardTop = ref(0)

function focusRow(i: number) {
  activeRow.value = Math.max(0, Math.min(props.rules.length - 1, i))
  rowEls.value[activeRow.value]?.focus()
}
function onRowKey(e: KeyboardEvent, i: number) {
  const map: Record<string, number> = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: props.rules.length - 1 }
  if (e.key in map) {
    e.preventDefault()
    if (openRule.value !== null) openRule.value = null
    focusRow(map[e.key]!)
  }
  else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    toggleRule(i)
  }
  else if (e.key === 'Escape' && openRule.value !== null) {
    e.preventDefault()
    openRule.value = null
  }
}
function toggleRule(i: number) {
  activeRow.value = i
  if (openRule.value === i) {
    openRule.value = null
    return
  }
  const row = rowEls.value[i]
  const f = frame.value
  if (row && f) cardTop.value = row.getBoundingClientRect().bottom - f.getBoundingClientRect().top + 6
  openRule.value = i
}
function onOutside(e: PointerEvent) {
  if (openRule.value === null) return
  const t = e.target as Node
  if (cardEl.value?.contains(t) || rowEls.value.some(r => r.contains(t))) return
  openRule.value = null
}
const cardEl = ref<HTMLElement>()
useKeepInside(cardEl, [openRule, cardTop], { anchor: () => (openRule.value !== null ? rowEls.value[openRule.value] : null) })
watch(openRule, v => v !== null && nextTick(() => cardEl.value?.scrollIntoView?.({ block: 'nearest' })))

function rowLabel(i: number) {
  const s = states.value[i]
  const state = s === 'matched' ? 'matched' : s === 'failed' ? 'did not match' : checkingRule.value === i ? 'being checked' : decided.value ? 'not checked' : 'waiting'
  return `Rule ${i + 1}, ${state}`
}
const cellRead = (r: boolean | null | undefined) => (r === undefined ? '' : r === null ? 'unknown' : r ? 'true' : 'false')

function chipText(input: DecisionInput) {
  const v = props.request?.values[input.id]
  if (v === undefined || v === null || v === '') return '—'
  return input.format ? input.format(v) : String(v)
}

const asCell = (c: DecisionCell | undefined) => (c == null ? undefined : typeof c === 'string' ? { text: c } : c)
const outcome = computed(() => matched.value[0])
</script>

<template>
  <div class="dmn @container w-full min-w-0" role="group" :aria-labelledby="`${id}-name`">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <section class="dmn-card">
      <!-- Head -->
      <header class="dmn-head">
        <span
          class="dmn-mark"
          :data-busy="checkingRule >= 0 || undefined"
          :role="agent ? 'img' : undefined"
          :aria-label="agent ? `${agent.name}${checkingRule >= 0 ? ' is checking' : ''}` : undefined"
          :aria-hidden="agent ? undefined : 'true'"
        >
          <i v-for="(on, n) in IDLE_DOTS" :key="n" :data-off="!on || undefined" :style="{ animationDelay: `${(Math.floor(n / 3) + (n % 3)) * 120}ms` }" />
        </span>
        <h3 :id="`${id}-name`" class="dmn-title">
          {{ name }}
        </h3>
        <span v-if="version" class="dmn-tag">{{ version }}</span>
        <span class="dmn-count">{{ rules.length }} rule{{ rules.length === 1 ? '' : 's' }}</span>
        <span class="dmn-policy" :title="`Hit policy: ${HIT_POLICY[hitPolicy]}`">
          <b>{{ hitPolicy }}</b>{{ HIT_POLICY[hitPolicy] }}
        </span>
      </header>

      <div ref="frame" class="relative">
        <!-- Request -->
        <div class="dmn-req">
          <template v-if="request">
            <div :key="`who-${request.id}`" class="dmn-who dmn-in">
              <span class="dmn-avatar">
                <img v-if="request.photo" :src="request.photo" alt="">
                <span v-else :style="{ background: request.color ?? '#737373' }" aria-hidden="true">{{ request.initials ?? request.name.slice(0, 1) }}</span>
              </span>
              <span class="dmn-who-text">
                <b>{{ request.name }}</b>
                <span class="dmn-sub">
                  <span v-if="request.source" class="dmn-source">
                    <UIcon v-if="request.source.logo" :name="request.source.logo.icon" class="size-[13px] shrink-0" :style="logoColor(request.source.logo)" />
                    <span class="truncate">{{ request.source.name }}</span>
                  </span>
                  <span v-if="request.detail" class="truncate">{{ request.detail }}</span>
                </span>
              </span>
            </div>
            <ul :key="`chips-${request.id}`" class="dmn-chips dmn-in" aria-label="Request values">
              <li v-for="input in inputs" :key="input.id" class="dmn-chip" :data-on="activeInput === input.id || undefined">
                <span>{{ input.label }}</span>
                <b>{{ chipText(input) }}</b>
              </li>
            </ul>
          </template>
          <div v-else class="dmn-empty">
            No request yet
          </div>
        </div>

        <!-- Rules -->
        <div class="dmn-scroll">
          <div class="dmn-grid" role="table" :aria-label="name" :style="cols">
            <div class="dmn-tr dmn-th" role="row">
              <span role="columnheader" class="dmn-num"><abbr :title="HIT_POLICY[hitPolicy]">{{ hitPolicy }}</abbr></span>
              <span v-for="input in inputs" :key="input.id" role="columnheader" class="dmn-hc" :data-on="activeInput === input.id || undefined">
                <b>{{ input.label }}</b>
                <span v-if="input.type">{{ input.type }}</span>
              </span>
              <span v-for="(output, oi) in outputs" :key="output.id" role="columnheader" class="dmn-hc" :class="oi === 0 && 'dmn-split'">
                <b>{{ output.label }}</b>
              </span>
              <span v-if="hasNotes" role="columnheader" class="dmn-hc dmn-note">Note</span>
            </div>
            <div
              v-for="(rule, ri) in rules"
              :key="rule.id"
              :ref="el => el && (rowEls[ri] = el as HTMLElement)"
              class="dmn-tr dmn-row"
              role="row"
              :data-state="states[ri]"
              :data-current="checkingRule === ri || undefined"
              :data-faded="decided && states[ri] === 'idle' ? '' : undefined"
              :tabindex="ri === activeRow ? 0 : -1"
              :aria-label="rowLabel(ri)"
              :aria-expanded="openRule === ri"
              :aria-controls="openRule === ri ? `${id}-card` : undefined"
              @keydown="onRowKey($event, ri)"
              @click="toggleRule(ri)"
              @focus="activeRow = ri"
            >
              <span role="rowheader" class="dmn-num">{{ ri + 1 }}</span>
              <span v-for="(input, ci) in inputs" :key="input.id" role="cell" class="dmn-td" :data-on="active?.row === ri && active.col === ci || undefined">
                <span class="dmn-cond" :data-fail="results[ri]?.[ci] === false || results[ri]?.[ci] === null ? '' : undefined">
                  <template v-if="describe(rule.when[input.id]).chips">
                    <span v-if="describe(rule.when[input.id]).not" class="dmn-faint">not</span>
                    <span v-for="c in describe(rule.when[input.id]).chips" :key="c" class="dmn-pill">{{ c }}</span>
                  </template>
                  <span v-else class="truncate" :class="describe(rule.when[input.id]).text === '–' ? 'dmn-faint' : 'dmn-strong'">{{ describe(rule.when[input.id]).text }}</span>
                </span>
                <span v-if="results[ri]?.[ci] !== undefined" :key="`${runKey}-${request?.id}`" class="dmn-res" :data-r="cellRead(results[ri]?.[ci])" aria-hidden="true">
                  <UIcon :name="results[ri]?.[ci] ? 'i-lucide-check' : results[ri]?.[ci] === null ? 'i-lucide-minus' : 'i-lucide-x'" />
                </span>
                <span class="sr-only">{{ cellRead(results[ri]?.[ci]) }}</span>
              </span>
              <span v-for="(output, oi) in outputs" :key="output.id" role="cell" class="dmn-td" :class="oi === 0 && 'dmn-split'">
                <template v-if="asCell(rule.then[output.id])">
                  <span v-if="asCell(rule.then[output.id])!.tone" class="dmn-badge dmn-out" :class="TONE[asCell(rule.then[output.id])!.tone!]">{{ asCell(rule.then[output.id])!.text }}</span>
                  <span v-else class="dmn-step dmn-out">
                    <span v-if="asCell(rule.then[output.id])!.logo" class="dmn-logo" aria-hidden="true">
                      <UIcon :name="asCell(rule.then[output.id])!.logo!.icon" class="size-3" :style="logoColor(asCell(rule.then[output.id])!.logo)" />
                    </span>
                    <span class="truncate">{{ asCell(rule.then[output.id])!.text }}</span>
                  </span>
                </template>
                <span v-else class="dmn-faint">–</span>
              </span>
              <span v-if="hasNotes" role="cell" class="dmn-td dmn-note truncate">{{ rule.note }}</span>
            </div>
          </div>
        </div>

        <!-- The rule's card -->
        <Transition name="dmn-card">
          <div
            v-if="openRule !== null && rules[openRule]"
            :id="`${id}-card`"
            ref="cardEl"
            class="dmn-pop absolute right-6 left-14 z-10 p-3"
            :style="{ top: `${cardTop}px` }"
            role="dialog"
            :aria-label="`Rule ${openRule + 1}`"
            @keydown.esc.stop="openRule = null; focusRow(activeRow)"
          >
            <div class="mb-2 flex items-center gap-2 text-[12px]">
              <span class="dmn-hi font-medium">Rule {{ openRule + 1 }}</span>
              <span class="dmn-muted">{{ states[openRule] === 'matched' ? 'matched' : states[openRule] === 'failed' ? 'did not match' : 'not checked' }}</span>
            </div>
            <ul class="m-0 grid list-none gap-1 p-0 text-[12px]">
              <li v-for="input in inputs" :key="input.id" class="grid grid-cols-[6rem_minmax(0,1fr)_auto_1rem] items-center gap-3">
                <span class="dmn-muted truncate">{{ input.label }}</span>
                <span class="dmn-strong truncate">{{ describe(rules[openRule]!.when[input.id]).text === '–' ? 'anything' : describe(rules[openRule]!.when[input.id]).text }}</span>
                <span class="dmn-muted truncate tabular-nums">{{ chipText(input) }}</span>
                <UIcon
                  :name="evaluate(rules[openRule]!.when[input.id], request?.values[input.id]) ? 'i-lucide-check' : evaluate(rules[openRule]!.when[input.id], request?.values[input.id]) === null ? 'i-lucide-minus' : 'i-lucide-x'"
                  class="size-3.5"
                  :class="evaluate(rules[openRule]!.when[input.id], request?.values[input.id]) ? 'dmn-ok' : 'dmn-bad'"
                  :aria-label="cellRead(evaluate(rules[openRule]!.when[input.id], request?.values[input.id]))"
                />
              </li>
            </ul>
            <p v-if="rules[openRule]!.note" class="dmn-muted m-0 mt-2 border-t border-(--dmn-line) pt-2 text-[12px]">
              {{ rules[openRule]!.note }}
            </p>
          </div>
        </Transition>
      </div>

      <!-- Foot -->
      <footer class="dmn-foot">
        <div class="dmn-status">
          <span v-if="checkingRule >= 0" class="dmn-muted">Checking rule {{ checkingRule + 1 }} of {{ rules.length }}…</span>
          <span v-else-if="decided && outcome" :key="`out-${request?.id}`" class="dmn-outcome dmn-in">
            <span class="dmn-muted">{{ matched.length > 1 ? `Rules ${matched.map(r => rules.indexOf(r) + 1).join(', ')}` : `Rule ${rules.indexOf(outcome) + 1}` }}</span>
            <span class="dmn-arrow" aria-hidden="true">→</span>
            <template v-for="output in outputs" :key="output.id">
              <template v-if="asCell(outcome.then[output.id])">
                <span v-if="asCell(outcome.then[output.id])!.tone" class="dmn-badge" :class="TONE[asCell(outcome.then[output.id])!.tone!]">{{ asCell(outcome.then[output.id])!.text }}</span>
                <span v-else class="dmn-step">
                  <span v-if="asCell(outcome.then[output.id])!.logo" class="dmn-logo" aria-hidden="true">
                    <UIcon :name="asCell(outcome.then[output.id])!.logo!.icon" class="size-3" :style="logoColor(asCell(outcome.then[output.id])!.logo)" />
                  </span>
                  <span class="truncate">{{ asCell(outcome.then[output.id])!.text }}</span>
                </span>
              </template>
            </template>
          </span>
          <span v-else-if="decided" class="dmn-muted">No rule matched</span>
        </div>
        <div v-if="history?.length" class="dmn-recent">
          <span class="dmn-muted">Recent</span>
          <component
            :is="onPick ? 'button' : 'span'"
            v-for="h in history"
            :key="h.id"
            :type="onPick ? 'button' : undefined"
            class="dmn-face"
            :data-current="h.id === request?.id || undefined"
            :aria-label="onPick ? `Check ${h.name} again` : h.name"
            :aria-current="h.id === request?.id || undefined"
            :title="h.name"
            @click="onPick?.(h.id)"
          >
            <span>
              <img v-if="h.photo" :src="h.photo" alt="">
              <span v-else :style="{ background: h.color ?? '#737373' }">{{ h.initials ?? h.name.slice(0, 1) }}</span>
            </span>
          </component>
        </div>
      </footer>
    </section>
  </div>
</template>

<style>
.dmn {
  --dmn-bg: var(--ui-bg);
  --dmn-fg: rgb(0 0 0 / 0.61);
  --dmn-muted: rgb(0 0 0 / 0.45);
  --dmn-faint: rgb(0 0 0 / 0.28);
  --dmn-strong: rgb(0 0 0 / 0.88);
  --dmn-hi: #000;
  --dmn-line: rgb(0 0 0 / 0.07);
  --dmn-split: rgb(0 0 0 / 0.16);
  --dmn-soft: rgb(0 0 0 / 0.05);
  --dmn-panel: rgb(0 0 0 / 0.024);
  --dmn-ring: 0 0 0 0.5px rgb(0 0 0 / 0.06);
  --dmn-raise: var(--dmn-ring), 0 1px 1px -1px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.05);
  --dmn-shadow: var(--dmn-ring), 0 1px 2px -1px rgb(0 0 0 / 0.06), 0 6px 20px -6px rgb(0 0 0 / 0.08);
  --dmn-blue: rgb(0 96 226 / 0.78);
  --dmn-blue-rgb: 0 96 226;
  --dmn-check: rgb(0 96 226 / 0.08);
  --dmn-ok: rgb(55 116 80);
  --dmn-ok-bg: rgb(95 200 138 / 0.16);
  --dmn-warn: rgb(144 109 0);
  --dmn-warn-bg: rgb(232 176 0 / 0.16);
  --dmn-bad: rgb(188 59 63);
  --dmn-bad-bg: rgb(229 72 77 / 0.11);
  --dmn-info: rgb(0 96 226);
  --dmn-info-bg: rgb(0 96 226 / 0.1);
  font-size: 13px;
  line-height: 20px;
  color: var(--dmn-fg);
}
.dark .dmn {
  --dmn-bg: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  --dmn-fg: rgb(255 255 255 / 0.62);
  --dmn-muted: rgb(255 255 255 / 0.46);
  --dmn-faint: rgb(255 255 255 / 0.3);
  --dmn-strong: rgb(255 255 255 / 0.9);
  --dmn-hi: #fff;
  --dmn-line: rgb(255 255 255 / 0.08);
  --dmn-split: rgb(255 255 255 / 0.18);
  --dmn-soft: rgb(255 255 255 / 0.07);
  --dmn-panel: rgb(255 255 255 / 0.035);
  --dmn-ring: 0 0 0 0.5px rgb(255 255 255 / 0.08);
  --dmn-raise: var(--dmn-ring), 0 1px 2px rgb(0 0 0 / 0.4);
  --dmn-shadow: var(--dmn-ring), 0 8px 24px -8px rgb(0 0 0 / 0.6);
  --dmn-blue: rgb(77 141 255 / 0.85);
  --dmn-blue-rgb: 77 141 255;
  --dmn-check: rgb(77 141 255 / 0.12);
  --dmn-ok: rgb(114 207 152);
  --dmn-ok-bg: rgb(95 200 138 / 0.18);
  --dmn-warn: rgb(235 185 31);
  --dmn-warn-bg: rgb(232 176 0 / 0.18);
  --dmn-bad: rgb(234 108 113);
  --dmn-bad-bg: rgb(229 72 77 / 0.18);
  --dmn-info: rgb(110 165 255);
  --dmn-info-bg: rgb(77 141 255 / 0.18);
}
.dmn-muted { color: var(--dmn-muted); }
.dmn-faint { color: var(--dmn-faint); }
.dmn-strong { color: var(--dmn-strong); }
.dmn-hi { color: var(--dmn-hi); }
.dmn-ok { color: var(--dmn-ok); }
.dmn-bad { color: var(--dmn-bad); }
.dmn b { font-weight: 500; }

.dmn-card { position: relative; border-radius: 16px; font-variant-numeric: tabular-nums; background: var(--dmn-bg); box-shadow: var(--dmn-shadow); }
.dmn-pop { border-radius: 12px; background: var(--dmn-bg); box-shadow: var(--dmn-shadow); }

/* Head */
.dmn-head { display: flex; align-items: center; gap: 8px; padding: 14px 16px 0 18px; }
.dmn-mark { display: grid; grid-template-columns: repeat(3, 3px); gap: 1.5px; place-content: center; width: 16px; height: 16px; flex-shrink: 0; }
.dmn-mark i { width: 3px; height: 3px; border-radius: 0.75px; background: var(--dmn-blue); }
.dmn-mark i[data-off] { opacity: 0; }
.dmn-mark[data-busy] i { opacity: 1; animation: dmn-pixel 1.2s ease-in-out infinite; }
.dmn-title { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 500; line-height: 20px; color: var(--dmn-hi); }
.dmn-tag { flex-shrink: 0; padding: 0 6px; border-radius: 5px; background: var(--dmn-soft); font-size: 11.5px; line-height: 20px; }
.dmn-count { margin-left: auto; flex-shrink: 0; font-size: 12px; color: var(--dmn-muted); }
.dmn-policy { display: inline-flex; flex-shrink: 0; align-items: center; gap: 6px; height: 24px; padding: 0 8px 0 3px; border-radius: 7px; box-shadow: var(--dmn-raise); font-size: 12px; }
.dmn-policy b { display: grid; place-items: center; width: 18px; height: 18px; border-radius: 5px; background: var(--dmn-hi); color: var(--dmn-bg); font-size: 11px; font-weight: 600; }

/* Request */
.dmn-req { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 16px; min-height: 64px; margin: 12px 14px 0; padding: 10px 12px; border-radius: 12px; background: var(--dmn-panel); box-shadow: inset 0 0 0 0.5px var(--dmn-line); }
.dmn-who { display: flex; min-width: 0; align-items: center; gap: 10px; }
.dmn-avatar { display: block; width: 32px; height: 32px; flex-shrink: 0; overflow: hidden; border-radius: 50%; background: var(--dmn-soft); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08); }
.dmn-avatar > *, .dmn-face > span > * { display: grid; width: 100%; height: 100%; place-items: center; object-fit: cover; color: #fff; font-size: 12px; font-weight: 500; }
.dmn-who-text { display: flex; min-width: 0; flex-direction: column; line-height: 16px; }
.dmn-who-text b { color: var(--dmn-hi); font-size: 13px; }
.dmn-sub { display: flex; min-width: 0; align-items: center; gap: 8px; color: var(--dmn-muted); font-size: 12px; white-space: nowrap; }
.dmn-source { display: inline-flex; min-width: 0; align-items: center; gap: 5px; }
.dmn-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 0; padding: 0; list-style: none; animation-delay: 80ms; }
.dmn-chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 9px; border-radius: 7px; background: var(--dmn-bg); box-shadow: var(--dmn-raise); font-size: 12px; line-height: 26px; white-space: nowrap; transition: background-color 0.2s, box-shadow 0.2s; }
.dmn-chip > span { color: var(--dmn-muted); }
.dmn-chip > b { color: var(--dmn-hi); }
.dmn-chip[data-on] { background: rgb(var(--dmn-blue-rgb) / 0.13); box-shadow: 0 0 0 1px rgb(var(--dmn-blue-rgb) / 0.38); }
.dmn-empty { padding: 6px 0; color: var(--dmn-muted); }

/* Table */
.dmn-scroll { margin: 12px 14px 0; overflow-x: auto; border-radius: 12px; background: var(--dmn-bg); box-shadow: var(--dmn-raise); }
.dmn-grid { min-width: 640px; }
.dmn-tr { display: grid; grid-template-columns: var(--dmn-cols); }
@container (min-width: 800px) { .dmn-tr { grid-template-columns: var(--dmn-cols-note); } }
.dmn-note { display: none !important; }
@container (min-width: 800px) { .dmn-note { display: flex !important; } }
.dmn-th { height: 48px; border-bottom: 1px solid var(--dmn-line); }
.dmn-num { display: flex; align-items: center; justify-content: center; color: var(--dmn-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.dmn-th > .dmn-num { font-size: 11.5px; font-weight: 500; }
.dmn-num abbr { text-decoration: none; }
.dmn-hc { position: relative; display: flex; min-width: 0; flex-direction: column; justify-content: center; padding: 6px 10px; line-height: 16px; }
.dmn-hc > b { overflow: hidden; color: var(--dmn-hi); font-size: 12.5px; text-overflow: ellipsis; white-space: nowrap; transition: color 0.2s; }
.dmn-hc > span { overflow: hidden; color: var(--dmn-muted); font-size: 11px; text-overflow: ellipsis; white-space: nowrap; }
.dmn-hc::after { content: ''; position: absolute; right: 10px; bottom: -0.5px; left: 10px; height: 2px; border-radius: 2px; background: var(--dmn-blue); opacity: 0; transform: scaleX(0.4); transition: opacity 0.2s, transform 0.26s cubic-bezier(0.32, 0.72, 0.24, 1); }
.dmn-hc[data-on] > b { color: color-mix(in srgb, rgb(var(--dmn-blue-rgb)) 60%, var(--dmn-hi)); }
.dmn-hc[data-on]::after { opacity: 1; transform: none; }
.dmn-split { border-left: 1px solid var(--dmn-split); }
.dmn-row { position: relative; height: 44px; cursor: pointer; outline: none; transition: opacity 0.32s, background-color 0.24s; }
.dmn-row + .dmn-row { border-top: 1px solid var(--dmn-line); }
.dmn-row::before { content: ''; position: absolute; top: 6px; bottom: 6px; left: 0; width: 2px; border-radius: 2px; background: transparent; }
.dmn-row:hover { background: var(--dmn-panel); }
.dmn-row:focus-visible { box-shadow: inset 0 0 0 2px var(--dmn-blue); }
.dmn-row[data-current] { background: var(--dmn-check); }
.dmn-row[data-current]::before { background: var(--dmn-blue); }
.dmn-row[data-state='matched'] { background: var(--dmn-ok-bg); }
.dmn-row[data-state='matched']::before { background: var(--dmn-ok); }
.dmn-row[data-state='matched'] > .dmn-num { color: var(--dmn-ok); font-weight: 600; }
.dmn-row[data-state='matched']::after { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, transparent 30%, rgb(95 200 138 / 0.3) 50%, transparent 70%) no-repeat; background-size: 200% 100%; background-position: -100% 0; animation: dmn-sweep 0.9s cubic-bezier(0.22, 1, 0.36, 1); }
.dmn-row[data-state='matched'] .dmn-out { animation: dmn-pop-late 0.42s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.dmn-row[data-state='failed'] > .dmn-td { opacity: 0.55; }
.dmn-row[data-faded] { opacity: 0.4; }
.dmn-td { position: relative; display: flex; min-width: 0; align-items: center; gap: 8px; padding: 6px 10px; }
.dmn-td::after { content: ''; position: absolute; inset: 4px 3px; border-radius: 7px; box-shadow: 0 0 0 1px rgb(var(--dmn-blue-rgb) / 0.47); opacity: 0; pointer-events: none; }
.dmn-td[data-on]::after { opacity: 1; animation: dmn-in 0.16s ease-out; }
.dmn-cond { display: flex; min-width: 0; align-items: center; gap: 3px; overflow: hidden; }
.dmn-cond[data-fail] { opacity: 0.5; }
.dmn-pill { flex-shrink: 0; padding: 0 5px; border-radius: 5px; background: var(--dmn-soft); color: var(--dmn-strong); font-size: 11.5px; line-height: 20px; }
.dmn-res { display: grid; width: 16px; height: 16px; flex-shrink: 0; place-items: center; border-radius: 50%; font-size: 10px; animation: dmn-pop 0.26s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.dmn-res > * { width: 10px; height: 10px; }
.dmn-res[data-r='true'] { background: var(--dmn-ok-bg); color: var(--dmn-ok); }
.dmn-res[data-r='false'] { background: var(--dmn-bad-bg); color: var(--dmn-bad); }
.dmn-res[data-r='false'] > * { width: 9px; height: 9px; }
.dmn-res[data-r='unknown'] { background: var(--dmn-soft); color: var(--dmn-muted); }
.dmn-td.dmn-note { color: var(--dmn-muted); font-size: 12px; }

/* Outputs */
.dmn-badge { display: inline-flex; flex-shrink: 0; align-items: center; height: 24px; padding: 0 8px; border-radius: 6px; font-size: 12px; font-weight: 500; white-space: nowrap; }
.dmn-tone-ok { background: var(--dmn-ok-bg); color: var(--dmn-ok); }
.dmn-tone-warn { background: var(--dmn-warn-bg); color: var(--dmn-warn); }
.dmn-tone-bad { background: var(--dmn-bad-bg); color: var(--dmn-bad); }
.dmn-tone-info { background: var(--dmn-info-bg); color: var(--dmn-info); }
.dmn-step { display: inline-flex; min-width: 0; align-items: center; gap: 6px; height: 24px; padding: 0 8px 0 3px; color: var(--dmn-strong); font-size: 12px; }
.dmn-logo { display: grid; width: 20px; height: 20px; flex-shrink: 0; place-items: center; border-radius: 6px; background: #fff; box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08), 0 1px 2px rgb(0 0 0 / 0.06); }

/* Foot */
.dmn-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; min-height: 56px; margin-top: 12px; padding: 8px 14px 8px 18px; border-top: 1px solid var(--dmn-line); }
.dmn-status { display: flex; min-width: 0; flex: 1; align-items: center; font-size: 12.5px; }
.dmn-outcome { display: flex; min-width: 0; align-items: center; gap: 8px; }
.dmn-arrow { color: var(--dmn-faint); font-size: 13px; }
.dmn-recent { display: flex; flex-shrink: 0; align-items: center; gap: 6px; font-size: 12.5px; }
.dmn-outcome > .dmn-muted { white-space: nowrap; }
/* Narrow cards: the outcome gets its own row above the recent faces */
@container (max-width: 480px) { .dmn-status { flex-basis: 100%; } }
.dmn-face { display: block; width: 22px; height: 22px; padding: 0; border-radius: 50%; opacity: 0.55; transition: opacity 0.16s, transform 0.2s cubic-bezier(0.32, 0.72, 0.24, 1); }
.dmn-face > span { display: block; width: 100%; height: 100%; overflow: hidden; border-radius: 50%; background: var(--dmn-soft); box-shadow: 0 0 0 0.5px rgb(0 0 0 / 0.08); }
.dmn-face > span > * { font-size: 9px; }
.dmn-face[data-current] { opacity: 1; }
.dmn-face[data-current] > span { box-shadow: 0 0 0 1.5px var(--dmn-bg), 0 0 0 3px var(--dmn-blue); }
button.dmn-face { cursor: pointer; }
button.dmn-face:hover { opacity: 1; transform: translateY(-1px); }
.dmn-face:focus-visible { outline: 2px solid var(--dmn-blue); outline-offset: 3px; }

.dmn-in { animation: dmn-in 0.36s cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.dmn-card-enter-active,
.dmn-card-leave-active { transition: opacity 160ms, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.dmn-card-enter-from,
.dmn-card-leave-to { opacity: 0; transform: translateY(-4px) scale(0.98); }
@keyframes dmn-pixel { 50% { opacity: 0.2; } }
@keyframes dmn-in { from { opacity: 0; transform: translateY(-4px); } }
@keyframes dmn-pop { from { opacity: 0; transform: scale(0.6); } }
@keyframes dmn-pop-late { 0%, 40% { opacity: 0; transform: scale(0.6); } }
@keyframes dmn-sweep { from { background-position: 100% 0; } }
@media (prefers-reduced-motion: reduce) {
  .dmn *, .dmn *::before, .dmn *::after { animation: none !important; transition: none !important; }
}
</style>
