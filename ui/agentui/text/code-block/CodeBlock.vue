<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { copyText, languageName, resolveLanguage, tokenize, toLines } from './highlight'

export interface CodeBlockProps {
  /** The code – copied exactly as given */
  code: string
  /** ts, tsx, js, jsx, json, bash, sh, python … – colors the code when known, otherwise plain text */
  language?: string
  /** Shown in the header, e.g. "agent.config.ts" – without it the header names the language */
  filename?: string
  /** Numbers in front of every line, they stay in place while the code scrolls sideways */
  showLineNumbers?: boolean
  /** Lines to mark, counted from 1 – e.g. [3, 4, 5] */
  highlightLines?: number[]
  /** Long lines wrap instead of scrolling sideways */
  wrap?: boolean
  /** After this height the code scrolls inside, e.g. 320 or "40vh" */
  maxHeight?: number | string
  /** The copy button in the header */
  copyable?: boolean
}

const props = withDefaults(defineProps<CodeBlockProps>(), { showLineNumbers: false, wrap: false, copyable: true })
const emit = defineEmits<{ copy: [code: string] }>()

const source = computed(() => (typeof props.code === 'string' ? props.code : props.code == null ? '' : String(props.code)))
// One trailing newline is how files end – it shouldn't show as an empty last line
const shown = computed(() => source.value.replace(/\r\n?/g, '\n').replace(/\n$/, ''))
const lines = computed(() => toLines(tokenize(shown.value, resolveLanguage(props.language))))
const marked = computed(() => new Set(Array.isArray(props.highlightLines) ? props.highlightLines : []))
const label = computed(() => props.filename || languageName(props.language))
const header = computed(() => !!label.value || props.copyable)
const digits = computed(() => String(lines.value.length).length)
const maxH = computed(() => (props.maxHeight == null ? undefined : typeof props.maxHeight === 'number' ? `${props.maxHeight}px` : props.maxHeight))

// A scrolling block is reachable by Tab, so keyboard users can scroll it with the arrow keys
const scroller = ref<HTMLElement>()
const scrolls = ref(false)
let ro: ResizeObserver | undefined
function check() {
  const el = scroller.value
  if (el) scrolls.value = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1
}
onMounted(() => {
  const el = scroller.value
  if (!el) return
  check()
  ro = new ResizeObserver(check)
  ro.observe(el)
  if (el.firstElementChild) ro.observe(el.firstElementChild)
})
watch([shown, () => props.wrap, () => props.maxHeight, () => props.showLineNumbers], () => requestAnimationFrame(check), { flush: 'post' })

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copy() {
  const text = source.value
  if (!(await copyText(text))) return
  copied.value = true
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = false), 1400)
  emit('copy', text)
}
onBeforeUnmount(() => {
  ro?.disconnect()
  clearTimeout(copiedTimer)
})
</script>

<template>
  <figure
    class="cdb"
    :data-wrap="wrap || undefined"
    :data-numbers="showLineNumbers || undefined"
    :style="{ '--cdb-digits': digits }"
  >
    <figcaption v-if="header" class="cdb-head">
      <span class="cdb-label" dir="auto" :title="label || undefined">{{ label }}</span>
      <button
        v-if="copyable"
        type="button"
        class="cdb-copy"
        :data-copied="copied || undefined"
        :aria-label="copied ? 'Copied' : 'Copy code'"
        :title="copied ? 'Copied' : 'Copy code'"
        @click="copy"
      >
        <svg class="cdb-copy-icon" viewBox="0 0 16 16" aria-hidden="true">
          <rect x="5.5" y="5.5" width="8.5" height="8.5" rx="2" />
          <path d="M10.5 3.75v-.25A1.5 1.5 0 0 0 9 2H3.5A1.5 1.5 0 0 0 2 3.5V9a1.5 1.5 0 0 0 1.5 1.5h.25" />
        </svg>
        <svg class="cdb-copy-done" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 8.4 6.6 11.3 12.5 4.9" />
        </svg>
      </button>
    </figcaption>
    <!-- Screen readers hear the copy – the button's new name alone isn't announced -->
    <span v-if="copyable" class="cdb-sr" role="status">{{ copied ? 'Copied' : '' }}</span>
    <div
      ref="scroller"
      class="cdb-scroll"
      :style="maxH ? { maxHeight: maxH } : undefined"
      :tabindex="scrolls ? 0 : undefined"
      :role="scrolls ? 'region' : undefined"
      :aria-label="scrolls ? `${label || 'Code'}, code` : undefined"
    >
      <!-- Whitespace inside <pre> is kept, so the lines stay on one source line -->
      <pre class="cdb-pre" dir="ltr"><code class="cdb-code"><span v-for="(line, i) in lines" :key="i" class="cdb-line" :data-marked="marked.has(i + 1) || undefined"><span v-if="showLineNumbers" class="cdb-ln" aria-hidden="true">{{ i + 1 }}</span><span class="cdb-text"><template v-for="([kind, text], j) in line" :key="j"><span v-if="kind" :class="`cdb-t-${kind}`">{{ text }}</span><template v-else>{{ text }}</template></template></span></span></code></pre>
    </div>
  </figure>
</template>

<style>
.cdb {
  --cdb-bg: #fafafa;
  --cdb-line: rgba(0, 0, 0, 0.06);
  --cdb-ink: rgba(0, 0, 0, 0.88);
  --cdb-muted: rgba(0, 0, 0, 0.45);
  --cdb-faint: rgba(0, 0, 0, 0.27);
  --cdb-icon: rgba(0, 0, 0, 0.447);
  --cdb-wash: rgba(0, 0, 0, 0.04);
  --cdb-mark: rgba(0, 96, 226, 0.06);
  --cdb-mark-edge: rgba(0, 96, 226, 0.5);
  --cdb-focus: rgba(0, 96, 226, 0.7);
  --cdb-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --cdb-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace;
  --cdb-scrollbar: rgba(0, 0, 0, 0.16);
  --cdb-com: rgba(0, 0, 0, 0.42);
  --cdb-str: #0b8576;
  --cdb-kw: #8a35d6;
  --cdb-num: #b25e00;
  --cdb-lit: #b25e00;
  --cdb-fn: #1f63c9;
  --cdb-key: rgba(0, 0, 0, 0.88);
  --cdb-var: #1f63c9;

  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  margin: 0;
  overflow: hidden;
  border-radius: 10px;
  background: var(--cdb-bg);
  box-shadow: 0 0 0 0.5px var(--cdb-line);
  color: var(--cdb-ink);
  font-size: 13px;
  line-height: 20px;
  -webkit-font-smoothing: antialiased;
}
.dark .cdb {
  --cdb-bg: #1c1c1e;
  --cdb-line: rgba(255, 255, 255, 0.08);
  --cdb-ink: rgba(255, 255, 255, 0.9);
  --cdb-muted: rgba(255, 255, 255, 0.46);
  --cdb-faint: rgba(255, 255, 255, 0.28);
  --cdb-icon: rgba(255, 255, 255, 0.5);
  --cdb-wash: rgba(255, 255, 255, 0.06);
  --cdb-mark: rgba(77, 141, 255, 0.1);
  --cdb-mark-edge: rgba(77, 141, 255, 0.6);
  --cdb-focus: rgba(77, 141, 255, 0.8);
  --cdb-scrollbar: rgba(255, 255, 255, 0.18);
  --cdb-com: rgba(255, 255, 255, 0.38);
  --cdb-str: #4fc3b4;
  --cdb-kw: #cfaef5;
  --cdb-num: #f2a15c;
  --cdb-lit: #f2a15c;
  --cdb-fn: #7cb4ff;
  --cdb-key: rgba(255, 255, 255, 0.9);
  --cdb-var: #7cb4ff;
}
.cdb *, .cdb *::before, .cdb *::after { box-sizing: border-box; }

/* 36px high, the copy button as far from the right edge as from the top */
.cdb-head {
  position: relative;
  display: flex;
  flex: none;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 6px 0 14px;
  box-shadow: inset 0 -0.5px 0 var(--cdb-line);
}
.cdb-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--cdb-muted);
  white-space: nowrap;
  text-overflow: ellipsis;
}
.cdb-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.cdb-copy {
  all: unset;
  position: relative;
  display: grid;
  flex: none;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  color: var(--cdb-icon);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: background-color 140ms ease, color 140ms ease;
}
.cdb-copy svg {
  position: absolute;
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: opacity 200ms ease, transform 320ms var(--cdb-ease), filter 200ms ease;
}
.cdb-copy-icon rect { fill: currentColor; stroke: none; }
.cdb-copy .cdb-copy-done { opacity: 0; transform: scale(0.6); filter: blur(2px); stroke-width: 1.7; }
.cdb-copy[data-copied] { color: var(--cdb-ink); }
.cdb-copy[data-copied] .cdb-copy-icon { opacity: 0; transform: scale(0.6); filter: blur(2px); }
.cdb-copy[data-copied] .cdb-copy-done { opacity: 1; transform: none; filter: none; }
.cdb-copy:focus-visible { outline: 2px solid var(--cdb-focus); outline-offset: 2px; }
@media (hover: hover) {
  .cdb-copy:hover { background: var(--cdb-wash); color: var(--cdb-ink); }
}

.cdb-scroll {
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
  scrollbar-color: var(--cdb-scrollbar) transparent;
}
.cdb-scroll:focus-visible { outline: 2px solid var(--cdb-focus); outline-offset: -2px; }
.cdb-pre {
  margin: 0;
  padding: 10px 0;
  font-family: var(--cdb-mono);
  font-size: 12px;
  line-height: 20px;
  color: var(--cdb-ink);
  tab-size: 2;
  text-align: left;
  background: none;
}
.cdb-code { display: block; width: max-content; min-width: 100%; padding: 0; background: none; font: inherit; }
.cdb[data-wrap] .cdb-code { width: auto; }

.cdb-line { display: flex; min-height: 20px; padding: 0 14px; }
.cdb-text { flex: 1 0 auto; white-space: pre; }
.cdb[data-wrap] .cdb-text { flex: 1 1 auto; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.cdb-line[data-marked] { background: var(--cdb-mark); box-shadow: inset 2px 0 0 var(--cdb-mark-edge); }

/* Line numbers stay in place while long lines scroll sideways */
.cdb[data-numbers] .cdb-line { padding-left: 0; }
.cdb-ln {
  position: sticky;
  left: 0;
  z-index: 1;
  flex: none;
  min-width: calc(var(--cdb-digits, 2) * 1ch + 30px);
  padding: 0 14px 0 16px;
  background: var(--cdb-bg);
  color: var(--cdb-faint);
  text-align: right;
  font-variant-numeric: tabular-nums;
  -webkit-user-select: none;
  user-select: none;
}
.cdb-line[data-marked] .cdb-ln {
  background: linear-gradient(var(--cdb-mark), var(--cdb-mark)), var(--cdb-bg);
  box-shadow: inset 2px 0 0 var(--cdb-mark-edge);
  color: var(--cdb-muted);
}

.cdb-t-com { color: var(--cdb-com); }
.cdb-t-str { color: var(--cdb-str); }
.cdb-t-kw { color: var(--cdb-kw); }
.cdb-t-num { color: var(--cdb-num); }
.cdb-t-lit { color: var(--cdb-lit); }
.cdb-t-fn { color: var(--cdb-fn); }
.cdb-t-key { color: var(--cdb-key); }
.cdb-t-var { color: var(--cdb-var); }

@media (pointer: coarse) {
  .cdb-copy::after { content: ""; position: absolute; inset: -6px; }
}
@media (prefers-reduced-motion: reduce) {
  .cdb-copy, .cdb-copy svg { transition: none; }
}
</style>
