<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import OtpInput, { type OtpStatus } from './OtpInput.vue'

const CODE = '482913'
const code = ref('')
const status = ref<OtpStatus>('idle')
const tries = ref(3)

const message = computed(() => (tries.value > 0
  ? `That code didn't work. ${tries.value} ${tries.value === 1 ? 'try' : 'tries'} left.`
  : 'That code didn\'t work. Request a new code.'))

const timers: ReturnType<typeof setTimeout>[] = []
const later = (ms: number, fn: () => void) => timers.push(setTimeout(fn, ms))

function check(value: string) {
  status.value = 'verifying'
  later(1050, () => {
    if (value === CODE) {
      status.value = 'success'
      // Starts over after a moment, so the demo can be played again
      later(3200, () => {
        code.value = ''
        tries.value = 3
        status.value = 'idle'
      })
    }
    else {
      tries.value = Math.max(0, tries.value - 1)
      status.value = 'error'
    }
  })
}
function onComplete(value: string) {
  later(250, () => check(value))
}
function onChange(value: string) {
  code.value = value
  if (status.value === 'error' && value) status.value = 'idle'
}
function onResend() {
  tries.value = 3
}

// Plays a wrong try and then the right code, unless someone gets there first
let touched = false
function type(text: string, then?: () => void) {
  ;[...text].forEach((_, i) => later(150 * (i + 1), () => {
    if (touched) return
    onChange(text.slice(0, i + 1))
    if (i === text.length - 1) onComplete(text)
  }))
  if (then) later(150 * text.length, then)
}
function stop() {
  touched = true
}
onMounted(() => later(550, () => type('481973', () => later(2650, () => !touched && type(CODE)))))
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <!-- A minimum height with centring, so the card grows both ways when the error line opens -->
  <div class="grid min-h-[385px] w-full place-content-center px-6" style="grid-template-columns: minmax(0, 400px)">
    <div class="otpd" @pointerdown="stop" @keydown="stop">
      <div class="otpd__body">
        <span class="otpd__icon"><UIcon name="i-lucide-mail" class="size-4" /></span>
        <h3 class="otpd__title">
          Check your email
        </h3>
        <p class="otpd__text">
          We sent a code to <strong>maya@acme.com</strong>
        </p>
        <OtpInput
          class="otpd__otp"
          :model-value="code"
          :status="status"
          :error-message="message"
          separator
          align="center"
          :on-resend="onResend"
          @update:model-value="onChange"
          @complete="onComplete"
        />
      </div>
      <p class="otpd__hint">
        Demo code: <span>482 913</span>
      </p>
    </div>
  </div>
</template>

<style>
.otpd {
  --otpd-card: #ffffff;
  --otpd-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.06), 0 1px 1px -1px rgba(0, 0, 0, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  --otpd-strong: #000000;
  --otpd-ink: rgba(0, 0, 0, 0.88);
  --otpd-text: rgba(0, 0, 0, 0.61);
  --otpd-muted: rgba(0, 0, 0, 0.45);
  --otpd-icon: rgba(0, 0, 0, 0.447);
  --otpd-line: rgba(0, 0, 0, 0.06);
  border-radius: 10px;
  background: var(--otpd-card);
  box-shadow: var(--otpd-shadow);
  text-align: center;
  -webkit-font-smoothing: antialiased;
}
.dark .otpd {
  --otpd-card: #1c1c1e;
  --otpd-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.1), 0 1px 2px 0 rgba(0, 0, 0, 0.4);
  --otpd-strong: #ffffff;
  --otpd-ink: rgba(255, 255, 255, 0.9);
  --otpd-text: rgba(255, 255, 255, 0.62);
  --otpd-muted: rgba(255, 255, 255, 0.46);
  --otpd-icon: rgba(255, 255, 255, 0.5);
  --otpd-line: rgba(255, 255, 255, 0.08);
}
.otpd__body { display: grid; justify-items: center; padding: 28px 24px 20px; }
.otpd__icon { display: grid; place-items: center; width: 36px; height: 36px; margin-bottom: 12px; border-radius: 8px; background: var(--otpd-card); box-shadow: var(--otpd-shadow); color: var(--otpd-icon); }
.otpd__title { margin: 0; font-size: 15px; line-height: 24px; font-weight: 500; color: var(--otpd-strong); }
.otpd__text { margin: 2px 0 20px; font-size: 13px; line-height: 20px; color: var(--otpd-text); }
.otpd__text strong { font-weight: 500; color: var(--otpd-ink); }
.otpd__hint { margin: 0; padding: 10px 16px; border-top: 1px solid var(--otpd-line); font-size: 12px; line-height: 16px; color: var(--otpd-muted); }
.otpd__hint span { color: var(--otpd-ink); font-variant-numeric: tabular-nums; }
</style>
