<script lang="ts">
export type OtpStatus = 'idle' | 'verifying' | 'error' | 'success'

export interface OtpInputProps {
  /** Number of boxes */
  length?: number
  /** A small dash between the boxes – `true` puts it in the middle, a number after that many boxes */
  separator?: boolean | number
  /** Digits only (numeric keyboard on phones); `false` allows letters too, shown in capitals */
  numeric?: boolean
  /** The code, for v-model */
  modelValue?: string
  /** Starting code when uncontrolled */
  defaultValue?: string
  status?: OtpStatus
  /** Shown below the boxes while `status` is "error" – the error slot overrides it */
  errorMessage?: string
  /** Clears the boxes shortly after an error, ready for the next try */
  clearOnError?: boolean
  /** Text in the pill after a successful check */
  successLabel?: string
  /** Shows "Resend code" below the boxes once the countdown is over */
  onResend?: () => void
  /** Seconds until the code can be resent */
  resendIn?: number
  /** Center the boxes and the lines below them */
  align?: 'start' | 'center'
  disabled?: boolean
  autofocus?: boolean
  /** Accessible name of the field */
  label?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
/** "0:24", "1:05:00", "3d 1h" */
function clock(s: number) {
  if (s >= 86400) return `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h`
  if (s >= 3600) return `${Math.floor(s / 3600)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`
  return `${Math.floor(s / 60)}:${pad(s % 60)}`
}

/** Longest code the boxes are drawn for – past that the cells get too small to read */
const MAX_LENGTH = 24

/** Full-width (１２３) and Arabic-Indic digits (٤٨٢) count as the digits they are */
function normalize(text: string) {
  return text
    .normalize('NFKC')
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0))
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

const CHECK = 'M5.5 12.5l4 4L18.5 8'
const ALERT = 'M12 8v4.5M12 16h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, useId, watch } from 'vue'

const props = withDefaults(defineProps<OtpInputProps>(), {
  length: 6,
  separator: false,
  numeric: true,
  modelValue: undefined,
  defaultValue: '',
  status: 'idle',
  errorMessage: 'That code didn\'t work. Try again.',
  clearOnError: true,
  successLabel: 'Verified',
  onResend: undefined,
  resendIn: 30,
  align: 'start',
  disabled: false,
  autofocus: false,
  label: 'Verification code',
})
const emit = defineEmits<{
  'update:modelValue': [code: string]
  /** Once the last box is filled – typed, pasted or autofilled */
  'complete': [code: string]
}>()
defineSlots<{ error?: () => unknown }>()

// A NaN or fractional length and a NaN countdown fall back instead of breaking the field
const len = computed(() => (Number.isFinite(props.length) ? Math.min(MAX_LENGTH, Math.max(1, Math.floor(props.length))) : 6))
const resendSeconds = computed(() => (Number.isFinite(props.resendIn) && props.resendIn > 0 ? Math.floor(props.resendIn) : 0))

/** Keeps allowed characters only – spaces and dashes of a pasted "482 913" fall away */
function clean(text: string) {
  let out = ''
  for (const ch of normalize(String(text ?? ''))) {
    const c = props.numeric ? (/\d/.test(ch) ? ch : '') : /[a-z0-9]/i.test(ch) ? ch.toUpperCase() : ''
    if (c && out.length < len.value) out += c
  }
  return out
}

const inner = ref(clean(props.defaultValue))
const code = computed(() => clean(props.modelValue ?? inner.value))
const idx = ref(Math.min(code.value.length, len.value - 1))
const focused = ref(false)
const errorShown = ref(false)
const clearing = ref(false) // the wrong code fades out
const locked = ref(false) // no typing between the shake and the clearing
const left = ref(resendSeconds.value)
const announce = ref('')

const input = ref<HTMLInputElement>()
const slots = ref<HTMLDivElement>()
const ring = ref<HTMLSpanElement>()
const pill = ref<HTMLSpanElement>()
const pillInner = ref<HTMLSpanElement>()
const boxes: (HTMLSpanElement | null)[] = []
const timers: ReturnType<typeof setTimeout>[] = []
const id = useId()

// Every character remembers when it arrived, so it pops in once; pasted codes arrive one after another
const stamps = ref<number[]>([])
const delays = ref<number[]>([])
let counter = 0
watch(code, (now, before) => {
  const changed = [...now].map((c, i) => c !== before[i])
  const first = changed.indexOf(true)
  const bulk = changed.filter(Boolean).length > 1
  const s = [...stamps.value]
  const d = [...delays.value]
  changed.forEach((ch, i) => {
    if (!ch) return
    s[i] = ++counter
    d[i] = bulk ? (i - first) * 45 : 0
  })
  stamps.value = s
  delays.value = d
}, { flush: 'sync' })

// An outside change of the value (or a shorter code) keeps the active box in reach
const active = computed(() => Math.min(idx.value, code.value.length, len.value - 1))

const sepAt = computed(() => (props.separator === true ? Math.floor(len.value / 2) : typeof props.separator === 'number' ? props.separator : 0))
const hasSep = computed(() => sepAt.value > 0 && sepAt.value < len.value)
const busy = computed(() => props.status === 'verifying' || props.status === 'success')
const readOnly = computed(() => busy.value || locked.value || props.disabled)
const showError = computed(() => props.status === 'error' && errorShown.value)
// The ring shows where the next character goes: while focused, or mid-way through a code
const showRing = computed(() => !busy.value && !props.disabled && (focused.value || (code.value.length > 0 && code.value.length < len.value)))

function commit(next: string, nextIdx: number, user = true) {
  const prev = code.value
  if (props.modelValue === undefined) inner.value = next
  if (next !== prev) emit('update:modelValue', next)
  idx.value = Math.max(0, Math.min(nextIdx, next.length, len.value - 1))
  if (!user) return
  if (errorShown.value && next.length) errorShown.value = false
  if (next.length === len.value && next !== prev) emit('complete', next)
}

// The real input selects the active character, so typing replaces it and Backspace removes it
function syncSelection() {
  const el = input.value
  if (!el || document.activeElement !== el) return
  const i = Math.min(idx.value, code.value.length, len.value - 1)
  if (i < code.value.length) el.setSelectionRange(i, i + 1)
  else el.setSelectionRange(i, i)
}

function onInput(e: Event) {
  const el = e.target as HTMLInputElement
  if (readOnly.value) {
    el.value = code.value
    return
  }
  const raw = el.value
  const caretRaw = el.selectionStart ?? raw.length
  const next = clean(raw)
  // The caret counts the kept characters in front of it
  const caret = clean(raw.slice(0, caretRaw)).length
  if (next === code.value) {
    el.value = code.value
    syncSelection()
    return
  }
  commit(next, caret)
}

function onPaste(e: ClipboardEvent) {
  e.preventDefault()
  if (readOnly.value) return
  const text = clean(e.clipboardData?.getData('text') ?? '')
  if (!text) return
  // A whole code replaces everything; a part is written from the active box on
  if (text.length >= len.value) return commit(text.slice(0, len.value), len.value - 1)
  const a = active.value
  const next = (code.value.slice(0, a) + text + code.value.slice(a + text.length)).slice(0, len.value)
  commit(next, a + text.length)
}

function onKeydown(e: KeyboardEvent) {
  const last = Math.min(code.value.length, len.value - 1)
  const a = active.value
  const moves: Record<string, number> = { ArrowLeft: a - 1, ArrowRight: a + 1, Home: 0, End: last, ArrowUp: 0, ArrowDown: last }
  if (e.key in moves && !e.shiftKey && !e.metaKey) {
    e.preventDefault()
    idx.value = Math.max(0, Math.min(moves[e.key]!, last))
  }
}

/** A tap or click picks the box under the pointer – never beyond the first empty one */
function pick(x: number) {
  let i = boxes.slice(0, len.value).findIndex(b => b && x < b.getBoundingClientRect().right + 4)
  if (i < 0) i = len.value - 1
  idx.value = Math.min(i, code.value.length, len.value - 1)
  requestAnimationFrame(syncSelection)
}

// A native caret move (long press, mouse drag) snaps back to a single box
function onSelect(e: Event) {
  const el = e.target as HTMLInputElement
  const a = active.value
  const want = a < code.value.length ? [a, a + 1] : [a, a]
  if (el.selectionStart !== want[0] || el.selectionEnd !== want[1]) syncSelection()
}

function onFocus() {
  focused.value = true
  requestAnimationFrame(syncSelection)
}

/* The gliding ring and the success pill */
function placeRing() {
  const r = ring.value
  const box = boxes[active.value]
  if (!r || !box) return
  const first = !r.dataset.ready
  if (first) r.style.transition = 'none'
  r.style.width = `${box.offsetWidth}px`
  r.style.height = `${box.offsetHeight}px`
  r.style.transform = `translate(${box.offsetLeft}px, ${box.offsetTop}px)`
  if (first) {
    r.dataset.ready = '1'
    void r.offsetWidth
    r.style.transition = ''
  }
}
function layout() {
  placeRing()
  // The pill starts as wide as all the boxes and morphs down to its label
  const p = pill.value
  const s = slots.value
  if (p && s && pillInner.value) {
    const w = props.status === 'success' ? pillInner.value.offsetWidth : s.offsetWidth
    p.style.width = `${w}px`
    // A label wider than the boxes slides back inside the field instead of hanging over its edge
    const root = s.parentElement?.parentElement
    let shift = 0
    if (root && w > s.offsetWidth) {
      const box = root.getBoundingClientRect()
      const own = s.getBoundingClientRect()
      const l = own.left + own.width / 2 - w / 2
      shift = Math.min(Math.max(l, box.left), box.right - w) - l
    }
    p.style.marginLeft = shift ? `${shift}px` : ''
  }
  syncSelection()
}
onUpdated(layout)

// Phones turning, containers resizing: ring and pill follow
let ro: ResizeObserver | undefined
onMounted(() => {
  layout()
  if (props.autofocus) input.value?.focus({ preventScroll: true })
  if (slots.value) {
    ro = new ResizeObserver(() => {
      placeRing()
      if (pill.value && slots.value && props.status !== 'success') pill.value.style.width = `${slots.value.offsetWidth}px`
    })
    ro.observe(slots.value)
  }
  tickResend()
})

/* Status */
watch(() => props.status, (status, before) => {
  if (status === before) return
  if (status === 'verifying') announce.value = 'Verifying code'
  if (status === 'success') announce.value = props.successLabel
  if (status !== 'error') {
    errorShown.value = false
    return
  }
  errorShown.value = true
  announce.value = props.errorMessage || 'That code didn\'t work'
  // A calm shake, then the wrong code fades out so the next try starts fresh
  if (!reduced()) {
    slots.value?.animate(
      [{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(2px)' }, { transform: 'none' }],
      { duration: 420, easing: 'ease-out' },
    )
  }
  if (!props.clearOnError) return
  locked.value = true
  timers.push(
    setTimeout(() => (clearing.value = true), 700),
    setTimeout(() => {
      clearing.value = false
      locked.value = false
      commit('', 0, false)
    }, 980),
  )
})

/* Resend countdown */
let resendTimer: ReturnType<typeof setTimeout> | undefined
function tickResend() {
  clearTimeout(resendTimer)
  if (left.value <= 0) {
    if (props.onResend && resendSeconds.value > 0) announce.value = 'You can resend the code now'
    return
  }
  resendTimer = setTimeout(() => {
    left.value -= 1
    tickResend()
  }, 1000)
}
function resend() {
  props.onResend?.()
  left.value = resendSeconds.value
  announce.value = 'A new code is on its way'
  tickResend()
}

onBeforeUnmount(() => {
  timers.forEach(clearTimeout)
  clearTimeout(resendTimer)
  ro?.disconnect()
})

const ariaLabel = computed(() => {
  const n = len.value
  const unit = props.numeric ? (n === 1 ? 'digit' : 'digits') : n === 1 ? 'character' : 'characters'
  return `${props.label}, ${n} ${unit}`
})
const setBox = (i: number) => (el: unknown) => {
  boxes[i] = el as HTMLSpanElement | null
}
</script>

<template>
  <div
    class="otpc"
    :data-status="status"
    :data-error="showError || undefined"
    :data-align="align"
    :data-disabled="disabled || undefined"
  >
    <div class="otpc__field">
      <div
        ref="slots"
        class="otpc__slots"
        dir="ltr"
        :data-clearing="clearing || undefined"
        :style="{ '--n': len, '--sep-w': hasSep ? 'calc(var(--otpc-gap) + 8px)' : '0px' }"
      >
        <template v-for="i in len" :key="i">
          <span v-if="hasSep && i - 1 === sepAt" class="otpc__sep" />
          <span :ref="setBox(i - 1)" class="otpc__box" :data-filled="code[i - 1] ? '' : undefined" :style="{ '--i': i - 1 }">
            <span v-if="code[i - 1]" :key="stamps[i - 1]" class="otpc__char" :style="{ animationDelay: `${delays[i - 1] ?? 0}ms` }">{{ code[i - 1] }}</span>
          </span>
        </template>
        <span ref="ring" class="otpc__ring" :data-show="showRing || undefined" aria-hidden="true">
          <span class="otpc__caret" :data-show="(focused && !code[active] && !readOnly) || undefined" />
        </span>
        <span ref="pill" class="otpc__pill" aria-hidden="true">
          <span ref="pillInner" class="otpc__pill-inner">
            <svg viewBox="0 0 24 24" class="otpc__check" aria-hidden="true"><path :d="CHECK" pathLength="1" /></svg>
            <span class="otpc__pill-text" :title="successLabel">{{ successLabel }}</span>
          </span>
        </span>
        <input
          ref="input"
          class="otpc__input"
          type="text"
          :value="code"
          :inputmode="numeric ? 'numeric' : 'text'"
          :pattern="numeric ? '[0-9]*' : undefined"
          autocomplete="one-time-code"
          :autocapitalize="numeric ? 'off' : 'characters'"
          autocorrect="off"
          :spellcheck="false"
          enterkeyhint="done"
          :aria-label="ariaLabel"
          :aria-invalid="showError || undefined"
          :aria-describedby="showError ? `${id}-msg` : undefined"
          :disabled="disabled"
          :readonly="busy || locked"
          @input="onInput"
          @paste="onPaste"
          @keydown="onKeydown"
          @focus="onFocus"
          @blur="focused = false"
          @pointerup="pick($event.clientX)"
          @select="onSelect"
        >
      </div>
    </div>

    <!-- The error message slides in below and folds away once retyping starts -->
    <div class="otpc__msg" :data-show="showError || undefined">
      <div class="otpc__msg-inner">
        <p :id="`${id}-msg`" class="otpc__msg-text">
          <svg viewBox="0 0 24 24" class="otpc__alert" aria-hidden="true"><path :d="ALERT" /></svg>
          <span><slot name="error">{{ errorMessage }}</slot></span>
        </p>
      </div>
    </div>

    <div v-if="onResend" class="otpc__resend" :data-hidden="status === 'success' || undefined">
      <span class="otpc__resend-q">Didn't get a code?</span>{{ ' ' }}
      <span v-if="left > 0" key="wait" class="otpc__swap otpc__wait">Resend in&nbsp;<span class="otpc__time">{{ clock(left) }}</span></span>
      <button v-else key="go" type="button" class="otpc__swap otpc__resend-btn" :disabled="disabled || busy" @click="resend">
        Resend code
      </button>
    </div>

    <span class="otpc__live" aria-live="polite">{{ announce }}</span>
  </div>
</template>

<style>
/* Colors, size and motion as variables – override them on .otpc */
.otpc {
  --otpc-box: 40px;
  --otpc-gap: 8px;
  --otpc-card: #ffffff;
  --otpc-ink: rgba(0, 0, 0, 0.88);
  --otpc-text: rgba(0, 0, 0, 0.61);
  --otpc-muted: rgba(0, 0, 0, 0.45);
  --otpc-faint: rgba(0, 0, 0, 0.27);
  --otpc-line: rgba(0, 0, 0, 0.06);
  --otpc-fill: rgba(0, 0, 0, 0.06);
  --otpc-wash: rgba(0, 0, 0, 0.03);
  --otpc-shine: rgba(255, 255, 255, 0.82);
  --otpc-accent: rgba(0, 96, 226, 0.765);
  --otpc-focus: rgba(0, 96, 226, 0.7);
  --otpc-halo: rgba(0, 96, 226, 0.35);
  --otpc-danger: #f04438;
  --otpc-success: #1e8a4f;
  --otpc-danger-tint: color-mix(in srgb, #f04438 8%, transparent);
  --otpc-success-tint: color-mix(in srgb, #5fc88a 8%, transparent);
  /* Strokes are shadows: a 0.5px hairline plus a soft lift */
  --otpc-lift: 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --otpc-shadow: 0 0 0 0.5px var(--otpc-line), var(--otpc-lift);
  --otpc-ease: cubic-bezier(0.22, 1, 0.36, 1);
  box-sizing: border-box;
  container-type: inline-size;
  display: grid;
  justify-self: stretch; /* it sizes the boxes from its own width, so it must never shrink to fit them */
  width: 100%;
  font-size: 13px;
  line-height: 20px;
  font-weight: 400;
  color: var(--otpc-ink);
  -webkit-font-smoothing: antialiased;
}
.dark .otpc {
  --otpc-card: #1c1c1e;
  --otpc-ink: rgba(255, 255, 255, 0.9);
  --otpc-text: rgba(255, 255, 255, 0.62);
  --otpc-muted: rgba(255, 255, 255, 0.46);
  --otpc-faint: rgba(255, 255, 255, 0.3);
  --otpc-line: rgba(255, 255, 255, 0.1);
  --otpc-fill: rgba(255, 255, 255, 0.08);
  --otpc-wash: rgba(255, 255, 255, 0.03);
  --otpc-shine: rgba(255, 255, 255, 0.1);
  --otpc-accent: #4fb0fe;
  --otpc-focus: rgba(77, 141, 255, 0.8);
  --otpc-halo: rgba(77, 141, 255, 0.5);
  --otpc-danger: #ff6b5f;
  --otpc-success: #5fc88a;
  --otpc-danger-tint: color-mix(in srgb, #ff6b5f 14%, transparent);
  --otpc-success-tint: color-mix(in srgb, #7dcf9f 14%, transparent);
  --otpc-lift: 0 1px 2px 0 rgba(0, 0, 0, 0.4);
}
.otpc *, .otpc *::before, .otpc *::after { box-sizing: border-box; }
.otpc[data-align="center"] { justify-items: center; text-align: center; }
.otpc[data-disabled] { opacity: 0.55; }

.otpc__field { display: flex; min-width: 0; padding: 3px 0; }
.otpc[data-align="center"] .otpc__field { justify-content: center; }

/* The cells scale down to fit their container (phones at 320px), up to --otpc-box */
.otpc__slots {
  --size: min(var(--otpc-box), calc((100cqi - 6px - (var(--n) - 1) * var(--otpc-gap) - var(--sep-w)) / var(--n)));
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--otpc-gap);
}
.otpc__box {
  position: relative;
  display: grid;
  place-items: center;
  flex: none;
  width: var(--size);
  height: calc(var(--size) * 1.1);
  overflow: hidden;
  border-radius: calc(var(--size) * 0.2);
  background: var(--otpc-card);
  box-shadow: var(--otpc-shadow);
  font-size: min(15px, calc(var(--size) * 0.375));
  line-height: 24px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--otpc-ink);
  transition: box-shadow 220ms ease, background-color 220ms ease, color 220ms ease, transform 380ms var(--otpc-ease), opacity 260ms ease;
}
.otpc__sep { flex: none; width: 8px; height: 1px; border-radius: 1px; background: var(--otpc-faint); transition: opacity 200ms ease; }

/* Digits pop in – a small lift out of a blur, no bounce */
.otpc__char { display: block; animation: otpc-pop 280ms var(--otpc-ease) backwards; }
.otpc__slots[data-clearing] .otpc__char { animation: otpc-out 240ms ease both; animation-delay: calc((var(--n) - var(--i)) * 22ms) !important; }

/* One blue outline glides from cell to cell; its thin caret blinks softly in an empty cell */
.otpc__ring {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  border-radius: calc(var(--size) * 0.2);
  box-shadow: 0 0 0 0.5px var(--otpc-accent), 0 0 0 2px var(--otpc-halo);
  opacity: 0;
  pointer-events: none;
  transition: transform 260ms var(--otpc-ease), width 260ms var(--otpc-ease), opacity 180ms ease, box-shadow 220ms ease;
}
.otpc__ring[data-show] { opacity: 1; }
.otpc__caret { width: 1px; height: 18px; max-height: 42%; border-radius: 1px; background: var(--otpc-accent); opacity: 0; }
.otpc__caret[data-show] { animation: otpc-blink 1.1s ease-in-out infinite; }

/* The real input lies over the cells, invisible – it takes taps, keys, paste and SMS autofill */
.otpc__input {
  position: absolute;
  inset: 0;
  z-index: 2;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: transparent;
  -webkit-text-fill-color: transparent;
  caret-color: transparent;
  font-size: 16px; /* iOS doesn't zoom into inputs of 16px and up */
  letter-spacing: -1em;
  cursor: text;
  appearance: none;
}
.otpc__input::selection { background: transparent; }
.otpc__input:-webkit-autofill { -webkit-box-shadow: 0 0 0 100px transparent inset; transition: background-color 9999s; }
.otpc__input[readonly], .otpc__input:disabled { cursor: default; }

/* Verifying: the digits turn gray and a lighter band passes over the cells, one after another */
.otpc__box::after {
  content: "";
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 20%, var(--otpc-shine) 50%, transparent 80%);
  transform: translateX(-120%);
  opacity: 0;
  pointer-events: none;
}
.otpc[data-status="verifying"] .otpc__box::after { opacity: 1; animation: otpc-shimmer 1.3s ease-in-out infinite; animation-delay: calc(var(--i) * 70ms); }
.otpc[data-status="verifying"] .otpc__box { background: var(--otpc-wash); box-shadow: 0 0 0 0.5px var(--otpc-line); color: var(--otpc-text); }

/* Error: no red strokes – the cells get a faint red fill and the digits turn red */
.otpc[data-error] .otpc__box { background: var(--otpc-danger-tint); color: var(--otpc-danger); }

/* Success: the cells slide together and fade while one frame morphs into the "Verified" chip */
.otpc__pill {
  position: absolute;
  top: 50%;
  left: 50%;
  z-index: 1;
  display: grid;
  place-items: center;
  height: calc(var(--size) * 1.1);
  overflow: hidden;
  border-radius: calc(var(--size) * 0.2);
  background: var(--otpc-card);
  box-shadow: var(--otpc-shadow);
  opacity: 0;
  transform: translate(-50%, -50%);
  pointer-events: none;
  transition: width 300ms var(--otpc-ease), background-color 300ms ease, opacity 160ms ease 140ms;
}
.otpc__pill-inner {
  display: inline-flex;
  max-width: 100cqi; /* a long label shortens instead of leaving the field */
  align-items: center;
  gap: 6px;
  padding: 0 14px 0 12px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  white-space: nowrap;
  color: var(--otpc-ink);
  opacity: 0;
  transition: opacity 160ms ease;
}
.otpc__pill-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.otpc__check { width: 16px; height: 16px; flex: none; fill: none; stroke: var(--otpc-success); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.otpc__check path { stroke-dasharray: 1; stroke-dashoffset: 1; transition: stroke-dashoffset 120ms ease; }
.otpc[data-status="success"] .otpc__box {
  transform: translateX(calc(((var(--n) - 1) / 2 - var(--i)) * (var(--size) + var(--otpc-gap)))) scale(0.7);
  opacity: 0;
  transition: transform 340ms var(--otpc-ease), opacity 220ms ease 120ms;
}
.otpc[data-status="success"] .otpc__sep { opacity: 0; }
.otpc[data-status="success"] .otpc__pill {
  background: var(--otpc-success-tint);
  opacity: 1;
  transition: width 460ms var(--otpc-ease) 220ms, background-color 300ms ease 300ms, opacity 160ms ease 120ms;
}
.otpc[data-status="success"] .otpc__pill-inner { opacity: 1; transition: opacity 240ms ease 460ms; }
.otpc[data-status="success"] .otpc__check path { stroke-dashoffset: 0; transition: stroke-dashoffset 380ms var(--otpc-ease) 560ms; }

/* The error message grows in below, then folds away */
.otpc__msg { display: grid; grid-template-rows: 0fr; width: 100%; transition: grid-template-rows 300ms var(--otpc-ease); }
.otpc__msg[data-show] { grid-template-rows: 1fr; }
.otpc__msg-inner { min-height: 0; overflow: hidden; }
.otpc__msg-text {
  margin: 0;
  overflow-wrap: anywhere;
  padding-top: 8px;
  font-size: 12px;
  line-height: 16px;
  text-wrap: balance;
  color: var(--otpc-text);
  opacity: 0;
  transform: translateY(-4px);
  transition: opacity 200ms ease, transform 300ms var(--otpc-ease);
}
.otpc__msg[data-show] .otpc__msg-text { opacity: 1; transform: none; transition-delay: 60ms; }
/* The icon sits inline, so a wrapped message stays centered with it */
.otpc__alert { display: inline-block; width: 14px; height: 14px; margin-right: 6px; vertical-align: -3px; fill: none; stroke: var(--otpc-danger); stroke-width: 1.7; stroke-linecap: round; }

/* Resend: a countdown that turns into a tab-style button */
.otpc__resend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-height: 28px;
  margin-top: 12px;
  font-size: 12px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  color: var(--otpc-muted);
  transition: opacity 220ms ease;
}
.otpc[data-align="center"] .otpc__resend { justify-content: center; }
.otpc__resend[data-hidden] { opacity: 0; visibility: hidden; transition: opacity 220ms ease, visibility 0s 220ms; }
.otpc__swap { display: inline-block; animation: otpc-in 260ms var(--otpc-ease) backwards; }
.otpc__wait { color: var(--otpc-text); }
.otpc__time { display: inline-block; min-width: 3.4ch; text-align: left; color: var(--otpc-ink); }
.otpc__resend-btn {
  position: relative;
  margin: 0;
  padding: 4px 10px;
  border: 0;
  border-radius: 6px;
  background: none;
  box-shadow: inset 0 0 0 0.5px var(--otpc-line);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--otpc-text);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.otpc__resend-btn:hover { background: var(--otpc-wash); color: var(--otpc-ink); }
.otpc__resend-btn:active { background: var(--otpc-fill); }
.otpc__resend-btn:focus-visible { outline: 2px solid var(--otpc-focus); outline-offset: 2px; }
.otpc__resend-btn:disabled { color: var(--otpc-faint); background: none; cursor: default; }
.otpc__live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

@keyframes otpc-pop { from { opacity: 0; transform: translateY(4px) scale(0.7); filter: blur(3px); } to { opacity: 1; transform: none; filter: none; } }
@keyframes otpc-out { to { opacity: 0; transform: translateY(-4px) scale(0.8); filter: blur(2px); } }
@keyframes otpc-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
@keyframes otpc-shimmer { 0% { transform: translateX(-120%); } 55%, 100% { transform: translateX(120%); } }
@keyframes otpc-in { from { opacity: 0; transform: translateY(3px); filter: blur(2px); } to { opacity: 1; transform: none; filter: none; } }

/* Narrow containers (phones): tighter gaps, the question before "Resend" drops first */
@container (max-width: 340px) {
  .otpc__slots { --otpc-gap: 6px; }
  .otpc__sep { width: 6px; }
}
@container (max-width: 250px) {
  .otpc__resend-q { display: none; }
}
@media (hover: none) and (pointer: coarse) {
  .otpc__resend-btn { padding: 7px 12px; }
}
@media (prefers-reduced-motion: reduce) {
  .otpc *, .otpc *::before, .otpc *::after { animation: none !important; transition: none !important; }
  .otpc__caret[data-show] { opacity: 1; }
}
</style>
