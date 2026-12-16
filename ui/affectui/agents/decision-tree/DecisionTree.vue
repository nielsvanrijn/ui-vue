<script lang="ts">
import type { TreeLogo } from './decision-tree'

export type { Decision, DecisionChoice, DecisionFlag, DecisionFollowUp, DecisionOption, DecisionText, DecisionTreeHandle, TreeLogo } from './decision-tree'

type Phase = 'open' | 'then' | 'busy' | 'done' | 'leaving'

const RISK = {
  high: { label: 'High risk', class: 'dct-risk-high' },
  medium: { label: 'Medium risk', class: 'dct-risk-medium' },
  low: { label: 'Low risk', class: 'dct-risk-low' },
} as const

const HOLD = 1700
const LEAVE = 380

/** An elbow from (x1, y1) to (x2, y2) with its bend halfway along x */
function elbow(x1: number, y1: number, x2: number, y2: number) {
  if (Math.abs(y2 - y1) < 1) return `M${x1} ${y1}H${x2}`
  const tx = (x1 + x2) / 2
  const r = Math.min(8, Math.abs(y2 - y1) / 2, (x2 - x1) / 2)
  const s = y2 > y1 ? 1 : -1
  return `M${x1} ${y1}H${tx - r}Q${tx} ${y1} ${tx} ${y1 + s * r}V${y2 - s * r}Q${tx} ${y2} ${tx + r} ${y2}H${x2}`
}

const logoStyle = (l?: TreeLogo) => (l?.color ? { color: l.color } : undefined)
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import DecisionTreeText from './DecisionTreeText.vue'
import type { Decision, DecisionChoice, DecisionOption } from './decision-tree'

const props = withDefaults(defineProps<{
  /** Everything waiting for a call – decided ones leave, new ids join at the end */
  decisions: Decision[]
  /** A path was picked or an instruction written – for an instruction, return the agent's short answer */
  onChoose?: (decision: Decision, choice: DecisionChoice) => string | void | Promise<string | void>
  /** Shows the "Other…" branch for your own instruction */
  allowOther?: boolean
  /** Heading of the bar */
  title?: string
}>(), { allowOther: true, title: 'Decisions' })

const uid = useId()
const gone = ref(new Set<string>())
const list = computed(() => props.decisions.filter(d => !gone.value.has(d.id)))
const index = ref(0)
const current = computed<Decision | undefined>(() => list.value[Math.min(index.value, list.value.length - 1)])

const phase = ref<Phase>('open')
const chosen = ref<number | null>(null)
const chosenThen = ref<number | null>(null)
const hovered = ref<number | null>(null)
const otherOpen = ref(false)
const otherText = ref('')
const outcome = ref<{ text: string, note?: string, answer?: boolean } | null>(null)
const announce = ref('')

const optionCount = computed(() => current.value?.options.length ?? 0)
const rowCount = computed(() => optionCount.value + (props.allowOther ? 1 : 0))
const chosenOption = computed<DecisionOption | undefined>(() => (chosen.value == null ? undefined : current.value?.options[chosen.value]))

function reset() {
  phase.value = 'open'
  chosen.value = null
  chosenThen.value = null
  hovered.value = null
  otherOpen.value = false
  otherText.value = ''
  outcome.value = null
}
watch(() => current.value?.id, () => {
  reset()
  nextTick(measure)
})
watch(list, (l) => {
  if (index.value > l.length - 1) index.value = Math.max(0, l.length - 1)
})

let timer: ReturnType<typeof setTimeout> | undefined
async function resolve(choice: DecisionChoice) {
  const d = current.value
  if (!d) return
  phase.value = 'busy'
  let answer: string | void = undefined
  try {
    answer = await props.onChoose?.(d, choice)
  }
  catch {
    phase.value = 'other' in choice ? 'open' : chosenOption.value?.next ? 'then' : 'open'
    if (!('other' in choice) && !chosenOption.value?.next) chosen.value = null
    return
  }
  if ('other' in choice) {
    outcome.value = { text: answer || 'Got it – on it.', answer: true }
    announce.value = `Sent: ${choice.other}. ${d.agent}: ${outcome.value.text}`
  }
  else {
    outcome.value = { text: 'Approved', note: 'running' }
    const path = [choice.option.label, choice.then?.option.label].filter(Boolean).join(', then ')
    announce.value = `Picked ${path}. Approved, running.`
  }
  phase.value = 'done'
  nextTick(measure)
  timer = setTimeout(() => {
    phase.value = 'leaving'
    timer = setTimeout(() => {
      const next = new Set(gone.value)
      next.add(d.id)
      gone.value = next
    }, LEAVE)
  }, HOLD + (outcome.value.answer ? 900 : 0))
}

function choose(i: number) {
  const d = current.value
  if (!d) return
  if (phase.value === 'then') {
    const opts = chosenOption.value?.next?.options ?? []
    if (i < 0 || i >= opts.length) return
    chosenThen.value = i
    resolve({ index: chosen.value!, option: chosenOption.value!, then: { index: i, option: opts[i]! } })
    return
  }
  if (phase.value !== 'open') return
  if (props.allowOther && i === optionCount.value) {
    openOther()
    return
  }
  const opt = d.options[i]
  if (!opt) return
  otherOpen.value = false
  chosen.value = i
  hovered.value = null
  if (opt.next) {
    phase.value = 'then'
    announce.value = `Picked ${opt.label}. Then: ${opt.next.question}`
    nextTick(measure)
  }
  else {
    resolve({ index: i, option: opt })
  }
}

const otherEl = ref<HTMLTextAreaElement>()
function openOther() {
  if (phase.value !== 'open') return
  otherOpen.value = true
  nextTick(() => {
    otherEl.value?.focus()
    measure()
  })
}
function closeOther() {
  otherOpen.value = false
  otherText.value = ''
  nextTick(measure)
}
function send() {
  const text = otherText.value.trim()
  if (!text || phase.value !== 'open') return
  chosen.value = optionCount.value
  resolve({ other: text })
}
function onOtherKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    send()
  }
  else if (e.key === 'Escape') {
    e.preventDefault()
    closeOther()
  }
}
function grow() {
  const el = otherEl.value
  if (!el) return
  el.style.height = 'auto'
  const line = parseFloat(getComputedStyle(el).lineHeight) || 20
  const pad = el.offsetHeight - el.clientHeight + parseFloat(getComputedStyle(el).paddingTop) * 2
  el.style.height = `${Math.min(el.scrollHeight, line * 3 + pad)}px`
  measure()
}
watch(otherText, () => nextTick(grow))

function go(delta: number) {
  const n = list.value.length
  if (n < 2 || phase.value === 'busy' || phase.value === 'done' || phase.value === 'leaving') return
  index.value = (index.value + delta + n) % n
}

function peek() {
  const flags = [...(root.value?.querySelectorAll<HTMLElement>('[data-dct-flag]') ?? [])].filter(f => f.offsetParent)
  if (!flags.length) return
  const at = flags.indexOf(document.activeElement as HTMLElement)
  flags[(at + 1) % flags.length]!.focus()
}

// Shortcuts work while the pointer or focus is inside
const root = ref<HTMLElement>()
const inside = ref(false)
function onKey(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (!inside.value && !root.value?.contains(document.activeElement)) return
  const t = e.target as HTMLElement
  if (t.closest('textarea, input, [contenteditable="true"]')) return
  if (/^[1-9]$/.test(e.key)) {
    e.preventDefault()
    choose(Number(e.key) - 1)
  }
  else if (e.key === 'ArrowRight' || e.key === 'j' || e.key === 'J') {
    e.preventDefault()
    go(1)
  }
  else if (e.key === 'ArrowLeft' || e.key === 'k' || e.key === 'K') {
    e.preventDefault()
    go(-1)
  }
  else if (e.key === 'f' || e.key === 'F') {
    e.preventDefault()
    peek()
  }
  else if (e.key === 'Escape') {
    if (otherOpen.value) closeOther()
    else (document.activeElement as HTMLElement | null)?.blur?.()
  }
}

// Lines – measured from the cards, wide layout only
const tree = ref<HTMLElement>()
const qEl = ref<HTMLElement>()
const branchEls = ref<HTMLElement[]>([])
const anchorEls = ref<HTMLElement[]>([])
const paths = ref<{ trunk: string[], leaf: (string | null)[] }>({ trunk: [], leaf: [] })
const box = ref({ w: 0, h: 0 })
const narrow = ref(false)

function measure() {
  narrow.value = (root.value?.clientWidth ?? 0) < 640
  const t = tree.value
  const q = qEl.value
  if (!t || !q || narrow.value) return
  const base = t.getBoundingClientRect()
  box.value = { w: base.width, h: base.height }
  const rel = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return { l: r.left - base.left, r: r.right - base.left, cy: (r.top + r.bottom) / 2 - base.top }
  }
  const qr = rel(q)
  const trunk: string[] = []
  const leaf: (string | null)[] = []
  for (let i = 0; i < rowCount.value; i++) {
    const b = branchEls.value[i]
    if (!b) continue
    const br = rel(b)
    trunk[i] = elbow(qr.r, qr.cy, br.l, br.cy)
    const a = anchorEls.value[i]
    if (a && a.isConnected) {
      const ar = rel(a)
      leaf[i] = elbow(br.r, br.cy, ar.l, ar.cy)
    }
    else {
      leaf[i] = null
    }
  }
  paths.value = { trunk, leaf }
}

let ro: ResizeObserver | undefined
onMounted(() => {
  ro = new ResizeObserver(() => measure())
  if (root.value) ro.observe(root.value)
  nextTick(measure)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  ro?.disconnect()
  document.removeEventListener('keydown', onKey)
})
watch(tree, (el, old) => {
  if (old) ro?.unobserve(old)
  if (el) ro?.observe(el)
})

/** Branch i is lit: pointed at, or on the chosen path */
const lit = (i: number) => (chosen.value != null ? chosen.value === i : hovered.value === i)
const stepsBack = (i: number) => (chosen.value != null ? chosen.value !== i : hovered.value != null && hovered.value !== i)
/** Follow-up options show once their branch is picked, and faintly while it is pointed at */
const awake = (i: number) => chosen.value === i
const showThen = (i: number) => awake(i) || hovered.value === i

function branchLabel(o: DecisionOption) {
  return `${o.label}${o.pick ? ', the agent\'s pick' : ''}`
}

defineExpose({
  hover: (i: number | null) => {
    if (phase.value === 'open') hovered.value = i
  },
  choose,
  setOther: (text: string) => {
    if (!otherOpen.value) openOther()
    otherText.value = text
  },
  send,
  next: () => go(1),
  previous: () => go(-1),
  peek,
})

const setBranch = (el: unknown, i: number) => el && (branchEls.value[i] = el as HTMLElement)
const setAnchor = (el: unknown, i: number) => (anchorEls.value[i] = el as HTMLElement)
const hint = computed(() => {
  if (otherOpen.value && phase.value === 'open') return 'other'
  if (phase.value === 'then') return 'then'
  if (phase.value === 'open') return 'open'
  return ''
})
</script>

<template>
  <div
    ref="root"
    class="dct @container w-full min-w-0 text-[13px] text-default"
    role="region"
    :aria-label="title"
    @pointerenter="inside = true"
    @pointerleave="inside = false"
  >
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Bar -->
    <div class="flex items-center gap-2.5">
      <svg viewBox="0 0 20 20" class="size-[18px] shrink-0 text-(--ui-dct-link-pick)" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
        <circle cx="4" cy="10" r="2.2" /><circle cx="15.5" cy="4" r="2.2" /><circle cx="15.5" cy="16" r="2.2" />
        <path d="M6.2 10h2.3c1.6 0 2-1 2.6-2.6.6-1.6 1.3-3.4 2.2-3.4M8.5 10c1.6 0 2 1 2.6 2.6.6 1.6 1.3 3.4 2.2 3.4" stroke-linecap="round" />
      </svg>
      <h3 class="m-0 text-[13px] leading-5 font-medium text-highlighted">
        {{ title }}
      </h3>
      <span class="truncate text-[12px] leading-5 text-muted">{{ list.length ? `${list.length} waiting for you` : 'All caught up' }}</span>
      <div v-if="list.length" class="ml-auto flex shrink-0 items-center gap-3">
        <span class="flex items-center gap-1" aria-hidden="true">
          <span v-for="(d, i) in list" :key="d.id" class="size-1.5 rounded-full transition-colors" :class="i === index ? 'bg-inverted' : 'bg-accented'" />
        </span>
        <span class="text-[12px] text-muted tabular-nums">{{ index + 1 }} of {{ list.length }}</span>
      </div>
    </div>

    <Transition name="dct-swap" mode="out-in" @after-enter="measure">
      <div v-if="current" :key="current.id" class="dct-stage" :data-leaving="phase === 'leaving' || undefined">
        <div ref="tree" class="dct-tree relative mt-10" :data-narrow="narrow || undefined" :style="{ '--rows': rowCount }">
          <!-- Lines -->
          <svg v-if="!narrow" class="pointer-events-none absolute inset-0 overflow-visible" :width="box.w" :height="box.h" aria-hidden="true">
            <path
              v-for="(d, i) in paths.trunk"
              :key="`t${i}`"
              :d="d"
              class="dct-link dct-draw"
              :data-lit="lit(i) || undefined"
              :data-back="(chosen != null && chosen !== i) || undefined"
              :style="{ animationDelay: `${120 + i * 70}ms` }"
            />
            <template v-for="(d, i) in paths.leaf" :key="`l${i}`">
              <path
                v-if="d"
                :d="d"
                  class="dct-link dct-draw"
                :data-lit="lit(i) || undefined"
                :data-back="(chosen != null && chosen !== i) || undefined"
                :style="{ animationDelay: `${320 + i * 70}ms` }"
              />
            </template>
          </svg>

          <!-- Question -->
          <div class="dct-q">
            <span v-if="current.risk && current.risk !== 'low'" class="dct-risk mb-2.5" :class="RISK[current.risk].class">{{ RISK[current.risk].label }}</span>
            <div ref="qEl" class="rounded-xl bg-default p-4 ring ring-default">
              <div class="flex items-center gap-3">
                <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-default ring ring-default" aria-hidden="true">
                  <slot name="agent-icon" :decision="current">
                    <UIcon :name="current.icon?.icon ?? 'i-lucide-bot'" class="size-4" :style="logoStyle(current.icon)" />
                  </slot>
                </span>
                <span class="min-w-0 leading-tight">
                  <span class="block truncate font-medium text-highlighted">{{ current.agent }}</span>
                  <span v-if="current.model" class="block truncate text-[12px] leading-4 text-muted">{{ current.model }}</span>
                </span>
              </div>
              <p :id="`${uid}-q`" class="m-0 mt-4 text-[13.5px] leading-5 font-medium text-highlighted">
                {{ current.question }}
              </p>
              <p v-if="current.context" class="m-0 mt-2.5 text-[12px] leading-[17px] text-muted">
                {{ current.context }}
              </p>
            </div>
          </div>

          <!-- Branches -->
          <div class="dct-rows" role="group" :aria-labelledby="`${uid}-q`">
            <div
              v-for="(o, i) in current.options"
              :key="i"
              class="dct-row"
              :style="{ '--i': i, '--row': i + 1 }"
              :data-back="stepsBack(i) || undefined"
              :data-gone="(chosen != null && chosen !== i) || undefined"
            >
              <div class="dct-bcell">
                <button
                  :ref="el => setBranch(el, i)"
                  type="button"
                  class="dct-branch"
                  :data-pick="o.pick || undefined"
                  :data-chosen="chosen === i || undefined"
                  :aria-label="branchLabel(o)"
                  :aria-keyshortcuts="String(i + 1)"
                  :aria-pressed="chosen === i"
                  :disabled="phase !== 'open' && chosen !== i"
                  @click="phase === 'open' && choose(i)"
                  @mouseenter="phase === 'open' && (hovered = i)"
                  @mouseleave="hovered = null"
                  @focus="phase === 'open' && (hovered = i)"
                  @blur="hovered = null"
                >
                  <kbd class="dct-kbd" aria-hidden="true">{{ i + 1 }}</kbd>
                  <span class="min-w-0 flex-1">
                    <span class="flex items-center gap-2">
                      <span v-if="o.icon" class="dct-logo" aria-hidden="true"><UIcon :name="o.icon.icon" class="size-3.5" :style="logoStyle(o.icon)" /></span>
                      <span class="truncate font-medium text-highlighted">{{ o.label }}</span>
                    </span>
                    <span v-if="o.pick" class="mt-0.5 block text-[11.5px] leading-[14px] text-(--ui-dct-link-pick)" :class="o.icon && 'pl-7'">Agent's pick</span>
                  </span>
                </button>
              </div>

              <div class="dct-rcell">
                <!-- A follow-up -->
                <div v-if="o.next" class="min-w-0">
                  <span :ref="el => setAnchor(el, i)" class="dct-fq" :data-awake="awake(i) || undefined">{{ o.next.question }}</span>
                  <ul class="dct-then m-0 list-none p-0" :data-show="showThen(i) || undefined" :data-awake="awake(i) || undefined">
                    <li
                      v-for="(t, j) in o.next.options"
                      :key="j"
                      class="dct-then-row"
                      :data-gone="(chosenThen != null && chosenThen !== j) || undefined"
                      :data-lit="chosenThen === j || undefined"
                    >
                      <button
                        type="button"
                        class="dct-branch dct-branch-then"
                        :data-pick="t.pick || undefined"
                        :data-chosen="chosenThen === j || undefined"
                        :aria-label="branchLabel(t)"
                        :aria-keyshortcuts="phase === 'then' ? String(j + 1) : undefined"
                        :tabindex="awake(i) ? undefined : -1"
                        :disabled="phase !== 'then' || !awake(i)"
                        @click="choose(j)"
                      >
                        <kbd class="dct-kbd" aria-hidden="true">{{ j + 1 }}</kbd>
                        <span class="min-w-0 flex-1">
                          <span class="flex items-center gap-2">
                            <span v-if="t.icon" class="dct-logo" aria-hidden="true"><UIcon :name="t.icon.icon" class="size-3.5" :style="logoStyle(t.icon)" /></span>
                            <span class="truncate text-[12.5px] leading-[18px] font-medium text-highlighted">{{ t.label }}</span>
                            <span v-if="t.pick" class="shrink-0 text-[11.5px] leading-[14px] text-(--ui-dct-link-pick)">Agent's pick</span>
                          </span>
                          <span v-if="t.effects?.length || t.apps?.length" class="mt-1 flex items-center gap-3 text-[12px] leading-[17px] text-muted">
                            <span class="min-w-0">
                              <DecisionTreeText v-for="(e, k) in t.effects" :key="k" :text="e" class="block" />
                            </span>
                            <span v-if="t.apps?.length" class="dct-apps" aria-hidden="true">
                              <span v-for="(a, k) in t.apps" :key="k" class="dct-logo"><UIcon :name="a.icon" class="size-3.5" :style="logoStyle(a)" /></span>
                            </span>
                          </span>
                        </span>
                      </button>
                      <div v-if="chosenThen === j && outcome" class="dct-outcome">
                        <UIcon name="i-lucide-check" class="size-4 text-success" />
                        <span class="font-medium text-highlighted">{{ outcome.text }}</span>
                        <span v-if="outcome.note" class="text-muted">· {{ outcome.note }}</span>
                      </div>
                    </li>
                  </ul>
                </div>

                <!-- Consequences -->
                <template v-else>
                  <div v-if="o.effects?.length || o.apps?.length" :ref="el => setAnchor(el, i)" class="dct-effects relative">
                    <span class="min-w-0 flex-1">
                      <DecisionTreeText v-for="(e, k) in o.effects" :key="k" :text="e" class="block" />
                    </span>
                    <span v-if="o.apps?.length" class="dct-apps" aria-hidden="true">
                      <span v-for="(a, k) in o.apps" :key="k" class="dct-logo"><UIcon :name="a.icon" class="size-3.5" :style="logoStyle(a)" /></span>
                    </span>
                  </div>
                  <div v-if="chosen === i && outcome" class="dct-outcome">
                    <UIcon name="i-lucide-check" class="size-4 text-success" />
                    <span class="font-medium text-highlighted">{{ outcome.text }}</span>
                    <span v-if="outcome.note" class="text-muted">· {{ outcome.note }}</span>
                  </div>
                </template>
              </div>
            </div>

            <!-- Other… -->
            <div
              v-if="allowOther"
              class="dct-row"
              :style="{ '--i': optionCount, '--row': optionCount + 1 }"
              :data-back="stepsBack(optionCount) && !otherOpen || undefined"
              :data-gone="(chosen != null && chosen !== optionCount) || undefined"
            >
              <div class="dct-bcell relative" :data-wide="otherOpen || undefined">
                <button
                  v-if="!otherOpen"
                  :ref="el => setBranch(el, optionCount)"
                  type="button"
                  class="dct-branch dct-branch-other"
                  :aria-keyshortcuts="String(optionCount + 1)"
                  :disabled="phase !== 'open'"
                  @click="openOther"
                  @mouseenter="phase === 'open' && (hovered = optionCount)"
                  @mouseleave="hovered = null"
                >
                  <kbd class="dct-kbd" aria-hidden="true">{{ optionCount + 1 }}</kbd>
                  <span class="text-muted">Other…</span>
                </button>
                <div v-else :ref="el => setBranch(el, optionCount)" class="dct-other">
                  <label :for="`${uid}-other`" class="sr-only">Your own instruction for {{ current.agent }}</label>
                  <textarea
                    :id="`${uid}-other`"
                    ref="otherEl"
                    v-model="otherText"
                    rows="2"
                    class="dct-field"
                    placeholder="Tell the agent what to do instead…"
                    :readonly="phase !== 'open'"
                    @keydown="onOtherKey"
                  />
                  <button type="button" class="dct-send" :disabled="!otherText.trim() || phase !== 'open'" aria-label="Send instruction" @click="send">
                    <UIcon :name="phase === 'busy' ? 'i-lucide-loader-circle' : 'i-lucide-arrow-up'" class="size-3.5" :class="phase === 'busy' && 'animate-spin'" />
                  </button>
                </div>
                <div v-if="chosen === optionCount && outcome" class="dct-outcome dct-answer">
                  <UIcon name="i-lucide-corner-down-right" class="size-4 text-muted" />
                  <span class="text-highlighted">{{ outcome.text }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Hints -->
        <div class="mt-6 flex min-h-6 items-center gap-1.5 text-[12px] leading-5 text-muted" aria-hidden="true">
          <template v-if="hint === 'open'">
            Pick a branch <kbd class="dct-kbd">1</kbd> – <kbd class="dct-kbd">{{ rowCount }}</kbd>
            <template v-if="list.length > 1">
              <span class="mx-1 text-dimmed">·</span> next <kbd class="dct-kbd"><UIcon name="i-lucide-arrow-right" class="size-3" /></kbd>
            </template>
          </template>
          <template v-else-if="hint === 'then'">
            Then <kbd class="dct-kbd">1</kbd> – <kbd class="dct-kbd">{{ chosenOption?.next?.options.length }}</kbd>
          </template>
          <template v-else-if="hint === 'other'">
            <kbd class="dct-kbd">↵</kbd> to send <span class="mx-1 text-dimmed">·</span> <kbd class="dct-kbd">⇧↵</kbd> new line <span class="mx-1 text-dimmed">·</span> <kbd class="dct-kbd">Esc</kbd> to close
          </template>
        </div>
      </div>
      <div v-else key="empty" class="grid place-items-center py-24 text-muted">
        <span class="flex items-center gap-2"><UIcon name="i-lucide-check" class="size-4 text-success" /> Nothing waiting for you</span>
      </div>
    </Transition>
  </div>
</template>

<style>
.dct {
  --ui-dct-link: #c9dcf1;
  --ui-dct-link-pick: #2b87ec;
  --ui-dct-pick-ring: #a9cff6;
  --ui-dct-glow: rgb(43 135 236 / 0.22);
  --ui-dct-flag: #a35f00;
  --ui-dct-flag-bg: #fdf0d6;
}
.dark .dct,
[data-theme='dark'] .dct {
  --ui-dct-link: #35506d;
  --ui-dct-link-pick: #3d9ff5;
  --ui-dct-pick-ring: #22517f;
  --ui-dct-glow: rgb(61 159 245 / 0.22);
  --ui-dct-flag: #f0b44a;
  --ui-dct-flag-bg: #3b2c12;
}
.dct-tree {
  display: grid;
  grid-template-columns: 12.75rem 1.75rem 12.5rem 1.5rem minmax(0, 1fr);
  row-gap: 0.75rem;
  align-items: center;
}
.dct-q { grid-column: 1; grid-row: 1 / span var(--rows); align-self: center; animation: dct-in 380ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.dct-rows,
.dct-row { display: contents; }
.dct-bcell { grid-column: 3; grid-row: var(--row); min-width: 0; }
.dct-bcell[data-wide] { grid-column: 3 / -1; max-width: 22rem; }
.dct-rcell { position: relative; grid-column: 5; grid-row: var(--row); min-width: 0; }
.dct-bcell, .dct-rcell { transition: opacity 300ms ease, filter 300ms ease; animation: dct-in 420ms cubic-bezier(0.22, 1, 0.36, 1) both; }
.dct-bcell { animation-delay: calc(140ms + var(--i) * 70ms); }
.dct-rcell { animation-delay: calc(340ms + var(--i) * 70ms); }
.dct-row[data-back] > * { opacity: 0.45; }
.dct-row[data-gone] > * { opacity: 0; pointer-events: none; }

.dct-risk { display: inline-flex; align-items: center; height: 1.5rem; padding: 0 0.4375rem; border-radius: 0.375rem; font-size: 11.5px; font-weight: 500; }
.dct-risk-high { background: rgb(239 68 68 / 0.12); color: #d92d20; }
.dct-risk-medium { background: rgb(245 158 11 / 0.16); color: #b45309; }
.dct-risk-low { background: var(--ui-bg-elevated); color: var(--ui-text-muted); }
.dark .dct-risk-high { background: rgb(239 68 68 / 0.2); color: #f87171; }
.dark .dct-risk-medium { background: rgb(245 158 11 / 0.18); color: #fbbf24; }

.dct-branch {
  display: flex;
  width: 100%;
  align-items: flex-start;
  gap: 0.625rem;
  border-radius: 0.75rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.03);
  padding: 0.5625rem 0.75rem;
  text-align: left;
  cursor: pointer;
  transition: box-shadow 200ms, transform 160ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms;
}
.dct-branch:hover:not(:disabled) { box-shadow: 0 0 0 1px var(--ui-border-accented), 0 2px 6px rgb(0 0 0 / 0.05); }
.dct-branch:active:not(:disabled) { transform: scale(0.985); }
.dct-branch:disabled { cursor: default; }
.dct-branch:focus-visible { outline: 2px solid var(--ui-dct-link-pick); outline-offset: 2px; }
.dct-branch[data-pick],
.dct-branch[data-chosen] { box-shadow: 0 0 0 1px var(--ui-dct-pick-ring), 0 8px 20px -8px var(--ui-dct-glow); }
.dct-branch-other { align-items: center; background: transparent; box-shadow: 0 0 0 1px var(--ui-border); }
.dct-kbd {
  display: inline-grid;
  place-items: center;
  min-width: 1.125rem;
  height: 1.125rem;
  padding: 0 0.25rem;
  margin-top: 0.0625rem;
  border-radius: 0.3125rem;
  background: var(--ui-bg-elevated);
  color: var(--ui-text-muted);
  font-size: 10.5px;
  font-weight: 500;
  line-height: 1;
  flex-shrink: 0;
}
.dct-logo {
  display: inline-grid;
  place-items: center;
  width: 1.25rem;
  height: 1.25rem;
  flex-shrink: 0;
  border-radius: 0.375rem;
  background: var(--ui-bg);
  color: var(--ui-text-highlighted);
  box-shadow: 0 0 0 1px var(--ui-border);
}
.dct-apps { display: inline-flex; flex-shrink: 0; }
.dct-apps .dct-logo + .dct-logo { margin-left: -0.25rem; }
.dct-effects {
  display: flex;
  align-items: center;
  gap: 1rem;
  width: max-content;
  max-width: 100%;
  border-radius: 0.75rem;
  background: var(--ui-bg-muted);
  box-shadow: 0 0 0 1px var(--ui-border);
  padding: 0.5rem 0.75rem;
  color: var(--ui-text-muted);
  font-size: 12.5px;
  line-height: 1.45;
}
.dct-fq {
  display: inline-block;
  max-width: 100%;
  border-radius: 0.625rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  padding: 0.3125rem 0.625rem;
  color: var(--ui-text-muted);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 17px;
  transition: color 250ms;
}
.dct-fq[data-awake] { color: var(--ui-text-highlighted); }
.dct-then { position: relative; margin-left: 0.875rem; }
.dct-then-row {
  position: relative;
  padding: 0.5rem 0 0 0.5rem;
  transition: opacity 300ms;
}
.dct-then-row::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  width: 0.5rem;
  height: calc(0.5rem + 1.3rem);
  border-left: 1.5px solid var(--ui-dct-link);
  border-bottom: 1.5px solid var(--ui-dct-link);
  border-bottom-left-radius: 0.5rem;
  transition: border-color 300ms;
}
.dct-then-row:not(:last-child)::after {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  border-left: 1.5px solid var(--ui-dct-link);
}
.dct-then-row[data-lit]::before { border-color: var(--ui-dct-link-pick); }
.dct-then .dct-branch { opacity: 0; }
.dct-then-row:not(:last-child)::after { opacity: 0.6; transition: opacity 350ms; }
.dct-then-row::before { opacity: 0.6; }
.dct-then[data-show] .dct-branch { opacity: 0.55; }
.dct-then[data-awake] .dct-branch,
.dct-then[data-awake] .dct-then-row:not(:last-child)::after,
.dct-then[data-awake] .dct-then-row::before { opacity: 1; }
.dct-then-row[data-gone] { opacity: 0; pointer-events: none; }
.dct-branch-then { width: max-content; max-width: 100%; }
.dct-outcome {
  position: absolute;
  top: 100%;
  left: 0;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0.75rem 0 0 1.25rem;
  border-radius: 0.75rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border);
  padding: 0.5rem 0.875rem;
  animation: dct-in 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
.dct-outcome::before {
  content: '';
  position: absolute;
  left: -0.875rem;
  top: -0.75rem;
  width: 0.875rem;
  height: calc(50% + 0.75rem);
  border-left: 1.5px solid var(--ui-dct-link-pick);
  border-bottom: 1.5px solid var(--ui-dct-link-pick);
  border-bottom-left-radius: 0.5rem;
}
.dct-answer { align-items: flex-start; white-space: normal; width: max-content; max-width: 22rem; margin-left: 0; }
.dct-answer::before { display: none; }
.dct-other {
  position: relative;
  border-radius: 0.75rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border-accented);
  transition: box-shadow 160ms;
}
.dct-other:focus-within { box-shadow: 0 0 0 1px var(--ui-text-muted); }
.dct-field {
  display: block;
  width: 100%;
  resize: none;
  border: 0;
  background: transparent;
  padding: 0.5625rem 2.75rem 0.5625rem 0.75rem;
  color: var(--ui-text-highlighted);
  font: inherit;
  line-height: 1.4;
  outline: none;
  transition: height 180ms cubic-bezier(0.22, 1, 0.36, 1);
}
.dct-field::placeholder { color: var(--ui-text-dimmed); }
.dct-send {
  position: absolute;
  right: 0.4375rem;
  bottom: 0.4375rem;
  display: grid;
  place-items: center;
  width: 1.625rem;
  height: 1.625rem;
  border-radius: 999px;
  background: var(--ui-bg-inverted);
  color: var(--ui-text-inverted);
  cursor: pointer;
}
.dct-send:disabled { opacity: 0.3; cursor: default; }
.dct-send:focus-visible { outline: 2px solid var(--ui-dct-link-pick); outline-offset: 2px; }

.dct-flag {
  position: relative;
  border-radius: 0.25rem;
  background: var(--ui-dct-flag-bg);
  color: var(--ui-dct-flag);
  text-decoration: underline dotted;
  text-underline-offset: 3px;
  padding: 0 0.125rem;
  outline: none;
  cursor: help;
}
.dct-flag:focus-visible { box-shadow: 0 0 0 2px var(--ui-dct-flag); }
.dct-note {
  position: absolute;
  left: 0;
  bottom: calc(100% + 6px);
  z-index: 20;
  width: max-content;
  max-width: 15rem;
  border-radius: 0.5rem;
  background: var(--ui-bg);
  box-shadow: 0 0 0 1px var(--ui-border), 0 8px 24px -6px rgb(0 0 0 / 0.16);
  padding: 0.375rem 0.625rem;
  color: var(--ui-text-highlighted);
  font-size: 0.8125rem;
  line-height: 1.4;
  white-space: normal;
  text-decoration: none;
  opacity: 0;
  visibility: hidden;
  transform: translateY(2px);
  transition: opacity 150ms, transform 150ms, visibility 150ms;
  pointer-events: none;
}
.dct-note[data-show] { opacity: 1; visibility: visible; transform: none; }

.dct-link { fill: none; stroke: var(--ui-dct-link); stroke-width: 1.5; transition: stroke 250ms, opacity 300ms; }
.dct-link[data-lit] { stroke: var(--ui-dct-link-pick); }
.dct-link[data-back] { opacity: 0; }
.dct-draw { stroke-dasharray: 1600; stroke-dashoffset: 1600; animation: dct-draw 700ms cubic-bezier(0.45, 0, 0.25, 1) forwards; }

.dct-stage { transition: opacity 380ms ease, filter 380ms ease; }
.dct-stage[data-leaving] { opacity: 0; filter: blur(4px); }
.dct-swap-enter-active { transition: opacity 200ms; }
.dct-swap-leave-active { transition: opacity 160ms; }
.dct-swap-enter-from,
.dct-swap-leave-to { opacity: 0; }

/* Narrow: top to bottom – branches hang off a rail under the question */
.dct-tree[data-narrow] { display: block; }
.dct-tree[data-narrow] .dct-q { margin-bottom: 0.75rem; }
.dct-tree[data-narrow] .dct-rows { display: block; margin-left: 1rem; border-left: 1.5px solid var(--ui-dct-link); padding: 0.25rem 0 0.25rem 1rem; }
.dct-tree[data-narrow] .dct-row { display: block; position: relative; }
.dct-tree[data-narrow] .dct-row + .dct-row { margin-top: 0.75rem; }
.dct-tree[data-narrow] .dct-row::before { content: ''; position: absolute; left: -1rem; top: 1.1rem; width: 0.875rem; border-top: 1.5px solid var(--ui-dct-link); }
.dct-tree[data-narrow] .dct-bcell[data-wide] { max-width: none; }
.dct-tree[data-narrow] .dct-rcell { margin: 0.5rem 0 0 1.25rem; }
.dct-tree[data-narrow] .dct-rcell:empty,
.dct-tree[data-narrow] .dct-then:not([data-show]) { display: none; }

@keyframes dct-in { from { opacity: 0; transform: translateX(-6px); } }
@keyframes dct-draw { to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .dct *, .dct-stage { animation: none !important; transition: none !important; }
  .dct-draw { stroke-dashoffset: 0; }
}
</style>
