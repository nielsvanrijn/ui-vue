<script lang="ts">
export interface AvatarUploadContext {
  /** Call with 0 to 1 as bytes go out; until then the ring turns without a value */
  report: (progress: number) => void
  /** Aborts when the person cancels */
  signal: AbortSignal
  original: File
}
export interface AvatarUploadError {
  code: 'type' | 'size' | 'decode' | 'upload'
  message: string
}
</script>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useId, useTemplateRef, watch } from 'vue'
import { useTicker } from '../../../motion'
import { pull, stiffnessFor } from '../../spring'
import { clampZoom, coverOf, cropImage, formatSize, hold, initialsOf, listTypes, MAX_ZOOM, stretch, typeName, zoomAt } from './crop'
import type { View } from './crop'

const props = withDefaults(defineProps<{
  /** Whose photo it is; gives the initials when there is none */
  name: string
  src?: string
  /** Gets the cropped square. Resolve with the stored URL or with nothing; reject to show the message and Try again */
  onUpload: (image: Blob, context: AvatarUploadContext) => Promise<string | void>
  /** Called after Remove; without it there is no Remove button */
  onRemove?: () => void
  /** Accepted MIME types */
  accept?: string[]
  /** Largest file in bytes */
  maxSize?: number
  /** Diameter in px while not cropping */
  size?: number
  /** Side in px of the square passed to `onUpload` */
  outputSize?: number
  /** Heading beside the avatar, and the name of the group */
  label?: string
  /** Defaults to the accepted types and the size limit */
  hint?: string
  disabled?: boolean
}>(), {
  src: undefined,
  onRemove: undefined,
  accept: () => ['image/png', 'image/jpeg', 'image/webp'],
  maxSize: 5242880,
  size: 88,
  outputSize: 512,
  label: 'Profile photo',
  hint: undefined,
})
const emit = defineEmits<{ error: [error: AvatarUploadError] }>()
defineSlots<{ hint?: () => unknown }>()

/** The spring of the tokens, made as slow as the original's layout spring */
const SPRING_MS = 355
const PULL = stiffnessFor(0.24)
/** Part of the ring that turns while there is no progress yet */
const WAITING = 0.22

const input = useTemplateRef<HTMLInputElement>('input')
const clip = useTemplateRef<HTMLElement>('clip')
const cell = useTemplateRef<HTMLElement>('cell')
const tint = useTemplateRef<HTMLElement>('tint')
const area = useTemplateRef<HTMLElement>('area')
const side = useTemplateRef<HTMLElement>('side')
const main = useTemplateRef<HTMLButtonElement>('main')
const arc = useTemplateRef<SVGCircleElement>('arc')
const title = useId()

type Phase = 'idle' | 'crop' | 'uploading' | 'failed'
const phase = ref<Phase>('idle')
const photo = ref(props.src)
const broken = ref(false)
const draft = shallowRef<{ file: File, url: string, image: HTMLImageElement, cover: ReturnType<typeof coverOf> }>()
const pending = shallowRef<{ blob: Blob, url: string, file: File }>()
const message = ref<{ tone: 'error' | 'success' | 'hint', text: string }>()
const said = ref('')
/** 0 to 1 as reported; undefined until the first report */
const progress = ref<number>()
const settling = ref(false)
const over = ref(false)
const busy = computed(() => phase.value === 'uploading' || phase.value === 'failed')
const cropping = computed(() => phase.value === 'crop')
const shown = computed(() => busy.value ? pending.value?.url : broken.value ? undefined : photo.value)
const about = computed(() => props.hint ?? `${listTypes(props.accept)}, up to ${formatSize(props.maxSize)}`)

let still = false
let alive = true

/* Object URLs live until something takes their place */
const urls = new Set<string>()
function urlOf(blob: Blob) {
  const url = URL.createObjectURL(blob)
  urls.add(url)
  return url
}
function drop(url?: string) {
  if (!url || !urls.delete(url)) return
  // A picture that fades out still asks for its file
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

watch(() => props.src, (src) => {
  const old = photo.value
  photo.value = src
  broken.value = false
  if (old !== src) drop(old)
})

function tell(tone: 'error' | 'success' | 'hint', text: string) {
  message.value = { tone, text }
  said.value = text
}
function fail(code: AvatarUploadError['code'], text: string) {
  tell('error', text)
  emit('error', { code, message: text })
}

/* Layout: switches once, then the parts travel from their old place */
let moves: Animation[] = []
function places() {
  const base = clip.value!.getBoundingClientRect()
  const scale = base.width / (clip.value!.offsetWidth || 1) || 1
  const of = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    return { x: (r.x - base.x) / scale, y: (r.y - base.y) / scale, w: r.width / scale, h: r.height / scale }
  }
  return { area: of(area.value!), tint: of(tint.value!), side: of(side.value!), height: base.height / scale }
}
async function become(next: Phase) {
  const from = cropping.value
  const before = clip.value && !still ? places() : undefined
  phase.value = next
  if (from === (next === 'crop') || !before) return
  await nextTick()
  if (!alive || !clip.value) return
  moves.forEach(m => m.cancel())
  const after = places()
  const easing = getComputedStyle(clip.value).getPropertyValue('--arc-ease-spring').trim()
  const go = (el: HTMLElement, frames: Keyframe[]) => {
    try {
      return el.animate(frames, { duration: SPRING_MS, easing })
    }
    catch {
      return el.animate(frames, { duration: SPRING_MS, easing: 'ease-out' })
    }
  }
  const px = (v: number) => `${v}px`
  moves = [
    go(clip.value, [{ height: px(before.height) }, { height: px(after.height) }]),
    go(area.value!, [
      { transform: `translate(${before.area.x - after.area.x}px, ${before.area.y - after.area.y}px) scale(${before.area.w / after.area.w})` },
      { transform: 'none' },
    ]),
    go(tint.value!, [
      { width: px(before.tint.w), height: px(before.tint.h) },
      { width: px(after.tint.w), height: px(after.tint.h) },
    ]),
    go(side.value!, [
      { transform: `translate(${before.side.x - after.side.x}px, ${before.side.y + before.side.h / 2 - after.side.y - after.side.h / 2}px)` },
      { transform: 'none' },
    ]),
  ]
}

/* Choosing a photo */
let choice = 0
async function selectFile(file: File) {
  if (props.disabled || phase.value === 'uploading') return
  if (!props.accept.includes(file.type)) {
    const name = file.type ? typeName(file.type) : file.name.split('.').pop()?.toUpperCase() || 'These'
    fail('type', `${name} files aren’t supported. Choose a ${listTypes(props.accept)}.`)
    return
  }
  if (file.size > props.maxSize) {
    fail('size', `That photo is ${formatSize(file.size)}. Choose one up to ${formatSize(props.maxSize)}.`)
    return
  }
  const turn = ++choice
  const url = urlOf(file)
  const image = new Image()
  image.src = url
  const good = await image.decode().then(() => image.naturalWidth > 0, () => false)
  if (!alive || turn !== choice || (phase.value as Phase) === 'uploading') {
    drop(url)
    return
  }
  if (!good) {
    drop(url)
    fail('decode', 'That photo couldn’t be opened. Choose another one.')
    return
  }
  forget()
  drop(draft.value?.url)
  message.value = undefined
  draft.value = { file, url, image, cover: coverOf(image.naturalWidth, image.naturalHeight) }
  view = { x: 0, y: 0, zoom: 1 }
  goal = view
  zoom.value = 1
  await become('crop')
  place()
  area.value?.focus({ preventScroll: true })
}
function open() {
  if (!props.disabled && phase.value !== 'uploading') input.value?.click()
}
function picked(e: Event) {
  const el = e.target as HTMLInputElement
  const file = el.files?.[0]
  // The same file can be chosen again
  el.value = ''
  if (file) selectFile(file)
}
defineExpose({ open, selectFile })

const holdsFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
function dragOver(e: DragEvent) {
  if (!holdsFiles(e)) return
  e.preventDefault()
  over.value = !props.disabled && phase.value !== 'uploading'
}
function dragOut(e: DragEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) over.value = false
}
function dropped(e: DragEvent) {
  if (!holdsFiles(e)) return
  e.preventDefault()
  over.value = false
  const file = e.dataTransfer?.files[0]
  if (file) selectFile(file)
}

/* The crop */
let view: View = { x: 0, y: 0, zoom: 1 }
let goal = view
let speeds = [0, 0, 0]
const zoom = ref(1)
const gliding = ref(false)
/** Brightens the part outside the circle while the photo moves */
const active = ref(false)
let calm: ReturnType<typeof setTimeout> | undefined

function place() {
  const el = area.value
  if (!el || !draft.value) return
  const { w, h } = draft.value.cover
  el.style.setProperty('--avu-x', `${(view.x / w * 100).toFixed(3)}%`)
  el.style.setProperty('--avu-y', `${(view.y / h * 100).toFixed(3)}%`)
  el.style.setProperty('--avu-zoom', view.zoom.toFixed(4))
}
/** Puts the photo down at once, or lets it glide there */
function look(to: View, glide = false) {
  goal = to
  zoom.value = to.zoom
  gliding.value = glide && !still
  if (gliding.value) return
  view = to
  speeds = [0, 0, 0]
  place()
}
function stir() {
  active.value = true
  clearTimeout(calm)
  calm = setTimeout(() => (active.value = !!grip), 240)
}
function zoomTo(to: number, glide = true) {
  if (!draft.value) return
  look(hold(zoomAt(goal, to), draft.value.cover), glide)
  if (!glide) stir()
}

/** One or two fingers: what they held when the last one came or went */
const fingers = new Map<number, { x: number, y: number }>()
let grip: { x: number, y: number, gap: number, view: View, box: DOMRect } | undefined
function reach() {
  const [a, b] = [...fingers.values()]
  return b
    ? { x: (a!.x + b.x) / 2, y: (a!.y + b.y) / 2, gap: Math.hypot(a!.x - b.x, a!.y - b.y) || 1 }
    : { x: a!.x, y: a!.y, gap: 1 }
}
function regrip() {
  grip = fingers.size ? { ...reach(), view: { ...view }, box: area.value!.getBoundingClientRect() } : undefined
}
function down(e: PointerEvent) {
  if (!cropping.value || e.button || fingers.size > 1) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  gliding.value = false
  regrip()
  active.value = true
  if (e.pointerType === 'mouse') {
    e.preventDefault()
    area.value?.focus({ preventScroll: true })
  }
}
function move(e: PointerEvent) {
  if (!grip || !fingers.has(e.pointerId) || !draft.value) return
  fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  const now = reach()
  const { box } = grip
  const unit = (x: number, y: number) => [(x - box.x) / box.width - 0.5, (y - box.y) / box.height - 0.5] as const
  const [fx, fy] = unit(grip.x, grip.y)
  const [tx, ty] = unit(now.x, now.y)
  const at = zoomAt(grip.view, grip.view.zoom * now.gap / grip.gap, fx, fy)
  look(stretch({ x: at.x + tx - fx, y: at.y + ty - fy, zoom: at.zoom }, draft.value.cover))
}
function up(e: PointerEvent) {
  if (!fingers.delete(e.pointerId)) return
  regrip()
  if (grip || !draft.value) return
  active.value = false
  look(hold(view, draft.value.cover), true)
}
function wheel(e: WheelEvent) {
  if (!cropping.value || !draft.value) return
  e.preventDefault()
  if (grip) return
  const box = area.value!.getBoundingClientRect()
  const by = e.deltaY * (e.deltaMode === 1 ? 16 : 1)
  // A trackpad pinch comes as small steps with ctrl
  const to = view.zoom * Math.exp(-by * (e.ctrlKey ? 0.01 : 0.0022))
  look(hold(zoomAt(view, to, (e.clientX - box.x) / box.width - 0.5, (e.clientY - box.y) / box.height - 0.5), draft.value.cover))
  stir()
}
function key(e: KeyboardEvent) {
  if (!cropping.value || !draft.value || e.target !== area.value || e.ctrlKey || e.metaKey || e.altKey) return
  const step = e.shiftKey ? 0.1 : 0.02
  const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
  if (by) look(hold({ x: goal.x + by[0]!, y: goal.y + by[1]!, zoom: goal.zoom }, draft.value.cover), true)
  else if (e.key === '+' || e.key === '=') zoomTo(goal.zoom + 0.2)
  else if (e.key === '-' || e.key === '_') zoomTo(goal.zoom - 0.2)
  else if (e.key === '0') look({ x: 0, y: 0, zoom: 1 }, true)
  else if (e.key === 'Enter') save()
  else if (e.key === 'Escape') cancel()
  else return
  e.preventDefault()
}

/* Uploading */
let run: AbortController | undefined
let ring = WAITING
let ringSpeed = 0
let done: (() => void) | undefined
const turning = ref(false)

/** Leaves the draft and lets go of a photo that waited for another try */
function forget() {
  run?.abort()
  run = undefined
  done = undefined
  drop(pending.value?.url)
  pending.value = undefined
}
function closeDraft() {
  fingers.clear()
  grip = undefined
  gliding.value = active.value = false
  drop(draft.value?.url)
  draft.value = undefined
}
const focusMain = () => nextTick(() => main.value?.focus({ preventScroll: true }))

async function cancel() {
  await become('idle')
  closeDraft()
  focusMain()
}
let saving = false
async function save() {
  const from = draft.value
  if (!from || saving) return
  saving = true
  const blob = await cropImage(from.image, hold(goal, from.cover), props.outputSize, from.file.type).catch(() => undefined)
  saving = false
  if (!alive || draft.value !== from || !cropping.value) return
  if (!blob) {
    await cancel()
    fail('decode', 'That photo couldn’t be cropped. Choose another one.')
    return
  }
  pending.value = { blob, url: urlOf(blob), file: from.file }
  send()
  closeDraft()
}
async function send() {
  const item = pending.value
  if (!item) return
  const mine = run = new AbortController()
  progress.value = undefined
  message.value = undefined
  settling.value = false
  ring = WAITING
  ringSpeed = 0
  done = undefined
  let quarter = 0
  said.value = 'Uploading'
  become('uploading')
  turning.value = true
  focusMain()
  const mineStill = () => alive && run === mine && !mine.signal.aborted
  const report = (value: number) => {
    if (!mineStill() || done) return
    progress.value = Math.min(1, Math.max(0, value || 0))
    turning.value = false
    const step = Math.floor(progress.value * 4)
    if (step > quarter && step < 4) said.value = `Uploading ${step * 25}%`
    quarter = Math.max(quarter, step)
  }
  let url: string | void
  try {
    url = await props.onUpload(item.blob, { report, signal: mine.signal, original: item.file })
  }
  catch (error) {
    if (!mineStill()) return
    run = undefined
    turning.value = false
    if (progress.value === undefined) progress.value = WAITING
    phase.value = 'failed'
    fail('upload', (error instanceof Error && error.message) || 'Upload failed. Your previous photo is unchanged.')
    focusMain()
    return
  }
  if (!mineStill()) return
  // First the ring closes, then it lets go
  done = () => finish(item, url || undefined)
  progress.value = 1
  turning.value = false
  if (still) done()
}
function finish(item: { url: string }, url?: string) {
  done = undefined
  run = undefined
  const old = photo.value
  photo.value = item.url
  broken.value = false
  pending.value = undefined
  phase.value = 'idle'
  settling.value = !still
  tell('success', 'Photo updated')
  if (old !== item.url) drop(old)
  focusMain()
  if (!url) return
  // The stored file takes over once it is there, so nothing flashes
  const stored = new Image()
  stored.onload = () => {
    if (!alive || photo.value !== item.url) return
    photo.value = url
    drop(item.url)
  }
  stored.src = url
}
function stop() {
  const failed = phase.value === 'failed'
  forget()
  turning.value = false
  phase.value = 'idle'
  message.value = undefined
  said.value = failed ? 'Photo discarded' : 'Upload canceled'
  focusMain()
}
function remove() {
  const old = photo.value
  photo.value = undefined
  tell('hint', 'Photo removed')
  drop(old)
  props.onRemove?.()
  focusMain()
}

const filling = computed(() => phase.value === 'uploading' && progress.value !== undefined)
useTicker(area, (ms) => {
  const dt = Math.min(ms, 64)
  if (gliding.value) {
    const now = [view.x, view.y, view.zoom]
    const to = [goal.x, goal.y, goal.zoom]
    let rest = true
    now.forEach((v, i) => {
      [now[i]!, speeds[i]!] = pull(v, speeds[i]!, to[i]!, PULL, dt)
      if (Math.abs(to[i]! - now[i]!) > 0.0005 || Math.abs(speeds[i]!) > 0.01) rest = false
    })
    view = rest ? goal : { x: now[0]!, y: now[1]!, zoom: clampZoom(now[2]!) }
    if (rest) gliding.value = false
    place()
  }
  if (filling.value) {
    [ring, ringSpeed] = pull(ring, ringSpeed, progress.value!, PULL, dt)
    arc.value?.setAttribute('stroke-dasharray', `${Math.min(1, ring).toFixed(4)} 1`)
    if (done && ring > 0.996) done()
  }
}, { active: () => gliding.value || filling.value })

let motion: MediaQueryList | undefined
const follow = () => {
  still = !!motion?.matches
}
onMounted(() => {
  motion = matchMedia('(prefers-reduced-motion: reduce)')
  motion.addEventListener('change', follow)
  follow()
})
onBeforeUnmount(() => {
  alive = false
  run?.abort()
  motion?.removeEventListener('change', follow)
  clearTimeout(calm)
  moves.forEach(m => m.cancel())
  urls.forEach(url => URL.revokeObjectURL(url))
  urls.clear()
})

const ringBox = computed(() => props.size + 12)
const percent = computed(() => `${Math.round(zoom.value * 100)}%`)
const note = computed(() => message.value ?? { tone: 'hint' as const, text: '' })
const BUTTON = 'flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-[13px] border px-3 font-medium whitespace-nowrap outline-offset-2 transition-colors duration-140 focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72 disabled:cursor-default disabled:opacity-40'
const OUTLINE = 'border-default/65 bg-default text-highlighted hover:border-accented hover:bg-elevated/70'
const PRIMARY = 'border-(--arc-accent) bg-(--arc-accent) text-white hover:border-(--arc-accent-strong) hover:bg-(--arc-accent-strong)'
const GHOST = 'border-transparent text-toned hover:bg-elevated/70 hover:text-highlighted'
const ZOOM = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-[13px] text-toned outline-offset-2 transition-colors duration-140 hover:bg-elevated/70 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72 disabled:pointer-events-none disabled:text-muted disabled:opacity-40'
</script>

<template>
  <div
    class="avu relative text-[13px]/[1.45] tracking-[-0.005em]"
    role="group"
    :aria-labelledby="title"
    :data-phase="phase"
    :style="{ '--avu-size': `${size}px` }"
  >
    <input ref="input" class="sr-only" type="file" :accept="accept.join(',')" tabindex="-1" aria-hidden="true" @change="picked">

    <div class="-m-3 overflow-hidden">
      <div ref="clip" class="avu-clip">
        <div class="avu-row p-3" :data-crop="cropping || undefined">
          <div
            ref="cell"
            class="avu-cell"
            :data-held="active || undefined"
            @dragenter="dragOver"
            @dragover="dragOver"
            @dragleave="dragOut"
            @drop="dropped"
            @pointerdown="down"
            @pointermove="move"
            @pointerup="up"
            @pointercancel="up"
            @wheel="wheel"
          >
            <div ref="tint" class="avu-tint" aria-hidden="true" />
            <div
              ref="area"
              class="avu-area"
              :data-over="over || undefined"
              :tabindex="cropping ? 0 : -1"
              :role="cropping ? 'group' : undefined"
              :aria-roledescription="cropping ? 'crop area' : undefined"
              :aria-label="cropping ? `Crop area, zoom ${percent}. Drag or use the arrow keys to move the photo, plus and minus to zoom, 0 to reset, Enter to save, Escape to cancel.` : undefined"
              @keydown="key"
            >
              <img v-if="cropping && draft" class="avu-photo avu-rest" :src="draft.url" alt="" draggable="false" :style="{ width: `${draft.cover.w * 100}%`, height: `${draft.cover.h * 100}%` }">
              <div class="avu-disc" :data-busy="busy || undefined">
                <TransitionGroup name="avu-fade">
                  <img v-if="cropping && draft" :key="`crop ${draft.url}`" class="avu-photo" :src="draft.url" alt="" draggable="false" :style="{ width: `${draft.cover.w * 100}%`, height: `${draft.cover.h * 100}%` }">
                  <img v-else-if="shown" :key="shown" class="absolute inset-0 size-full object-cover" :src="shown" alt="" draggable="false" @error="broken = !busy">
                  <span v-else key="initials" class="absolute inset-0 grid place-items-center font-medium text-toned select-none" :style="{ fontSize: `${Math.round(size * 0.3)}px` }" aria-hidden="true">{{ initialsOf(name) }}</span>
                </TransitionGroup>
              </div>
              <button
                v-if="phase === 'idle'"
                type="button"
                class="avu-pick absolute inset-0 z-3 grid cursor-pointer place-items-center rounded-full text-white outline-offset-2 focus-visible:outline-2 focus-visible:outline-(--arc-accent)/72 disabled:cursor-default"
                :aria-label="`${shown ? 'Change' : 'Upload'} ${label.toLowerCase()}`"
                :disabled="disabled"
                @click="open"
              >
                <UIcon :name="over ? 'i-lucide-image-plus' : 'i-lucide-camera'" class="relative size-5" />
              </button>
              <svg v-if="busy" class="avu-ring" :viewBox="`0 0 ${ringBox} ${ringBox}`" :data-turning="turning || undefined" :data-failed="phase === 'failed' || undefined" aria-hidden="true">
                <circle :cx="ringBox / 2" :cy="ringBox / 2" :r="ringBox / 2 - 2" />
                <circle ref="arc" :cx="ringBox / 2" :cy="ringBox / 2" :r="ringBox / 2 - 2" pathLength="1" :stroke-dasharray="`${ring} 1`" />
              </svg>
              <svg v-else-if="settling" class="avu-ring avu-settle" :viewBox="`0 0 ${ringBox} ${ringBox}`" aria-hidden="true" @animationend="settling = false">
                <circle :cx="ringBox / 2" :cy="ringBox / 2" :r="ringBox / 2 - 2" />
              </svg>
            </div>
          </div>

          <div v-if="cropping" ref="side" key="crop" class="avu-side min-w-0">
            <p :id="title" class="font-medium text-highlighted">
              Adjust photo
            </p>
            <p class="mt-1 text-xs/[1.45] text-muted">
              Drag to reposition. Scroll or pinch to zoom.
            </p>
            <div class="mt-4 flex items-center gap-2">
              <button type="button" :class="ZOOM" aria-label="Zoom out" :disabled="zoom <= 1.001" @click="zoomTo(goal.zoom - 0.25)">
                <UIcon name="i-lucide-minus" class="size-4.5" />
              </button>
              <input
                class="avu-range min-w-0 flex-1"
                type="range"
                min="1"
                :max="MAX_ZOOM"
                step="0.01"
                aria-label="Zoom"
                :aria-valuetext="percent"
                :value="zoom"
                :style="{ '--avu-fill': `${(zoom - 1) / (MAX_ZOOM - 1) * 100}%` }"
                @input="zoomTo(Number(($event.target as HTMLInputElement).value), false)"
              >
              <button type="button" :class="ZOOM" aria-label="Zoom in" :disabled="zoom >= MAX_ZOOM - 0.001" @click="zoomTo(goal.zoom + 0.25)">
                <UIcon name="i-lucide-plus" class="size-4.5" />
              </button>
            </div>
            <div class="mt-3 flex items-center gap-2">
              <button type="button" :class="[BUTTON, PRIMARY]" @click="save">
                Save photo
              </button>
              <button type="button" :class="[BUTTON, GHOST]" @click="cancel">
                Cancel
              </button>
            </div>
          </div>

          <div v-else ref="side" key="rest" class="avu-side min-w-0">
            <p :id="title" class="font-medium text-highlighted">
              {{ label }}
            </p>
            <div class="mt-1 grid text-xs/[1.45]">
              <Transition name="avu-fade">
                <p v-if="phase === 'uploading'" key="uploading" class="col-start-1 row-start-1 text-muted tabular-nums">
                  Uploading{{ progress === undefined ? '' : ` ${Math.round(progress * 100)}%` }}
                </p>
                <p v-else-if="note.text" :key="note.text" class="col-start-1 row-start-1 flex gap-1" :class="{ error: 'text-(--arc-danger)', success: 'text-(--arc-success)', hint: 'text-muted' }[note.tone]">
                  <UIcon v-if="note.tone !== 'hint'" :name="note.tone === 'error' ? 'i-lucide-circle-alert' : 'i-lucide-check'" class="mt-0.5 size-3.5 shrink-0" />
                  <span>{{ note.text }}</span>
                </p>
                <p v-else key="hint" class="col-start-1 row-start-1 text-muted">
                  <slot name="hint">
                    {{ about }}
                  </slot>
                </p>
              </Transition>
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2">
              <button v-if="phase === 'uploading'" ref="main" key="cancel" type="button" :class="[BUTTON, OUTLINE]" @click="stop">
                Cancel upload
              </button>
              <template v-else-if="phase === 'failed'">
                <button ref="main" key="retry" type="button" :class="[BUTTON, PRIMARY]" @click="send">
                  Try again
                </button>
                <button key="discard" type="button" :class="[BUTTON, GHOST]" @click="stop">
                  Discard
                </button>
              </template>
              <template v-else>
                <button ref="main" key="upload" type="button" :class="[BUTTON, OUTLINE]" :disabled="disabled" @click="open">
                  <!-- As wide as the longer of the two -->
                  <span class="grid justify-items-center">
                    <span class="invisible col-start-1 row-start-1" aria-hidden="true">Replace photo</span>
                    <span class="col-start-1 row-start-1">{{ shown ? 'Replace photo' : 'Upload photo' }}</span>
                  </span>
                </button>
                <button v-if="onRemove && shown" key="remove" type="button" :class="[BUTTON, GHOST]" :disabled="disabled" @click="remove">
                  Remove
                </button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ said }}
    </p>
  </div>
</template>

<style>
:where(:root) { --avu-surface: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 80%); --avu-track: var(--ui-bg-accented); }
:where(.dark) { --avu-surface: color-mix(in oklab, var(--ui-bg), var(--ui-bg-elevated) 45%); --avu-track: var(--ui-bg-elevated); }

.avu { --icon-stroke: 1.6; container-type: inline-size; }
.avu-row { display: grid; grid-template-columns: var(--avu-size) minmax(0, 1fr); align-items: center; gap: 18px; }
.avu-row[data-crop] { grid-template-columns: 248px minmax(0, 1fr); gap: 20px; }
@container (max-width: 479px) {
  .avu-row[data-crop] { grid-template-columns: minmax(0, 1fr); gap: 16px; }
}
@container (max-width: 399px) {
  .avu-row { gap: 16px; }
}

.avu-cell { position: relative; display: grid; place-items: center; border-radius: 26px; }
.avu-row[data-crop] .avu-cell { height: 248px; overflow: hidden; touch-action: none; cursor: grab; }
.avu-row[data-crop] .avu-cell[data-held] { cursor: grabbing; }
.avu-tint { position: absolute; top: 0; left: 0; width: 100%; height: 100%; border-radius: 26px; background: var(--avu-surface); opacity: 0; transition: opacity 0.18s var(--arc-ease-standard); }
.avu-row[data-crop] .avu-tint { opacity: 1; }

.avu-area { position: relative; width: var(--avu-size); height: var(--avu-size); border-radius: 50%; transform-origin: 0 0; outline: 0 solid transparent; }
.avu-row[data-crop] .avu-area { width: 184px; height: 184px; }
.avu-area:focus-visible { outline: 2px solid color-mix(in oklab, var(--arc-accent) 72%, transparent); outline-offset: 2px; }
/* The place to drop a file */
.avu-area::after {
  content: '';
  position: absolute;
  inset: -6px;
  border: 1px dashed var(--arc-accent);
  border-radius: 50%;
  opacity: 0;
  transform: scale(0.94);
  transition: opacity 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring);
  pointer-events: none;
}
.avu-area[data-over]::after { opacity: 1; transform: none; }

.avu-photo {
  position: absolute;
  top: 50%;
  left: 50%;
  max-width: none;
  transform: translate(calc(var(--avu-x, 0%) - 50%), calc(var(--avu-y, 0%) - 50%)) scale(var(--avu-zoom, 1));
  user-select: none;
}
.avu-rest { opacity: 0.24; transition: opacity 0.18s var(--arc-ease-standard); }
.avu-cell[data-held] .avu-rest { opacity: 0.42; }

.avu-disc { position: absolute; inset: 0; overflow: hidden; border-radius: 50%; background: var(--avu-surface); transition: transform 0.24s var(--arc-ease-spring); }
.avu-disc[data-busy] { transform: scale(0.9); transition-duration: 0.355s; }
.avu-disc::before, .avu-disc::after { content: ''; position: absolute; inset: 0; z-index: 2; border-radius: 50%; pointer-events: none; }
.avu-disc::before { background: rgb(0 0 0 / 0.3); opacity: 0; transition: opacity 0.18s var(--arc-ease-standard); }
.avu-disc[data-busy]::before { opacity: 1; }
.avu-disc::after { box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.08); }
.avu-row[data-crop] .avu-disc { box-shadow: 0 0 0 1px rgb(0 0 0 / 0.08); }
.avu-row[data-crop] .avu-disc::after { box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.7); }

.avu-pick::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.38);
  opacity: 0;
  transition: opacity 0.14s var(--arc-ease-standard);
}
.avu-pick > * { opacity: 0; transform: scale(0.85); transition: opacity 0.14s var(--arc-ease-standard), transform 0.24s var(--arc-ease-spring); }
.avu-pick:is(:hover, :focus-visible):not(:disabled)::before, .avu-area[data-over] .avu-pick::before { opacity: 1; }
.avu-pick:is(:hover, :focus-visible):not(:disabled) > *, .avu-area[data-over] .avu-pick > * { opacity: 1; transform: none; }

.avu-ring { position: absolute; inset: -6px; z-index: 4; width: calc(100% + 12px); height: calc(100% + 12px); overflow: visible; transform: rotate(-90deg); pointer-events: none; }
.avu-ring circle { fill: none; stroke: var(--ui-border); stroke-width: 2; }
.avu-ring circle:nth-child(2), .avu-settle circle { stroke: var(--arc-accent); stroke-linecap: round; transition: stroke 0.14s var(--arc-ease-standard); }
.avu-ring[data-failed] circle:nth-child(2) { stroke: var(--arc-danger); }
.avu-ring[data-turning] circle:nth-child(2) { transform-origin: center; animation: avu-turn 1s linear infinite; }
.avu-settle { animation: avu-settle 0.48s var(--arc-ease-standard) both; }
@keyframes avu-turn { to { transform: rotate(1turn); } }
@keyframes avu-settle { to { opacity: 0; transform: rotate(-90deg) scale(1.12); } }

.avu-side { animation: avu-in 0.18s var(--arc-ease-standard); }
@keyframes avu-in { from { opacity: 0; filter: blur(2px); } }
.avu-fade-enter-active { transition: opacity 0.18s var(--arc-ease-standard), filter 0.18s var(--arc-ease-standard); }
.avu-fade-leave-active { transition: opacity 0.14s var(--arc-ease-standard); }
.avu-fade-enter-from { opacity: 0; filter: blur(2px); }
.avu-fade-leave-to { opacity: 0; }

.avu-range { height: 22px; appearance: none; background: none; cursor: pointer; outline: none; }
.avu-range::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--arc-accent) var(--avu-fill), var(--avu-track) var(--avu-fill));
}
.avu-range::-moz-range-track {
  height: 4px;
  border-radius: 2px;
  background: linear-gradient(90deg, var(--arc-accent) var(--avu-fill), var(--avu-track) var(--avu-fill));
}
.avu-range::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; margin-top: -7px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.25), 0 0 0 0.5px rgb(0 0 0 / 0.1); }
.avu-range::-moz-range-thumb { width: 18px; height: 18px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgb(0 0 0 / 0.25), 0 0 0 0.5px rgb(0 0 0 / 0.1); }
.avu-range:focus-visible::-webkit-slider-thumb { outline: 2px solid color-mix(in oklab, var(--arc-accent) 72%, transparent); outline-offset: 2px; }
.avu-range:focus-visible::-moz-range-thumb { outline: 2px solid color-mix(in oklab, var(--arc-accent) 72%, transparent); outline-offset: 2px; }

@media (prefers-reduced-motion: reduce) {
  .avu-ring[data-turning] circle:nth-child(2) { animation-duration: 3s; }
  .avu-area::after, .avu-disc, .avu-pick > * { transition-duration: 0.01s; }
  .avu-side { animation: none; }
  .avu-fade-enter-from { filter: none; }
}
</style>
