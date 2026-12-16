<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { copyText, tokenize, toText } from './tool-call'

const props = defineProps<{ label: string, value: unknown, cap: number }>()

// Open, a very long block stops at a few screens and scrolls inside
const OPEN_MAX = 640

const parsed = computed(() => toText(props.value))
const tokens = computed(() => (parsed.value.json ? tokenize(parsed.value.text) : [{ text: parsed.value.text }]))

const pre = ref<HTMLPreElement>()
const full = ref(false)
const height = ref(0)
const capped = computed(() => height.value > props.cap + 24)

let ro: ResizeObserver | undefined
onMounted(() => {
  const el = pre.value
  const inner = el?.firstElementChild
  if (!el || !inner) return
  const measure = () => (height.value = el.scrollHeight)
  measure()
  ro = new ResizeObserver(measure)
  ro.observe(inner)
})
onBeforeUnmount(() => ro?.disconnect())

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
watch(copied, (on) => {
  clearTimeout(copiedTimer)
  if (on) copiedTimer = setTimeout(() => (copied.value = false), 1400)
})
async function copy() {
  if (await copyText(parsed.value.text)) copied.value = true
}
</script>

<template>
  <div class="tcc__section">
    <div class="tcc__section-head">
      <span class="tcc__label">{{ label }}</span>
      <button
        type="button"
        class="tcc__copy"
        :data-copied="copied || undefined"
        :aria-label="copied ? 'Copied' : `Copy ${label.toLowerCase()}`"
        :title="copied ? 'Copied' : `Copy ${label.toLowerCase()}`"
        @click="copy"
      >
        <svg class="tcc__copy-icon" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2" />
          <path d="M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25" />
        </svg>
        <svg class="tcc__copy-done" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 8.4 6.6 11.3 12.5 4.9" pathLength="1" />
        </svg>
      </button>
    </div>
    <pre
      ref="pre"
      class="tcc__code"
      :data-capped="(capped && !full) || undefined"
      :data-scroll="(capped && full && height > OPEN_MAX) || undefined"
      :style="capped ? { maxHeight: `${full ? Math.min(height, OPEN_MAX) : cap}px` } : undefined"
    ><code><template v-for="(t, i) in tokens" :key="i"><span v-if="t.kind" :class="`tcc__t-${t.kind}`">{{ t.text }}</span><template v-else>{{ t.text }}</template></template></code></pre>
    <button v-if="capped" type="button" class="tcc__more" :aria-expanded="full" @click="full = !full">
      {{ full ? 'Show less' : 'Show all' }}
    </button>
  </div>
</template>

<style>
.tcc__section { display: grid; gap: 6px; min-width: 0; }
.tcc__section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 28px;
}
/* Tiny uppercase labels: "ARGUMENTS", "RESULT" */
.tcc__label {
  color: var(--tcc-muted);
  font-size: 10px;
  line-height: 16px;
  font-weight: 500;
  letter-spacing: 0.5px;
  text-transform: uppercase;
}
.tcc__pending { margin: 0; color: var(--tcc-muted); font-size: 12px; line-height: 16px; }

/* Copy: a small white icon button with the card's hairline */
.tcc__copy {
  all: unset;
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: var(--tcc-card);
  box-shadow: var(--tcc-shadow);
  color: var(--tcc-icon);
  cursor: pointer;
  transition: background-color 160ms ease, color 160ms ease;
}
.tcc__copy svg {
  position: absolute;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: opacity 200ms ease, transform 320ms var(--tcc-ease), filter 200ms ease;
}
.tcc__copy-icon rect { fill: currentColor; stroke: none; }
.tcc__copy-done { opacity: 0; transform: scale(0.6); filter: blur(2px); stroke-width: 1.7; }
.tcc__copy[data-copied] { color: var(--tcc-accent); }
.tcc__copy[data-copied] .tcc__copy-icon { opacity: 0; transform: scale(0.6); filter: blur(2px); }
.tcc__copy[data-copied] .tcc__copy-done { opacity: 1; transform: none; filter: none; }

/* Code: a faint panel with a 0.5px frame; wraps instead of scrolling sideways, capped blocks fade out */
.tcc__code {
  position: relative;
  margin: 0;
  padding: 10px 12px;
  overflow: hidden;
  border-radius: 8px;
  background: var(--tcc-code);
  box-shadow: inset 0 0 0 0.5px var(--tcc-line);
  color: var(--tcc-muted);
  font-family: var(--tcc-mono);
  font-size: 12px;
  line-height: 20px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  tab-size: 2;
  transition: max-height 420ms var(--tcc-ease);
}
.tcc__code code { display: block; font: inherit; }
.tcc__code::after {
  content: "";
  position: absolute;
  left: 0.5px;
  right: 0.5px;
  bottom: 0.5px;
  height: 56px;
  border-radius: 0 0 7.5px 7.5px;
  background: linear-gradient(to bottom, transparent, var(--tcc-code));
  opacity: 0;
  transition: opacity 240ms ease;
  pointer-events: none;
}
.tcc__code[data-capped]::after { opacity: 1; }
.tcc__code[data-scroll] { overflow-y: auto; overscroll-behavior: contain; }
.tcc__t-key { color: var(--tcc-key); }
.tcc__t-str { color: var(--tcc-str); }
.tcc__t-num { color: var(--tcc-num); }
.tcc__t-lit { color: var(--tcc-lit); }

.tcc__more {
  all: unset;
  justify-self: start;
  padding: 2px 4px;
  margin-left: -4px;
  border-radius: 6px;
  color: var(--tcc-text);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  cursor: pointer;
  transition: color 160ms ease;
}
</style>
