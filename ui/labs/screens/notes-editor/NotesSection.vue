<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import type { NoteSection } from './data'
import { scaleOf } from '../../effects/space'
import { calm, linesOf, middle, PACE, wipe, type Box, type Point } from './veil'

const props = defineProps<{
  section: NoteSection
  /** Covered with ink: private and not opened by the reader of this screen */
  veiled?: boolean
  /** Private, but shown for now */
  shown?: boolean
  /** Shown on the ink, with a button that lifts it */
  note?: string
  openLabel?: string
  /** Sends the given lines up in smoke, starting nearest to the point */
  smoke: (lines: Box[], from: Point) => void
  /** Where the last press that changes the veil landed, in client coordinates */
  from: () => Point | undefined
}>()

const emit = defineEmits<{
  heading: [text: string]
  body: [html: string]
  lock: [origin: Point]
  open: [origin: Point]
  remove: []
}>()

const id = useId()
const wrap = useTemplateRef<HTMLElement>('wrap')
const body = useTemplateRef<HTMLElement>('body')
// The browser owns the text while it is edited; Vue only writes the first version
const first = { heading: props.section.heading, html: props.section.html }

const gone = ref(!!props.veiled)
const bars = ref<(Box & { wait: number })[]>([])
const blank = ref(!props.section.html.replace(/<[^>]*>/g, '').trim())

let stop: (() => void) | undefined
let sizes: ResizeObserver | undefined

function strokes(from?: Point) {
  const el = wrap.value
  if (!el || !body.value) return []
  const host = el.getBoundingClientRect()
  const k = scaleOf(el)
  return linesOf(body.value).map((l) => {
    const away = from ? Math.hypot(l.x + l.w / 2 - from.x, l.y + l.h / 2 - from.y) / k : 0
    return { x: (l.x - host.left) / k, y: (l.y - host.top) / k, w: l.w / k, h: l.h / k, wait: from ? 620 + away * PACE : 0 }
  })
}

onMounted(() => {
  if (props.veiled) bars.value = strokes()
  sizes = new ResizeObserver(() => {
    if (props.veiled && gone.value) bars.value = strokes().map((b, i) => ({ ...b, wait: bars.value[i]?.wait ?? 0 }))
  })
  if (body.value) sizes.observe(body.value)
})
onBeforeUnmount(() => {
  stop?.()
  sizes?.disconnect()
})

watch(() => props.veiled, (veiled) => {
  const el = body.value
  if (!el) return
  stop?.()
  const still = calm()
  const from = props.from() ?? middle(el)
  if (veiled) {
    if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    bars.value = strokes(still ? undefined : from)
    if (still) {
      gone.value = true
      return
    }
    props.smoke(linesOf(el), from)
    stop = wipe(el, from, false, () => (gone.value = true))
    return
  }
  gone.value = false
  if (still) bars.value = []
  else {
    stop = wipe(el, from, true, () => (bars.value = []))
  }
})

function onInput() {
  const el = body.value
  if (!el) return
  blank.value = !el.textContent?.trim() && !el.querySelector('li')
  // An emptied field loses its paragraph, and with it the spacing
  if (!el.firstElementChild) document.execCommand('formatBlock', false, 'p')
  emit('body', el.innerHTML.replace(/ data-asked=""| style=""/g, ''))
}

function paste(e: ClipboardEvent) {
  e.preventDefault()
  document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '')
}

const head = useTemplateRef<HTMLElement>('head')
function onHeadKey(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    e.preventDefault()
    if (!props.veiled) focus()
  }
  if (e.key === 'Backspace' && !head.value?.textContent && blank.value) {
    e.preventDefault()
    emit('remove')
  }
}

function focus() {
  body.value?.focus()
}
async function focusHead() {
  await nextTick()
  head.value?.focus()
}
defineExpose({ focus, focusHead, el: wrap })

const at = (e: MouseEvent) => middle(e.currentTarget as HTMLElement)
</script>

<template>
  <section :id="`note-${section.id}`" class="nes" :aria-labelledby="first.heading ? `${id}-head` : undefined">
    <div v-if="first.heading || section.id.startsWith('new-')" class="nes-top flex items-start gap-3">
      <h2
        :id="`${id}-head`"
        ref="head"
        class="nes-head min-w-0 flex-1"
        contenteditable="plaintext-only"
        role="textbox"
        aria-label="Section heading"
        data-empty="Section heading"
        spellcheck="false"
        @input="emit('heading', head?.textContent ?? '')"
        @keydown="onHeadKey"
        v-text="first.heading"
      />
      <button v-if="shown" type="button" class="nes-lock mt-px h-8 shrink-0 cursor-pointer rounded-full px-2.5 text-[13px]/5 font-medium" @click="emit('open', at($event))">
        Cover
      </button>
      <button
        type="button"
        class="nes-lock mt-px inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 text-[13px]/5 font-medium"
        :aria-pressed="!!section.private"
        :title="section.private ? 'Include this section again' : 'Keep this section from readers'"
        @click="emit('lock', at($event))"
      >
        <UIcon :name="section.private ? 'i-lucide-lock' : 'i-lucide-lock-open'" class="size-3.5" aria-hidden="true" />
        {{ section.private ? 'Private' : 'Make private' }}
      </button>
    </div>

    <div ref="wrap" class="relative">
      <div
        ref="body"
        class="nes-body"
        :class="gone && 'invisible'"
        :contenteditable="!veiled"
        :inert="veiled || undefined"
        :aria-hidden="veiled || undefined"
        role="textbox"
        aria-multiline="true"
        :aria-label="first.heading ? `Text of ${section.heading}` : 'Text'"
        :data-blank="blank || undefined"
        spellcheck="false"
        @input="onInput"
        @paste="paste"
        v-html="first.html"
      />
      <svg class="absolute size-0" aria-hidden="true">
        <filter :id="`${id}-brush`" x="-4%" y="-10%" width="108%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02 0.075" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="8" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div class="nes-bars pointer-events-none absolute inset-0" :data-on="veiled || undefined" :style="{ filter: `url(#${id}-brush)` }" aria-hidden="true">
        <i v-for="(b, i) in bars" :key="i" :style="{ 'left': `${b.x - 3}px`, 'top': `${b.y}px`, 'width': `${b.w + 6}px`, 'height': `${b.h}px`, '--nes-wait': `${b.wait}ms` }" />
      </div>
      <div v-if="veiled && note" class="nes-note absolute inset-0 grid place-items-center">
        <p class="flex items-center gap-2.5 rounded-full bg-default py-1.5 pr-1.5 pl-3.5 text-[13px]/5 text-default">
          {{ note }}
          <button type="button" class="nes-open h-7 cursor-pointer rounded-full px-3 font-medium text-highlighted" @click="emit('open', at($event))">
            {{ openLabel ?? 'Show to me' }}
          </button>
        </p>
      </div>
    </div>
  </section>
</template>

<style>
.nes + .nes {
  margin-top: 28px;
}

.nes-head {
  font: 600 23px/32px var(--ned-serif);
  letter-spacing: -0.01em;
  color: var(--ui-text-highlighted);
  outline: none;
  text-wrap: balance;
}

.nes-head:empty::before {
  content: attr(data-empty);
  color: var(--ui-text-dimmed);
}

.nes-top {
  margin-bottom: 6px;
}

.nes-body {
  font: 17.5px/28px var(--ned-serif);
  color: var(--ui-text);
  outline: none;
  overflow-wrap: break-word;
}

.nes-body[data-blank]::before {
  content: 'Write something';
  position: absolute;
  color: var(--ui-text-dimmed);
  pointer-events: none;
}

.nes-body > * + * {
  margin-top: 14px;
}

.nes-body ul {
  padding-left: 22px;
  list-style: disc;
}

.nes-body li {
  padding-left: 4px;
}

.nes-body li::marker {
  color: var(--ned-wet);
}

.nes-body li + li {
  margin-top: 4px;
}

.nes-body blockquote {
  padding: 4px 32px;
  font-size: 21px;
  line-height: 31px;
  font-style: italic;
  color: var(--ui-text-highlighted);
}

.nes-body a {
  text-decoration: underline;
  text-underline-offset: 3px;
}

.nes-body [data-asked] {
  border-radius: 4px;
  background: color-mix(in oklab, var(--ned-ink) 13%, transparent);
  box-shadow: 0 0 0 6px color-mix(in oklab, var(--ned-ink) 13%, transparent);
}

.nes-lock {
  color: var(--ui-text-muted);
  transition: background-color 0.2s, color 0.2s;
}

.nes-lock:hover {
  color: var(--ui-text-highlighted);
  background: var(--ui-bg-elevated);
}

.nes-lock[aria-pressed='true'] {
  color: var(--ned-text);
  background: color-mix(in oklab, var(--ned-ink) 14%, transparent);
}

.nes-bars i {
  position: absolute;
  border-radius: 5px;
  background: var(--ned-stroke);
  opacity: 0;
  transform: scaleX(0.96);
  transition: opacity 0.35s, transform 0.35s;
}

/* The strokes settle as the smoke lifts */
.nes-bars[data-on] i {
  opacity: 1;
  transform: none;
  transition: opacity 0.7s var(--nes-wait), transform 0.9s var(--nes-wait) cubic-bezier(0.2, 0.7, 0.2, 1);
  animation: nes-stroke 0.7s var(--nes-wait) both;
}

/* The strokes are new elements, so a transition alone would have no start */
@keyframes nes-stroke {
  from { opacity: 0; transform: scaleX(0.96); }
}

.nes-note {
  animation: nes-note 0.4s 1.1s both;
}

.nes-note p {
  box-shadow: 0 0 0 1px var(--ui-border), 0 6px 20px -8px rgb(0 0 0 / 0.35);
}

@keyframes nes-note {
  from { opacity: 0; }
}

.nes-open {
  background: var(--ui-bg-elevated);
  transition: background-color 0.2s;
}

.nes-open:hover {
  background: var(--ui-bg-accented);
}

@media (prefers-reduced-motion: reduce) {
  .nes-bars[data-on] i,
  .nes-note {
    animation: none;
  }

  .nes-bars i,
  .nes-bars[data-on] i,
  .nes-lock,
  .nes-open {
    transition: none;
  }
}
</style>
