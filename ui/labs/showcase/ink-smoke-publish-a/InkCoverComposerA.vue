<script lang="ts">
export interface CoverInk {
  name: string
  /** Any CSS colour */
  color: string
}

export interface PublishedNote {
  title: string
  body: string
  /** Name of the ink */
  ink: string
}

const INKS: CoverInk[] = [
  { name: 'Ultramarine', color: '#2b3fd6' },
  { name: 'Madder', color: '#c81e4a' },
  { name: 'Viridian', color: '#0b7a5b' },
  { name: 'Violet', color: '#7c2fd0' },
  { name: 'Burnt orange', color: '#d9480f' },
]
</script>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  author: string
  /** Image URL; the `avatar` slot takes anything else */
  avatar?: string
  inks?: CoverInk[]
  titlePlaceholder?: string
  bodyPlaceholder?: string
  maxTitle?: number
  publishLabel?: string
  editLabel?: string
  draftLabel?: string
  publishedLabel?: string
  inkLabel?: string
}>(), {
  avatar: undefined,
  inks: () => INKS,
  titlePlaceholder: 'Title',
  bodyPlaceholder: 'Write something worth reading',
  maxTitle: 80,
  publishLabel: 'Publish',
  editLabel: 'Edit',
  draftLabel: 'Draft',
  publishedLabel: 'Published just now',
  inkLabel: 'Cover ink',
})

const title = defineModel<string>('title', { default: '' })
const body = defineModel<string>('body', { default: '' })
const ink = defineModel<string>('ink')
const published = defineModel<boolean>('published', { default: false })

const emit = defineEmits<{
  publish: [note: PublishedNote]
  /** The dried cover as a transparent PNG, to store with the note */
  cover: [image: string]
}>()

defineSlots<{ avatar?: () => unknown }>()

const id = useId()
const self = getCurrentInstance()
const effect = useTemplateRef<InstanceType<typeof InkSmoke>>('effect')
const paper = useTemplateRef<HTMLElement>('paper')
const print = useTemplateRef<HTMLCanvasElement>('print')
const editButton = useTemplateRef<HTMLButtonElement>('editButton')
const titleField = useTemplateRef<HTMLTextAreaElement>('titleField')

const current = computed(() => props.inks.find(i => i.name === ink.value) ?? props.inks[0] ?? INKS[0]!)
const ready = computed(() => !!title.value.trim() && !!body.value.trim())
const words = computed(() => body.value.trim() ? body.value.trim().split(/\s+/).length : 0)

/** Falling drops: place on the cover as a share of its size, and when they fall in ms */
interface Drop { x: number, y: number, at: number }
const drops = ref<(Drop & { key: number })[]>([])
/** wet: the ink still moves; dry: the print has taken its place; wash: a still cover for reduced motion */
const cover = ref<'blank' | 'wet' | 'dry' | 'wash'>('blank')

const FALL = 300
const DRY = 1950
/** Until the moving ink has faded out over its copy, as in the style below */
const FADE = 900
let timers: ReturnType<typeof setTimeout>[] = []
const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms))
function halt() {
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(halt)

const between = (a: number, b: number) => a + Math.random() * (b - a)

/** Drops fall on the paper one after another, unfold into each other, and the ink dries where it is */
function pour() {
  halt()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    cover.value = 'wash'
    return
  }
  cover.value = 'wet'
  effect.value?.warm()
  const flip = Math.random() < 0.5
  const falls: Drop[] = [
    { x: 0.5, y: between(0.42, 0.55), at: 0 },
    { x: between(0.2, 0.27), y: between(0.35, 0.6), at: 330 },
    { x: between(0.73, 0.8), y: between(0.4, 0.66), at: 620 },
    { x: between(0.36, 0.42), y: between(0.62, 0.75), at: 860 },
    { x: between(0.6, 0.66), y: between(0.28, 0.4), at: 1060 },
  ].map(d => flip ? { ...d, x: 1 - d.x } : d)
  drops.value = falls.map((d, key) => ({ ...d, key }))
  for (const d of falls) {
    later(() => {
      const r = paper.value?.getBoundingClientRect()
      if (r) effect.value?.trigger({ x: r.left + d.x * r.width, y: r.top + d.y * r.height }, { preset: 'drop', intensity: between(1.3, 2) })
    }, d.at + FALL)
  }
  later(dry, DRY)
}

/** Keeps the ink as it lies at this moment: the moving canvas fades out over a copy of itself */
function dry() {
  const wet = paper.value?.parentElement?.querySelector<HTMLCanvasElement>(':scope > canvas')
  const to = print.value
  const area = paper.value?.getBoundingClientRect()
  const from = wet?.getBoundingClientRect()
  if (!wet?.width || !to || !area || !from) {
    drops.value = []
    cover.value = 'wash'
    return
  }
  const k = wet.width / from.width
  to.width = Math.round(area.width * k)
  to.height = Math.round(area.height * k)
  to.getContext('2d')?.drawImage(wet, (from.left - area.left) * k, (from.top - area.top) * k)
  cover.value = 'dry'
  drops.value = []
  later(() => effect.value?.stop(), FADE + 100)
  if (!self?.vnode.props?.onCover) return
  // Encoding a picture this size at once would hold up the page
  to.toBlob((blob) => {
    if (!blob) return
    const reader = new FileReader()
    reader.onload = () => emit('cover', reader.result as string)
    reader.readAsDataURL(blob)
  }, 'image/png')
}

async function publish() {
  if (!ready.value) return
  published.value = true
  emit('publish', { title: title.value.trim(), body: body.value.trim(), ink: current.value.name })
  await nextTick()
  editButton.value?.focus({ preventScroll: true })
}

async function edit() {
  published.value = false
  await nextTick()
  titleField.value?.focus({ preventScroll: true })
}

// Out of sight the ink is gone at once, so the cover dries as it lies
const onScreen = useOnScreen(paper)
watch(onScreen, (on) => {
  if (on || cover.value !== 'wet') return
  halt()
  dry()
})

watch(published, (on) => {
  if (on) return pour()
  halt()
  drops.value = []
  cover.value = 'blank'
})
onMounted(() => published.value && pour())
</script>

<template>
  <article
    class="icc w-full max-w-108 overflow-hidden rounded-2xl"
    :style="{ '--icc-ink': current.color }"
    :data-cover="cover"
    :aria-labelledby="`${id}-title`"
  >
    <div class="icc-cover relative h-44 overflow-hidden min-[480px]:h-50">
      <canvas ref="print" class="icc-print absolute inset-0 size-full" aria-hidden="true" />
      <div class="icc-wash absolute inset-0" aria-hidden="true" />
      <InkSmoke ref="effect" color="var(--icc-wet)" :spread="28" class="icc-wet pointer-events-none absolute! inset-0 flex!">
        <div ref="paper" class="size-full" />
      </InkSmoke>
      <i
        v-for="d in drops"
        :key="d.key"
        class="icc-drop"
        :style="{ 'left': `${d.x * 100}%`, 'top': `${d.y * 100}%`, 'animation-delay': `${d.at}ms`, 'animation-duration': `${FALL}ms` }"
        aria-hidden="true"
      />

      <fieldset class="icc-inks absolute inset-0 flex flex-col items-center justify-center gap-3" :disabled="published" :inert="published || undefined">
        <legend class="sr-only">
          {{ inkLabel }}
        </legend>
        <span class="flex items-center gap-1">
          <label v-for="i in inks" :key="i.name" class="icc-pot relative grid size-9 cursor-pointer place-items-center" :title="i.name" :style="{ '--icc-pot': i.color }">
            <input type="radio" class="sr-only" :name="`${id}-ink`" :value="i.name" :checked="i.name === current.name" :aria-label="i.name" @change="ink = i.name">
            <span />
          </label>
        </span>
        <span class="text-xs/4 text-muted" aria-hidden="true">{{ inkLabel }}: {{ current.name }}</span>
      </fieldset>
    </div>

    <div class="px-5 pt-5 min-[480px]:px-6">
      <!-- The text keeps its place: only the field on top of it comes and goes -->
      <div class="relative">
        <h3 :id="`${id}-title`" class="min-h-7 text-xl/7 font-semibold tracking-tight wrap-break-word whitespace-pre-wrap text-highlighted" :class="!published && 'invisible'">
          {{ title || ' ' }}
        </h3>
        <textarea
          v-if="!published"
          ref="titleField"
          v-model="title"
          rows="1"
          :maxlength="maxTitle"
          :placeholder="titlePlaceholder"
          :aria-label="titlePlaceholder"
          class="icc-field text-xl/7 font-semibold tracking-tight text-highlighted"
          @keydown.enter.prevent
        />
      </div>
      <div class="relative mt-2">
        <p class="min-h-18 text-[15px]/6 wrap-break-word whitespace-pre-wrap text-default" :class="!published && 'invisible'" :aria-hidden="!published || undefined">
          {{ body }}{{ published ? '' : ' ' }}
        </p>
        <textarea
          v-if="!published"
          v-model="body"
          :placeholder="bodyPlaceholder"
          :aria-label="bodyPlaceholder"
          class="icc-field text-[15px]/6 text-default"
          @keydown.enter.meta.prevent="publish"
          @keydown.enter.ctrl.prevent="publish"
        />
      </div>
    </div>

    <footer class="mt-4 flex items-center gap-3 px-5 pb-5 min-[480px]:px-6">
      <slot name="avatar">
        <UAvatar :src="avatar" :alt="author" size="md" />
      </slot>
      <div class="min-w-0 flex-1">
        <p class="truncate text-sm/5 font-medium text-highlighted">
          {{ author }}
        </p>
        <p class="truncate text-xs/4 text-muted tabular-nums">
          {{ published ? publishedLabel : draftLabel }} · {{ words }} {{ words === 1 ? 'word' : 'words' }}
        </p>
      </div>
      <button v-if="!published" type="button" class="icc-publish h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm font-medium" :disabled="!ready" @click="publish">
        {{ publishLabel }}
      </button>
      <button v-else ref="editButton" type="button" class="icc-edit h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm font-medium text-highlighted" @click="edit">
        {{ editLabel }}
      </button>
      <span class="sr-only" role="status">{{ published ? publishedLabel : '' }}</span>
    </footer>
  </article>
</template>

<style>
.icc {
  --icc-wet: var(--icc-ink);
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04), 0 20px 44px -24px rgb(0 0 0 / 0.22);
}

/* Deep inks need some light to show their folds on dark paper */
.dark .icc {
  --icc-wet: color-mix(in oklab, var(--icc-ink), #fff 30%);
}

.icc-cover {
  background: color-mix(in oklab, var(--ui-bg-elevated) 70%, var(--ui-bg));
  transition: background-color 1.6s 0.6s;
}

.icc:not([data-cover='blank']) > .icc-cover {
  background: color-mix(in oklab, var(--icc-ink) 9%, color-mix(in oklab, var(--ui-bg-elevated) 70%, var(--ui-bg)));
}

.icc-field {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  resize: none;
  background: none;
  outline: none;
}

.icc-field::placeholder {
  color: var(--ui-text-dimmed);
}

.icc-print,
.icc-wash {
  opacity: 0;
}

.icc-wet {
  z-index: 1;
}

[data-cover='dry'] > .icc-cover .icc-print {
  opacity: 1;
}

/* The copy lies beneath, so the moving ink settles into it */
[data-cover='dry'] > .icc-cover .icc-wet {
  opacity: 0;
  transition: opacity 0.9s ease-out;
}

.icc-wash {
  background:
    radial-gradient(60% 90% at 24% 40%, color-mix(in oklab, var(--icc-ink) 85%, transparent), transparent 70%),
    radial-gradient(50% 80% at 78% 62%, color-mix(in oklab, var(--icc-ink) 70%, transparent), transparent 72%),
    radial-gradient(70% 60% at 52% 30%, color-mix(in oklab, var(--icc-ink) 40%, transparent), transparent 75%);
  transition: opacity 0.4s;
}

[data-cover='wash'] > .icc-cover .icc-wash {
  opacity: 1;
}

.icc-drop {
  position: absolute;
  z-index: 2;
  width: 9px;
  height: 9px;
  margin: -4.5px;
  border-radius: 0 50% 50% 50%;
  background: var(--icc-ink);
  opacity: 0;
  animation: icc-fall both cubic-bezier(0.5, 0, 0.9, 0.6);
}

@keyframes icc-fall {
  from { opacity: 1; transform: translateY(-150px) rotate(45deg) scale(0.9, 0.9); }
  99% { opacity: 1; }
  to { opacity: 0; transform: rotate(45deg); }
}

.icc-inks {
  transition: opacity 0.25s;
}

.icc:not([data-cover='blank']) .icc-inks {
  opacity: 0;
}

.icc-pot span {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: radial-gradient(circle at 34% 28%, color-mix(in oklab, var(--icc-pot), #fff 45%), var(--icc-pot) 46%, color-mix(in oklab, var(--icc-pot), #000 22%));
  transition: scale 0.2s, box-shadow 0.2s;
}

.icc-pot:hover span {
  scale: 1.1;
}

.icc-pot :checked + span {
  box-shadow: 0 0 0 2.5px color-mix(in oklab, var(--ui-bg-elevated) 70%, var(--ui-bg)), 0 0 0 4.5px var(--icc-pot);
}

.icc-pot :focus-visible + span {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 7px;
}

.icc-publish {
  color: #fff;
  background: var(--icc-ink);
  transition: background-color 0.3s, opacity 0.2s, scale 0.2s;
}

.icc-publish:hover:enabled {
  background: color-mix(in oklab, var(--icc-ink), #000 12%);
}

.icc-publish:active:enabled,
.icc-edit:active {
  scale: 0.96;
}

.icc-publish:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.icc-edit {
  background: var(--ui-bg-elevated);
  transition: background-color 0.2s, scale 0.2s;
}

.icc-edit:hover {
  background: var(--ui-bg-accented);
}

.icc-publish:focus-visible,
.icc-edit:focus-visible {
  outline: 2px solid var(--ui-text-highlighted);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .icc-publish,
  .icc-edit,
  .icc-pot span {
    transition: none;
  }
}
</style>
