<script lang="ts">
import type { DecisionLogo, DecisionTone } from './decision-table'

export type { DecisionCell, DecisionInput, DecisionLogo, DecisionOutput, DecisionRequest, DecisionRule, DecisionTone, DecisionValue, HitPolicy } from './decision-table'

type RuleState = 'idle' | 'checking' | 'matched' | 'failed'

const TONE: Record<DecisionTone, string> = {
  ok: 'dmn-tone-ok',
  warn: 'dmn-tone-warn',
  bad: 'dmn-tone-bad',
  info: 'dmn-tone-info',
}

const logoColor = (logo?: DecisionLogo) => (logo?.color ? { color: logo.color } : undefined)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { cellText, describe, evaluate, HIT_POLICY, type DecisionCell, type DecisionInput, type DecisionOutput, type DecisionRequest, type DecisionRule, type HitPolicy } from './decision-table'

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
  /** Milliseconds per rule while checking */
  pace?: number
}>(), { hitPolicy: 'F', pace: 420 })

const emit = defineEmits<{ decide: [ruleIds: string[]] }>()

const id = useId()
/** Per rule, per input: the result of each cell checked so far */
const results = ref<(boolean | null | undefined)[][]>([])
const states = ref<RuleState[]>([])
const activeInput = ref<string | null>(null)
const checkingRule = ref(-1)
const decided = ref(false)
const announce = ref('')
const reduced = ref(false)

const matched = computed(() => props.rules.filter((_, i) => states.value[i] === 'matched'))
const hasNotes = computed(() => props.rules.some(r => r.note))
const lastInput = computed(() => props.inputs.length - 1)

const weights = computed(() => {
  const inW = props.inputs.map(i => i.width ?? 1)
  const outW = props.outputs.map(o => o.width ?? 1)
  return { inW, outW, total: [...inW, ...outW].reduce((a, b) => a + b, 0) }
})
const pct = (w: number) => `${(w / weights.value.total) * 100}%`

function reset() {
  results.value = props.rules.map(() => props.inputs.map(() => undefined))
  states.value = props.rules.map(() => 'idle')
  activeInput.value = null
  checkingRule.value = -1
  decided.value = false
}

let timer: ReturnType<typeof setTimeout> | undefined

function finish() {
  activeInput.value = null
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

function check() {
  clearTimeout(timer)
  reset()
  openRule.value = null
  const req = props.request
  if (!req || !props.rules.length) return
  const stopAtFirst = props.hitPolicy === 'F'

  if (reduced.value) {
    let done = false
    props.rules.forEach((rule, ri) => {
      if (done) return
      for (let ci = 0; ci < props.inputs.length; ci++) {
        const r = evaluate(rule.when[props.inputs[ci]!.id], req.values[props.inputs[ci]!.id])
        results.value[ri]![ci] = r
        if (r !== true) {
          states.value[ri] = 'failed'
          return
        }
      }
      states.value[ri] = 'matched'
      if (stopAtFirst) done = true
    })
    finish()
    return
  }

  const cellMs = Math.max(60, props.pace / Math.max(2, props.inputs.length))
  const step = (ri: number, ci: number) => {
    if (ri >= props.rules.length) {
      timer = setTimeout(finish, cellMs)
      return
    }
    if (ci === 0) {
      states.value[ri] = 'checking'
      checkingRule.value = ri
      announce.value = `Checking rule ${ri + 1} of ${props.rules.length}`
    }
    const input = props.inputs[ci]!
    activeInput.value = input.id
    timer = setTimeout(() => {
      const r = evaluate(props.rules[ri]!.when[input.id], req.values[input.id])
      results.value[ri]![ci] = r
      if (r !== true) {
        timer = setTimeout(() => {
          states.value[ri] = 'failed'
          step(ri + 1, 0)
        }, cellMs * 0.8)
      }
      else if (ci === lastInput.value) {
        timer = setTimeout(() => {
          states.value[ri] = 'matched'
          if (stopAtFirst) finish()
          else step(ri + 1, 0)
        }, cellMs * 0.6)
      }
      else {
        step(ri, ci + 1)
      }
    }, cellMs)
  }
  step(0, 0)
}

watch(() => props.request?.id, () => check())
watch(() => [props.rules, props.inputs, props.hitPolicy], () => check())

let mq: MediaQueryList | undefined
const onMq = () => (reduced.value = !!mq?.matches)
onMounted(() => {
  mq = window.matchMedia('(prefers-reduced-motion: reduce)')
  reduced.value = mq.matches
  mq.addEventListener('change', onMq)
  document.addEventListener('pointerdown', onOutside)
  check()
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
watch(openRule, v => v !== null && nextTick(() => cardEl.value?.scrollIntoView?.({ block: 'nearest' })))

function rowLabel(i: number) {
  const s = states.value[i]
  const state = s === 'matched' ? 'matched' : s === 'failed' ? 'did not match' : s === 'checking' ? 'being checked' : decided.value ? 'not checked' : 'waiting'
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
  <div class="dmn @container w-full min-w-0 text-[13px] leading-5 text-default" role="group" :aria-labelledby="`${id}-name`">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>
    <div class="overflow-hidden rounded-2xl bg-default ring ring-default">
      <!-- Head -->
      <div class="flex items-center gap-2.5 px-4 pt-3.5 pb-3">
        <span
          class="dmn-mark"
          :data-busy="checkingRule >= 0 || undefined"
          :role="agent ? 'img' : undefined"
          :aria-label="agent ? `${agent.name}${checkingRule >= 0 ? ' is checking' : ''}` : undefined"
          :aria-hidden="agent ? undefined : 'true'"
        >
          <i v-for="n in 9" :key="n" :style="{ animationDelay: `${(n * 137) % 600}ms` }" />
        </span>
        <h3 :id="`${id}-name`" class="m-0 truncate text-[13px] leading-5 font-medium text-highlighted">
          {{ name }}
        </h3>
        <span v-if="version" class="rounded-md bg-elevated px-1.5 py-0.5 text-[11.5px] leading-5 text-muted">{{ version }}</span>
        <span class="ml-auto shrink-0 text-[12px] leading-5 text-dimmed">{{ rules.length }} rule{{ rules.length === 1 ? '' : 's' }}</span>
        <span class="inline-flex shrink-0 items-center gap-1.5 rounded-lg py-0.5 pr-2 pl-0.5 text-[12px] leading-5 text-highlighted ring ring-default" :title="`Hit policy: ${HIT_POLICY[hitPolicy]}`">
          <span class="grid size-5 place-items-center rounded-md bg-inverted text-[11px] font-semibold text-inverted">{{ hitPolicy }}</span>
          {{ HIT_POLICY[hitPolicy] }}
        </span>
      </div>

      <div ref="frame" class="relative px-3">
        <!-- Request -->
        <div class="rounded-xl bg-muted p-3 ring ring-default @max-[640px]:p-2.5">
          <Transition name="dmn-swap" mode="out-in">
            <div v-if="request" :key="request.id" class="flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <div class="flex min-w-0 flex-1 items-center gap-2.5">
                <img v-if="request.photo" :src="request.photo" alt="" class="size-8 shrink-0 rounded-full object-cover">
                <span v-else class="grid size-8 shrink-0 place-items-center rounded-full text-xs font-medium text-white" :style="{ background: request.color ?? '#737373' }" aria-hidden="true">
                  {{ request.initials ?? request.name.slice(0, 1) }}
                </span>
                <div class="min-w-0 leading-tight">
                  <div class="truncate font-medium text-highlighted">
                    {{ request.name }}
                  </div>
                  <div class="flex min-w-0 items-center gap-1 text-[12px] text-muted">
                    <UIcon v-if="request.source?.logo" :name="request.source.logo.icon" class="size-3.5 shrink-0" :style="logoColor(request.source.logo)" />
                    <span v-if="request.source" class="truncate">{{ request.source.name }}</span>
                    <span v-if="request.detail" class="ml-1.5 truncate">{{ request.detail }}</span>
                  </div>
                </div>
              </div>
              <ul class="m-0 flex list-none flex-wrap items-center gap-1.5 p-0" aria-label="Request values">
                <li
                  v-for="input in inputs"
                  :key="input.id"
                  class="dmn-chip"
                  :data-on="activeInput === input.id || undefined"
                >
                  <span class="text-muted">{{ input.label }}</span>
                  <span class="font-medium text-highlighted">{{ chipText(input) }}</span>
                </li>
              </ul>
            </div>
            <div v-else class="py-1.5 text-[13px] text-muted">
              No request yet
            </div>
          </Transition>
        </div>

        <!-- Rules -->
        <div class="mt-3 overflow-x-auto rounded-xl ring ring-default ring-inset">
          <table class="dmn-table w-full min-w-[640px] table-fixed border-collapse">
            <thead>
              <tr class="border-b border-default">
                <th scope="col" class="w-11 py-2.5 pl-3 text-left text-[11.5px] leading-5 font-medium text-muted">
                  <abbr :title="HIT_POLICY[hitPolicy]" class="no-underline">{{ hitPolicy }}</abbr>
                </th>
                <th v-for="(input, ci) in inputs" :key="input.id" scope="col" class="py-2.5 pr-2 text-left align-middle font-normal" :style="{ width: pct(weights.inW[ci]!) }">
                  <div class="truncate text-[12.5px] leading-4 font-medium text-highlighted">
                    {{ input.label }}
                  </div>
                  <div v-if="input.type" class="truncate text-[11px] text-muted">
                    {{ input.type }}
                  </div>
                </th>
                <th v-for="(output, oi) in outputs" :key="output.id" scope="col" class="py-2.5 pr-2 text-left text-[12.5px] leading-4 font-medium text-highlighted" :class="oi === 0 && 'dmn-split pl-4'" :style="{ width: pct(weights.outW[oi]!) }">
                  <span class="block truncate">{{ output.label }}</span>
                </th>
                <th v-if="hasNotes" scope="col" class="w-[22%] py-2.5 pr-3 text-left font-normal text-muted @max-[800px]:hidden">
                  Note
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(rule, ri) in rules"
                :key="rule.id"
                :ref="el => el && (rowEls[ri] = el as HTMLElement)"
                class="dmn-row"
                :data-state="states[ri]"
                :data-faded="decided && states[ri] !== 'matched' ? '' : undefined"
                :tabindex="ri === activeRow ? 0 : -1"
                :aria-label="rowLabel(ri)"
                :aria-expanded="openRule === ri"
                :aria-controls="openRule === ri ? `${id}-card` : undefined"
                @keydown="onRowKey($event, ri)"
                @click="toggleRule(ri)"
                @focus="activeRow = ri"
              >
                <td class="pl-3 text-[12px] leading-5 text-muted tabular-nums">
                  {{ ri + 1 }}
                </td>
                <td v-for="(input, ci) in inputs" :key="input.id" class="pr-2">
                  <span class="flex min-w-0 items-center gap-2">
                    <span class="dmn-cond flex min-w-0 shrink items-center gap-1 overflow-hidden" :data-fail="results[ri]?.[ci] === false || results[ri]?.[ci] === null ? '' : undefined">
                      <template v-if="describe(rule.when[input.id]).chips">
                        <span v-if="describe(rule.when[input.id]).not" class="text-muted">not</span>
                        <span v-for="c in describe(rule.when[input.id]).chips" :key="c" class="shrink-0 rounded-md bg-elevated px-1.5 py-0.5 text-[11.5px] leading-5">{{ c }}</span>
                      </template>
                      <span v-else class="truncate tabular-nums" :class="describe(rule.when[input.id]).text === '–' && 'text-dimmed'">{{ describe(rule.when[input.id]).text }}</span>
                    </span>
                    <span v-if="results[ri]?.[ci] !== undefined" class="dmn-mark-cell" :data-r="cellRead(results[ri]?.[ci])" aria-hidden="true">
                      <UIcon :name="results[ri]?.[ci] ? 'i-lucide-check' : results[ri]?.[ci] === null ? 'i-lucide-minus' : 'i-lucide-x'" class="size-3" />
                    </span>
                    <span class="sr-only">{{ cellRead(results[ri]?.[ci]) }}</span>
                  </span>
                </td>
                <td v-for="(output, oi) in outputs" :key="output.id" class="pr-2" :class="oi === 0 && 'dmn-split pl-4'">
                  <template v-if="asCell(rule.then[output.id])">
                    <span v-if="asCell(rule.then[output.id])!.tone" class="dmn-badge" :class="TONE[asCell(rule.then[output.id])!.tone!]">{{ asCell(rule.then[output.id])!.text }}</span>
                    <span v-else class="flex min-w-0 items-center gap-2">
                      <span v-if="asCell(rule.then[output.id])!.logo" class="dmn-logo" aria-hidden="true">
                        <UIcon :name="asCell(rule.then[output.id])!.logo!.icon" class="size-3.5" :style="logoColor(asCell(rule.then[output.id])!.logo)" />
                      </span>
                      <span class="truncate text-[12px] text-highlighted">{{ asCell(rule.then[output.id])!.text }}</span>
                    </span>
                  </template>
                  <span v-else class="text-dimmed">–</span>
                </td>
                <td v-if="hasNotes" class="truncate pr-3 text-[12px] text-muted @max-[800px]:hidden">
                  {{ rule.note }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- The rule's card -->
        <Transition name="dmn-card">
          <div
            v-if="openRule !== null && rules[openRule]"
            :id="`${id}-card`"
            ref="cardEl"
            class="absolute right-6 left-14 z-10 rounded-xl bg-default p-3 shadow-lg ring ring-default"
            :style="{ top: `${cardTop}px` }"
            role="dialog"
            :aria-label="`Rule ${openRule + 1}`"
            @keydown.esc.stop="openRule = null; focusRow(activeRow)"
          >
            <div class="mb-2 flex items-center gap-2 text-[12px]">
              <span class="font-medium text-highlighted">Rule {{ openRule + 1 }}</span>
              <span class="text-muted">{{ states[openRule] === 'matched' ? 'matched' : states[openRule] === 'failed' ? 'did not match' : 'not checked' }}</span>
            </div>
            <ul class="m-0 grid list-none gap-1 p-0 text-[12px]">
              <li v-for="input in inputs" :key="input.id" class="grid grid-cols-[6rem_minmax(0,1fr)_auto_1rem] items-center gap-3">
                <span class="truncate text-muted">{{ input.label }}</span>
                <span class="truncate text-highlighted">{{ describe(rules[openRule]!.when[input.id]).text === '–' ? 'anything' : describe(rules[openRule]!.when[input.id]).text }}</span>
                <span class="truncate text-muted tabular-nums">{{ chipText(input) }}</span>
                <UIcon
                  :name="evaluate(rules[openRule]!.when[input.id], request?.values[input.id]) ? 'i-lucide-check' : evaluate(rules[openRule]!.when[input.id], request?.values[input.id]) === null ? 'i-lucide-minus' : 'i-lucide-x'"
                  class="size-3.5"
                  :class="evaluate(rules[openRule]!.when[input.id], request?.values[input.id]) ? 'text-success' : 'text-error'"
                  :aria-label="cellRead(evaluate(rules[openRule]!.when[input.id], request?.values[input.id]))"
                />
              </li>
            </ul>
            <p v-if="rules[openRule]!.note" class="m-0 mt-2 border-t border-default pt-2 text-[12px] text-muted">
              {{ rules[openRule]!.note }}
            </p>
          </div>
        </Transition>
      </div>

      <!-- Foot -->
      <div class="mt-3 flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-t border-default px-4 py-2.5">
        <div class="flex min-w-0 flex-1 items-center gap-2 text-[12.5px] leading-5 text-muted">
          <span v-if="checkingRule >= 0">Checking rule {{ checkingRule + 1 }} of {{ rules.length }}…</span>
          <template v-else-if="decided && outcome">
            <span class="shrink-0">{{ matched.length > 1 ? `Rules ${matched.map(r => rules.indexOf(r) + 1).join(', ')}` : `Rule ${rules.indexOf(outcome) + 1}` }}</span>
            <UIcon name="i-lucide-arrow-right" class="size-3.5 shrink-0" />
            <template v-for="output in outputs" :key="output.id">
              <template v-if="asCell(outcome.then[output.id])">
                <span v-if="asCell(outcome.then[output.id])!.tone" class="dmn-badge dmn-in" :class="TONE[asCell(outcome.then[output.id])!.tone!]">{{ asCell(outcome.then[output.id])!.text }}</span>
                <span v-else class="dmn-in flex min-w-0 items-center gap-1.5 text-[12px] leading-5 text-highlighted">
                  <span v-if="asCell(outcome.then[output.id])!.logo" class="dmn-logo" aria-hidden="true">
                    <UIcon :name="asCell(outcome.then[output.id])!.logo!.icon" class="size-3.5" :style="logoColor(asCell(outcome.then[output.id])!.logo)" />
                  </span>
                  <span class="truncate">{{ asCell(outcome.then[output.id])!.text }}</span>
                </span>
              </template>
            </template>
          </template>
          <span v-else-if="decided">No rule matched</span>
        </div>
        <div v-if="history?.length" class="flex shrink-0 items-center gap-2">
          <span class="text-[12.5px] leading-5 text-muted">Recent</span>
          <ul class="m-0 flex list-none items-center gap-1 p-0">
            <li v-for="h in history" :key="h.id">
              <component
                :is="onPick ? 'button' : 'span'"
                :type="onPick ? 'button' : undefined"
                class="dmn-face"
                :data-current="h.id === request?.id || undefined"
                :aria-label="onPick ? `Check ${h.name} again` : h.name"
                :aria-current="h.id === request?.id || undefined"
                :title="h.name"
                @click="onPick?.(h.id)"
              >
                <img v-if="h.photo" :src="h.photo" alt="" class="size-full rounded-full object-cover">
                <span v-else class="grid size-full place-items-center rounded-full text-[10px] font-medium text-white" :style="{ background: h.color ?? '#737373' }">{{ h.initials ?? h.name.slice(0, 1) }}</span>
              </component>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<style>
.dmn {
  --ui-dmnc-blue: #0b84f3;
  --ui-dmnc-check: rgb(11 132 243 / 0.07);
  --ui-dmnc-match: #e5f5eb;
  --ui-dmnc-match-bar: #237a46;
  --ui-dmnc-ok-bg: #e3f6e9; --ui-dmnc-ok: #1f8a4c;
  --ui-dmnc-warn-bg: #fbf1cc; --ui-dmnc-warn: #8a6800;
  --ui-dmnc-bad-bg: #fde6e6; --ui-dmnc-bad: #cc2f2f;
  --ui-dmnc-info-bg: #e4f0fd; --ui-dmnc-info: #0a6fd1;
}
.dark .dmn,
[data-theme='dark'] .dmn {
  --ui-dmnc-blue: #3d9ff5;
  --ui-dmnc-check: rgb(61 159 245 / 0.12);
  --ui-dmnc-match: rgb(34 160 90 / 0.16);
  --ui-dmnc-match-bar: #3cbf74;
  --ui-dmnc-ok-bg: #173826; --ui-dmnc-ok: #57c983;
  --ui-dmnc-warn-bg: #3a3114; --ui-dmnc-warn: #e8c33f;
  --ui-dmnc-bad-bg: #451c1c; --ui-dmnc-bad: #f07272;
  --ui-dmnc-info-bg: #142f4a; --ui-dmnc-info: #55acf6;
}
.dmn-mark { display: grid; grid-template-columns: repeat(3, 4px); gap: 2.5px; flex-shrink: 0; }
.dmn-mark i { width: 4px; height: 4px; border-radius: 1px; background: var(--ui-dmnc-blue); }
.dmn-mark[data-busy] i { animation: dmn-twinkle 900ms ease-in-out infinite; }
.dmn-chip {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  height: 1.75rem;
  padding: 0 0.625rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.03);
  font-size: 12px;
  white-space: nowrap;
  transition: box-shadow 180ms, background-color 180ms;
}
.dmn-chip[data-on] { background: color-mix(in oklab, var(--ui-dmnc-blue) 8%, var(--ui-bg)); box-shadow: 0 0 0 1px color-mix(in oklab, var(--ui-dmnc-blue) 55%, transparent); }
.dmn-table td { height: 2.75rem; vertical-align: middle; }
.dmn-row { position: relative; cursor: pointer; outline: none; transition: background-color 200ms, opacity 300ms; }
.dmn-row + .dmn-row { border-top: 1px solid var(--ui-border); }
.dmn-row:hover { background: color-mix(in oklab, var(--ui-bg-elevated) 50%, transparent); }
.dmn-row:focus-visible { box-shadow: inset 0 0 0 2px var(--ui-dmnc-blue); }
.dmn-row > td:first-child { box-shadow: inset 2px 0 0 transparent; transition: box-shadow 200ms; }
.dmn-row[data-state='checking'] { background: var(--ui-dmnc-check); }
.dmn-row[data-state='checking'] > td:first-child { box-shadow: inset 2px 0 0 var(--ui-dmnc-blue); }
.dmn-row[data-state='matched'] { background: var(--ui-dmnc-match); }
.dmn-row[data-state='matched'] > td:first-child { box-shadow: inset 2px 0 0 var(--ui-dmnc-match-bar); color: var(--ui-dmnc-match-bar); }
.dmn-row[data-state='matched'] { background-image: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.55) 50%, transparent 70%); background-size: 250% 100%; background-repeat: no-repeat; animation: dmn-sweep 900ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.dark .dmn-row[data-state='matched'] { background-image: linear-gradient(100deg, transparent 30%, rgb(255 255 255 / 0.08) 50%, transparent 70%); }
.dmn-row[data-state='matched'] .dmn-badge,
.dmn-row[data-state='matched'] .dmn-logo { animation: dmn-pop 340ms cubic-bezier(0.22, 1.4, 0.36, 1) both; }
.dmn-row[data-faded] > td { opacity: 0.5; }
.dmn-row[data-faded][data-state='failed'] > td { opacity: 1; }
.dmn-row[data-faded][data-state='failed'] > td.dmn-split,
.dmn-row[data-faded][data-state='failed'] > td.dmn-split ~ td { opacity: 0.5; }
.dmn-cond { transition: opacity 250ms; }
.dmn-cond[data-fail] { opacity: 0.5; }
.dmn-row[data-state='matched'] .dmn-mark-cell[data-r='true'] { background: color-mix(in oklab, var(--ui-dmnc-ok) 16%, transparent); }
.dmn-split { box-shadow: inset 1px 0 0 var(--ui-border-accented); }
.dmn-mark-cell {
  display: grid;
  place-items: center;
  width: 1.25rem;
  height: 1.25rem;
  flex-shrink: 0;
  border-radius: 999px;
  animation: dmn-pop 260ms cubic-bezier(0.22, 1.4, 0.36, 1) both;
}
.dmn-mark-cell[data-r='true'] { background: var(--ui-dmnc-ok-bg); color: var(--ui-dmnc-ok); }
.dmn-mark-cell[data-r='false'] { background: var(--ui-dmnc-bad-bg); color: var(--ui-dmnc-bad); }
.dmn-mark-cell[data-r='unknown'] { background: var(--ui-bg-elevated); color: var(--ui-text-muted); }
.dmn-badge {
  display: inline-flex;
  align-items: center;
  height: 1.625rem;
  padding: 0 0.5rem;
  border-radius: 0.375rem;
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.dmn-tone-ok { background: var(--ui-dmnc-ok-bg); color: var(--ui-dmnc-ok); }
.dmn-tone-warn { background: var(--ui-dmnc-warn-bg); color: var(--ui-dmnc-warn); }
.dmn-tone-bad { background: var(--ui-dmnc-bad-bg); color: var(--ui-dmnc-bad); }
.dmn-tone-info { background: var(--ui-dmnc-info-bg); color: var(--ui-dmnc-info); }
.dmn-logo {
  display: grid;
  place-items: center;
  width: 1.375rem;
  height: 1.375rem;
  flex-shrink: 0;
  border-radius: 0.375rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
}
.dark .dmn-logo { background: #f5f5f5; }
.dmn-face {
  display: block;
  width: 1.625rem;
  height: 1.625rem;
  border-radius: 999px;
  padding: 0;
  transition: transform 160ms, box-shadow 160ms;
}
button.dmn-face { cursor: pointer; }
button.dmn-face:hover { transform: translateY(-1px); }
.dmn-face[data-current] { box-shadow: 0 0 0 2px var(--ui-bg), 0 0 0 3.5px var(--ui-dmnc-blue); }
.dmn-face:focus-visible { outline: 2px solid var(--ui-dmnc-blue); outline-offset: 3px; }
.dmn-in { animation: dmn-pop 320ms cubic-bezier(0.22, 1.4, 0.36, 1) both; }
.dmn-swap-enter-active,
.dmn-swap-leave-active { transition: opacity 200ms, filter 200ms; }
.dmn-swap-enter-from,
.dmn-swap-leave-to { opacity: 0; filter: blur(4px); }
.dmn-card-enter-active,
.dmn-card-leave-active { transition: opacity 160ms, transform 200ms cubic-bezier(0.22, 1, 0.36, 1); }
.dmn-card-enter-from,
.dmn-card-leave-to { opacity: 0; transform: translateY(-4px) scale(0.98); }
@keyframes dmn-twinkle { 50% { opacity: 0.25; } }
@keyframes dmn-pop { from { opacity: 0; scale: 0.5; } }
@keyframes dmn-sweep { from { background-position: 120% 0; } to { background-position: -20% 0; } }
@media (prefers-reduced-motion: reduce) {
  .dmn *, .dmn-row { animation: none !important; transition: none !important; }
}
</style>
