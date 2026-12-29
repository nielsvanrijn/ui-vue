<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { useOnScreen } from '../../../motion'
import InkSmoke from '../../effects/ink-smoke/InkSmoke.vue'

const props = withDefaults(defineProps<{
  author: string
  /** Under the name, e.g. a handle or a role */
  detail?: string
  /** Image URL; the `avatar` slot takes anything else */
  avatar?: string
  placeholder?: string
  maxLength?: number
  /** Any CSS colour dark enough for white text */
  color?: string
  publishLabel?: string
  undoLabel?: string
  publishedLabel?: string
}>(), {
  detail: undefined,
  avatar: undefined,
  placeholder: 'What do you want to announce?',
  maxLength: 180,
  color: '#2a35c4',
  publishLabel: 'Publish',
  undoLabel: 'Undo',
  publishedLabel: 'Just now',
})

const text = defineModel<string>({ default: '' })
const published = defineModel<boolean>('published', { default: false })

const emit = defineEmits<{ publish: [text: string], undo: [] }>()

defineSlots<{
  avatar?: () => unknown
  /** Beside the undo button once published */
  published?: () => unknown
}>()

const id = useId()
const effect = useTemplateRef<InstanceType<typeof InkSmoke>>('effect')
const sheet = useTemplateRef<HTMLElement>('sheet')
const stain = useTemplateRef<HTMLCanvasElement>('stain')
const print = useTemplateRef<HTMLCanvasElement>('print')
const publishButton = useTemplateRef<HTMLButtonElement>('publishButton')
const undoButton = useTemplateRef<HTMLButtonElement>('undoButton')
const field = useTemplateRef<HTMLTextAreaElement>('field')

const onScreen = useOnScreen(sheet)

const left = computed(() => props.maxLength - text.value.length)
const ready = computed(() => !!text.value.trim() && left.value >= 0)
/** Published from the start, so its paper never dissolved */
const bare = ref(published.value)

const between = (a: number, b: number) => a + Math.random() * (b - a)

let raf = 0
let timers: ReturnType<typeof setTimeout>[] = []
function halt() {
  cancelAnimationFrame(raf)
  timers.forEach(clearTimeout)
  timers = []
}
onBeforeUnmount(halt)

/** Seconds until the ink starts to dry, and until it lies still */
const WET = 1.3
const DRY = 2.6

/**
 * The effect draws over everything, but the words belong on top. So its canvas is hidden and copied to one
 * canvas under the words on the paper and one under those on the card. While drying, the copy follows the
 * ink less and less, until it stays behind as marbling.
 */
function copyInk() {
  const from = effect.value?.$el.querySelector(':scope > canvas') as HTMLCanvasElement | null
  const start = performance.now()
  /** Where the ink lies on each copy, in its px; only a new size of the ink canvas changes that */
  let copies: { ctx: CanvasRenderingContext2D, w: number, h: number, x: number, y: number }[] = []
  let size = ''
  const step = (now: number) => {
    const t = (now - start) / 1000
    const follow = t < WET ? 1 : 1 - (t - WET) / (DRY - WET)
    // Out of sight there is no ink to copy, so the marbling stays as it is
    if (follow <= 0) return effect.value?.stop()
    if (!onScreen.value) return
    raf = requestAnimationFrame(step)
    if (!from?.width) return
    if (size !== `${from.width} ${from.height}`) {
      size = `${from.width} ${from.height}`
      const b = from.getBoundingClientRect()
      const k = from.width / b.width
      copies = [stain.value, print.value].flatMap((to) => {
        const ctx = to?.getContext('2d')
        if (!to || !ctx) return []
        const a = to.getBoundingClientRect()
        const w = Math.round(to.clientWidth * k)
        const h = Math.round(to.clientHeight * k)
        if (to.width !== w || to.height !== h) {
          to.width = w
          to.height = h
        }
        return [{ ctx, w, h, x: (b.left - a.left) * k, y: (b.top - a.top) * k }]
      })
    }
    for (const { ctx, w, h, x, y } of copies) {
      ctx.globalAlpha = follow ** 3
      ctx.globalCompositeOperation = 'destination-out'
      ctx.fillRect(0, 0, w, h)
      ctx.globalCompositeOperation = 'lighter'
      ctx.drawImage(from, x, y)
    }
  }
  raf = requestAnimationFrame(step)
}

function wipe() {
  for (const c of [stain.value, print.value]) if (c) c.width = c.height = 0
}

watch(published, (on) => {
  halt()
  const el = sheet.value
  if (!el) return
  if (!on) {
    bare.value = false
    effect.value?.end(el)
    return
  }
  wipe()
  const button = publishButton.value?.getBoundingClientRect()
  const from = button && { x: button.left + button.width / 2, y: button.top + button.height / 2 }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    effect.value?.trigger(from, { preset: 'vanish', target: el })
    return
  }
  copyInk()
  // Ink wells up under the button, more falls ahead of it, and the paper gives way in between
  effect.value?.trigger(from, { preset: 'drop', intensity: 2 })
  timers.push(setTimeout(() => effect.value?.trigger(from, { preset: 'vanish', target: el }), 260))
  const r = el.getBoundingClientRect()
  for (const [x, y, at] of [[0.52, 0.34, 330], [0.24, 0.7, 620], [0.16, 0.24, 880]] as const) {
    const spot = { x: r.left + (x + between(-0.05, 0.05)) * r.width, y: r.top + (y + between(-0.08, 0.08)) * r.height }
    timers.push(setTimeout(() => effect.value?.trigger(spot, { preset: 'drop', intensity: 1.8 }), at))
  }
})

async function publish() {
  if (!ready.value || published.value) return
  published.value = true
  emit('publish', text.value.trim())
  await nextTick()
  undoButton.value?.focus({ preventScroll: true })
}

async function undo() {
  published.value = false
  emit('undo')
  await nextTick()
  // The paper can take focus once the effect has made it visible again, a few frames later
  let tries = 20
  const focus = () => {
    field.value?.focus({ preventScroll: true })
    if (document.activeElement !== field.value && tries--) requestAnimationFrame(focus)
  }
  focus()
}
</script>

<template>
  <article class="isc w-full max-w-112 overflow-hidden rounded-2xl" :style="{ '--isc-color': color }">
    <InkSmoke ref="effect" :color="color" :spread="32" class="isc-wet flex! w-full">
      <div class="grid w-full">
        <!-- The published card lies ready beneath the paper, word for word in the same place -->
        <div class="isc-card relative flex min-w-0 flex-col p-5 [grid-area:1/1] min-[480px]:p-6" :inert="!published" :aria-hidden="!published || undefined">
          <canvas ref="print" class="isc-ink absolute inset-0 size-full" aria-hidden="true" />
          <div class="relative flex items-center gap-3">
            <slot name="avatar">
              <UAvatar :src="avatar" :alt="author" size="lg" class="isc-avatar" />
            </slot>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm/5 font-semibold">
                {{ author }}
              </p>
              <p class="truncate text-[13px]/4.5 text-white/85">
                <template v-if="detail">
                  {{ detail }} ·
                </template>{{ publishedLabel }}
              </p>
            </div>
          </div>
          <p class="relative mt-4 min-h-21 text-lg/7 wrap-break-word whitespace-pre-wrap">
            {{ text }}{{ ' ' }}
          </p>
          <div class="relative mt-4 flex h-10 items-center justify-between gap-3">
            <div class="min-w-0">
              <slot name="published" />
            </div>
            <button ref="undoButton" type="button" class="isc-undo h-10 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold" @click="undo">
              {{ undoLabel }}
            </button>
          </div>
        </div>

        <div ref="sheet" class="isc-sheet relative flex min-w-0 flex-col p-5 [grid-area:1/1] min-[480px]:p-6" :class="bare && 'invisible'" :inert="published" :aria-hidden="published || undefined">
          <canvas ref="stain" class="isc-ink absolute inset-0 size-full" aria-hidden="true" />
          <div class="relative flex items-center gap-3">
            <slot name="avatar">
              <UAvatar :src="avatar" :alt="author" size="lg" />
            </slot>
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm/5 font-semibold text-highlighted">
                {{ author }}
              </p>
              <p class="truncate text-[13px]/4.5" :class="published ? 'text-highlighted' : 'text-muted'">
                {{ detail }}
              </p>
            </div>
          </div>
          <textarea
            ref="field"
            v-model="text"
            :placeholder="placeholder"
            :aria-label="placeholder"
            :aria-describedby="`${id}-left`"
            class="isc-field relative mt-4 min-h-0 flex-1 text-lg/7 text-highlighted"
            @keydown.enter.meta.prevent="publish"
            @keydown.enter.ctrl.prevent="publish"
          />
          <div class="relative mt-4 flex h-10 items-center justify-between gap-3">
            <span :id="`${id}-left`" class="text-[13px] tabular-nums" :class="left < 0 ? 'text-error' : published ? 'text-highlighted' : 'text-muted'">{{ left }} left</span>
            <button ref="publishButton" type="button" class="isc-publish h-10 shrink-0 cursor-pointer rounded-full px-5 text-sm font-semibold" :disabled="!ready" @click="publish">
              {{ publishLabel }}
            </button>
          </div>
        </div>
      </div>
    </InkSmoke>
    <span class="sr-only" role="status">{{ published ? publishedLabel : '' }}</span>
  </article>
</template>

<style>
.isc {
  box-shadow: 0 0 0 1px var(--ui-border), 0 1px 2px rgb(0 0 0 / 0.04), 0 20px 44px -24px rgb(0 0 0 / 0.22);
}

.isc-card {
  color: #fff;
  background: var(--isc-color);
}

.isc-sheet {
  background: color-mix(in oklab, var(--ui-bg), var(--ui-bg-muted) 30%);
}

.isc-wet > canvas {
  opacity: 0;
}

/* Lit folds stay dim enough for the words on them */
.isc-ink {
  opacity: 0.55;
}

.isc-avatar {
  background: rgb(255 255 255 / 0.18);
}

.isc-avatar * {
  color: #fff;
}

.isc-field {
  overflow: hidden;
  resize: none;
  background: none;
  outline: none;
}

.isc-field::placeholder {
  color: var(--ui-text-dimmed);
}

.isc-publish {
  color: #fff;
  background: var(--isc-color);
  transition: opacity 0.2s, scale 0.2s, background-color 0.2s;
}

.isc-publish:hover:enabled {
  background: color-mix(in oklab, var(--isc-color), #000 14%);
}

.isc-publish:active:enabled,
.isc-undo:active {
  scale: 0.96;
}

.isc-publish:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}

.isc-undo {
  color: #fff;
  background: rgb(255 255 255 / 0.16);
  transition: background-color 0.2s, scale 0.2s;
}

.isc-undo:hover {
  background: rgb(255 255 255 / 0.26);
}

.isc-publish:focus-visible {
  outline: 2px solid var(--isc-color);
  outline-offset: 2px;
}

.isc-undo:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  .isc-publish,
  .isc-undo {
    transition: none;
  }
}
</style>
