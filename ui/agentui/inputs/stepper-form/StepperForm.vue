<script setup lang="ts" generic="V extends Record<string, any>">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, useId, watch, type Ref } from 'vue'
import { STEPPER_FORM, type Step, type StepContext, type StepErrors } from './stepper'

export interface StepperFormProps<T> {
  steps: Step<T>[]
  /** Values shared by all steps, so Back and Edit keep what was entered */
  initialValues: T
  /** Runs on the last step; a promise shows the submitting label until it settles, a thrown error shows next to the button */
  onComplete?: (values: T) => void | Promise<void>
  initialStep?: number
  /** Controlled step index, for v-model:step */
  step?: number
  submitLabel?: string
  submittingLabel?: string
}

const props = withDefaults(defineProps<StepperFormProps<V>>(), {
  initialStep: 0,
  step: undefined,
  submitLabel: 'Finish',
  submittingLabel: 'Creating…',
})
const emit = defineEmits<{ 'update:step': [step: number] }>()

defineSlots<{
  /** One slot per step id, e.g. #workspace="{ values, setValues, errors, goTo, next }" */
  [id: string]: ((ctx: any) => any) | undefined
} & {
  /** Replaces the steps once done – StepperSuccess fits it */
  success?: (props: { values: V, reset: () => void }) => any
}>()

const uid = useId()
const clone = (v: V): V => JSON.parse(JSON.stringify(v)) as V
const values = ref(clone(props.initialValues)) as Ref<V>
const inner = ref(Math.min(Math.max(0, props.initialStep), Math.max(0, props.steps.length - 1)))
const current = computed(() => Math.min(props.step ?? inner.value, props.steps.length - 1))
const step = computed(() => props.steps[current.value]!)
const last = computed(() => current.value === props.steps.length - 1)
const done = ref(false)
const submitting = ref(false)
const submitError = ref('')
const dir = ref<'fwd' | 'back'>('fwd')
const tried = ref(new Set<string>())
const shake = ref(0)
const announce = ref('')

const liveErrors = computed<StepErrors>(() => step.value.validate?.(values.value) ?? {})
const valid = computed(() => !Object.values(liveErrors.value).some(Boolean))
const errors = computed<StepErrors>(() => (tried.value.has(step.value.id) ? liveErrors.value : {}))

function setStep(i: number) {
  if (i === current.value) return
  dir.value = i > current.value ? 'fwd' : 'back'
  inner.value = i
  emit('update:step', i)
}

function goTo(to: number | string) {
  const i = typeof to === 'number' ? to : props.steps.findIndex(s => s.id === to)
  if (i < 0 || i >= props.steps.length || submitting.value) return
  done.value = false
  setStep(i)
}

async function next() {
  if (submitting.value || done.value) return
  const errs = Object.entries(liveErrors.value).filter(([, m]) => m)
  if (errs.length) {
    tried.value = new Set([...tried.value, step.value.id])
    shake.value++
    announce.value = errs.map(([, m]) => m).join('. ')
    await nextTick()
    pane.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  if (!last.value) return setStep(current.value + 1)
  submitError.value = ''
  submitting.value = true
  try {
    await props.onComplete?.(values.value)
    done.value = true
  }
  catch (e) {
    submitError.value = e instanceof Error ? e.message : String(e || 'Something went wrong')
    announce.value = submitError.value
  }
  finally {
    submitting.value = false
  }
}

function back() {
  if (current.value > 0) setStep(current.value - 1)
}

function reset() {
  values.value = clone(props.initialValues)
  tried.value = new Set()
  submitError.value = ''
  done.value = false
  dir.value = 'back'
  inner.value = 0
  emit('update:step', 0)
}

function setValues(patch: Partial<V>) {
  Object.assign(values.value, patch)
}

defineExpose({ values, setValues, goTo, next, reset })

const ctx = computed<StepContext<V>>(() => ({ values: values.value, setValues, errors: errors.value, goTo, next }))

const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
provide(STEPPER_FORM, { errors, shake, next, touch })

// --- The step content glides to each step's height; the footer never gets clipped
const pane = ref<HTMLElement>()
const height = ref<number>()
let ro: ResizeObserver | undefined
function observe(el: HTMLElement | undefined) {
  ro?.disconnect()
  if (!el) return
  ro = new ResizeObserver(() => (height.value = el.offsetHeight))
  ro.observe(el)
  height.value = el.offsetHeight
}
// The leaving pane reports null on unmount; keep the entering one
function setPane(el: unknown) {
  if (el instanceof HTMLElement) pane.value = el
}
watch(pane, el => observe(el))
onMounted(() => observe(pane.value))
onBeforeUnmount(() => ro?.disconnect())

let moved = false
watch([current, done], async () => {
  moved = true
  announce.value = done.value ? 'Done' : `Step ${current.value + 1} of ${props.steps.length}: ${step.value.title}`
  await nextTick()
  const el = pane.value
  if (!el) return
  // The heading takes focus so screen readers start at the new step; Tab reaches its first field
  el.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true })
})

// --- The primary button glides to the width of its label
const label = ref<HTMLElement>()
const btnW = ref<number>()
const primaryLabel = computed(() => (submitting.value ? props.submittingLabel : last.value ? props.submitLabel : 'Continue'))
watch(primaryLabel, async () => {
  await nextTick()
  if (label.value) btnW.value = label.value.offsetWidth
}, { flush: 'post' })
onMounted(() => {
  if (label.value) btnW.value = label.value.offsetWidth
})
</script>

<template>
  <div class="stp relative w-full max-w-[520px] min-w-0 rounded-[10px] text-[13px] leading-5 text-[var(--stp-text)]">
    <span class="sr-only" role="status" aria-live="polite">{{ announce }}</span>

    <!-- Steps -->
    <div class="px-5 pt-4">
      <ol class="stp-list m-0 flex list-none gap-2 p-0" aria-label="Progress">
        <li v-for="(s, i) in steps" :key="s.id" class="min-w-0 flex-1" :aria-current="i === current && !done ? 'step' : undefined">
          <component
            :is="(i < current || done) && !done ? 'button' : 'span'"
            :type="(i < current || done) && !done ? 'button' : undefined"
            class="stp-item -m-1 flex w-[calc(100%+0.5rem)] flex-col gap-1.5 rounded-md px-1 pt-1 pb-0.5 text-left outline-none"
            :class="i < current && !done && 'cursor-pointer'"
            :data-state="i < current || done ? 'done' : i === current ? 'current' : 'todo'"
            @click="i < current && !done && goTo(i)"
          >
            <span class="stp-bar relative block h-0.5 w-full overflow-hidden rounded-[1px]" />
            <span class="stp-row flex items-center gap-1.5 text-[10px] leading-4 font-medium">
              <span class="stp-num flex w-3 shrink-0 justify-start tabular-nums">
                <svg v-if="i < current || done" :key="'c'" class="stp-check size-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.5 12.5l4 4L18.5 8" pathLength="1" /></svg>
                <span v-else :key="'n'" class="stp-in">{{ i + 1 }}</span>
              </span>
              <span class="stp-name truncate tracking-[0.5px] uppercase">{{ s.title }}</span>
            </span>
            <span class="sr-only">{{ i < current || done ? '(done)' : i === current ? '(current)' : '' }}</span>
          </component>
        </li>
      </ol>
      <p class="stp-compact m-0 mt-2 text-[10px] leading-4 font-medium tracking-[0.5px] text-[var(--stp-dim)] uppercase" aria-hidden="true">
        <span :key="current" class="stp-in inline-block">
          Step {{ current + 1 }} of {{ steps.length }} <span class="text-[var(--stp-faint)]">·</span> <span class="text-[var(--stp-strong)]">{{ step.title }}</span>
        </span>
      </p>
    </div>

    <form novalidate @submit.prevent="next">
      <div class="stp-viewport relative overflow-hidden" :style="{ height: height !== undefined ? `${height}px` : undefined }">
        <Transition :name="moved ? `stp-${dir}` : ''">
          <div v-if="done && $slots.success" key="success" :ref="setPane" class="p-5">
            <slot name="success" :values="values" :reset="reset" />
          </div>
          <div v-else :key="step.id" :ref="setPane" class="p-5">
            <h2 v-if="step.heading ?? step.title" class="m-0 text-[15px] leading-6 font-medium text-[var(--stp-strong)] outline-none" tabindex="-1">
              {{ step.heading ?? step.title }}
            </h2>
            <p v-if="step.description" class="m-0 text-[var(--stp-muted)]">
              {{ step.description }}
            </p>
            <div class="mt-4 flex flex-col gap-4">
              <slot :name="step.id" v-bind="ctx" />
            </div>
          </div>
        </Transition>
      </div>

      <div class="stp-fold grid" :data-open="!done || !$slots.success || undefined">
        <div class="stp-foot min-h-0 overflow-hidden">
          <div class="flex h-12 items-center gap-3 px-3 pointer-coarse:h-14">
            <button
              type="button"
              class="stp-btn stp-back inline-flex h-7 items-center gap-1.5 rounded-md pr-2.5 pl-2 font-medium outline-none pointer-coarse:h-9"
              :class="current === 0 && 'stp-hidden'"
              :tabindex="current === 0 ? -1 : undefined"
              :aria-hidden="current === 0 || undefined"
              :disabled="submitting"
              @click="back"
            >
              <svg class="size-4 text-[var(--stp-icon)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" /></svg>
              Back
            </button>
            <p v-if="submitError" class="stp-in m-0 ml-auto min-w-0 truncate text-xs leading-4 text-[var(--stp-red)]" role="alert">
              {{ submitError }}
            </p>
            <button
              type="submit"
              class="stp-primary inline-flex h-7 shrink-0 items-center overflow-hidden rounded-md font-medium whitespace-nowrap outline-none pointer-coarse:h-9"
              :class="[!submitError && 'ml-auto', !valid ? 'stp-dim' : submitting && 'stp-busy']"
              :style="{ width: btnW ? `${btnW}px` : undefined }"
              :aria-disabled="submitting || undefined"
              :aria-describedby="!valid ? `${uid}-missing` : undefined"
            >
              <span ref="label" class="inline-flex items-center gap-1.5 px-2.5">
                <UIcon v-if="submitting" name="i-lucide-loader-circle" class="size-3.5 animate-spin" />
                <span :key="primaryLabel" class="stp-in">{{ primaryLabel }}</span>
              </span>
            </button>
            <span v-if="!valid" :id="`${uid}-missing`" class="sr-only">Some fields still need attention</span>
          </div>
        </div>
      </div>
    </form>
  </div>
</template>

<style>
.stp {
  --stp-text: rgba(0, 0, 0, 0.88);
  --stp-strong: #000;
  --stp-muted: rgba(0, 0, 0, 0.61);
  --stp-dim: rgba(0, 0, 0, 0.45);
  --stp-faint: rgba(0, 0, 0, 0.27);
  --stp-icon: rgba(0, 0, 0, 0.447);
  --stp-line: rgba(0, 0, 0, 0.06);
  --stp-track: rgba(0, 0, 0, 0.06);
  --stp-radio: rgba(0, 0, 0, 0.1);
  --stp-blue: rgba(0, 96, 226, 0.765);
  --stp-blue-bg: rgba(0, 96, 226, 0.05);
  --stp-blue-ring: rgba(0, 96, 226, 0.35);
  --stp-badge: rgba(0, 96, 226, 0.08);
  --stp-red: rgb(240, 68, 56);
  --stp-green: #1e8a4f;
  --stp-green-bg: rgba(95, 200, 138, 0.1);
  --stp-bg: #fff;
  --stp-field: #fff;
  --stp-primary: rgba(0, 0, 0, 0.88);
  --stp-on-primary: #fcfcfc;
  --stp-hover: rgba(0, 0, 0, 0.04);
  --stp-sh: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  --stp-sh-focus: 0 0 0 0.5px rgba(0, 0, 0, 0.12), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.05);
  container-type: inline-size;
  background: var(--stp-bg);
  box-shadow: var(--stp-sh);
}
.dark .stp, [data-theme="dark"] .stp {
  --stp-text: rgba(255, 255, 255, 0.9);
  --stp-strong: #fff;
  --stp-muted: rgba(255, 255, 255, 0.62);
  --stp-dim: rgba(255, 255, 255, 0.46);
  --stp-faint: rgba(255, 255, 255, 0.3);
  --stp-icon: rgba(255, 255, 255, 0.5);
  --stp-line: rgba(255, 255, 255, 0.08);
  --stp-track: rgba(255, 255, 255, 0.08);
  --stp-radio: rgba(255, 255, 255, 0.16);
  --stp-blue: rgb(79, 176, 254);
  --stp-blue-bg: rgba(77, 141, 255, 0.09);
  --stp-blue-ring: rgba(77, 141, 255, 0.5);
  --stp-badge: rgba(77, 141, 255, 0.14);
  --stp-red: rgb(255, 107, 95);
  --stp-green: #5fc88a;
  --stp-green-bg: rgba(95, 200, 138, 0.14);
  --stp-bg: #1c1c1e;
  --stp-field: #1c1c1e;
  --stp-primary: rgba(255, 255, 255, 0.9);
  --stp-on-primary: #111113;
  --stp-hover: rgba(255, 255, 255, 0.06);
  --stp-sh: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4);
  --stp-sh-focus: 0 0 0 0.5px rgba(255, 255, 255, 0.2), 0 1px 2px rgba(0, 0, 0, 0.4);
}

/* Step list */
.stp-bar { background: var(--stp-track); }
.stp-bar::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--stp-blue);
  transform: scaleX(0);
  transform-origin: left;
  transition: transform 360ms cubic-bezier(0.22, 1, 0.36, 1);
}
.stp-item:not([data-state="todo"]) .stp-bar::after { transform: none; }
.stp-item { transition: background-color 100ms ease; }
button.stp-item:hover { background: var(--stp-hover); }
button.stp-item:focus-visible { box-shadow: 0 0 0 2px var(--ui-primary); }
.stp-num { color: var(--stp-faint); transition: color 200ms ease; }
.stp-item:not([data-state="todo"]) .stp-num { color: var(--stp-blue); }
.stp-name { color: var(--stp-dim); transition: color 200ms ease; }
.stp-item[data-state="current"] .stp-name { color: var(--stp-strong); }
.stp-item[data-state="done"] .stp-name { color: var(--stp-muted); }
.stp-check path { stroke-dasharray: 1; animation: stp-draw 360ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
.stp-compact { display: none; }
@container (max-width: 419px) {
  .stp-compact { display: block; }
  .stp-row { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
}

/* Panes */
.stp-viewport { transition: height 360ms cubic-bezier(0.22, 1, 0.36, 1); }
.stp-fwd-enter-active, .stp-back-enter-active { transition: opacity 350ms cubic-bezier(0.22, 1, 0.36, 1), transform 350ms cubic-bezier(0.22, 1, 0.36, 1); }
.stp-fwd-leave-active, .stp-back-leave-active { transition: opacity 270ms cubic-bezier(0.22, 1, 0.36, 1), transform 270ms cubic-bezier(0.22, 1, 0.36, 1); }
.stp-fwd-leave-active, .stp-back-leave-active { position: absolute; inset: 0 0 auto; }
.stp-fwd-enter-from, .stp-back-leave-to { opacity: 0; transform: translateX(24px); }
.stp-fwd-leave-to, .stp-back-enter-from { opacity: 0; transform: translateX(-24px); }

/* Footer */
.stp-fold { grid-template-rows: 0fr; opacity: 0; transition: grid-template-rows 340ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease; }
.stp-fold[data-open] { grid-template-rows: 1fr; opacity: 1; }
.stp-foot { border-top: 1px solid var(--stp-line); }
.stp-btn { background: var(--stp-bg); color: var(--stp-strong); box-shadow: var(--stp-sh); cursor: pointer; transition: background-color 100ms ease, opacity 200ms ease, visibility 200ms; }
.stp-btn:hover { background: color-mix(in oklab, var(--stp-bg), var(--stp-strong) 4%); }
.stp-btn:focus-visible, .stp-primary:focus-visible { outline: 2px solid var(--ui-primary); outline-offset: 2px; }
.stp-hidden { opacity: 0; visibility: hidden; pointer-events: none; }
.stp-primary {
  background: var(--stp-primary);
  color: var(--stp-on-primary);
  cursor: pointer;
  transition: opacity 120ms ease, width 300ms cubic-bezier(0.22, 1, 0.36, 1), background-color 100ms ease;
}
.stp-primary.stp-dim { opacity: 0.35; }
.stp-primary.stp-busy { opacity: 0.7; }

.stp-in { animation: stp-in 260ms cubic-bezier(0.22, 1, 0.36, 1) backwards; }
@keyframes stp-in { from { opacity: 0; transform: translateY(3px); } }
@keyframes stp-draw { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
@media (prefers-reduced-motion: reduce) {
  .stp *, .stp *::before, .stp *::after { animation: none !important; transition: none !important; }
}
</style>
